import type { RawInventoryRequest } from "../domain/shared/workerSchema.js";
import { rebuildPublishedCatalog } from "./catalogRebuild.js";
import { enrichUncachedBatch } from "./enrichmentOrchestration.js";
import type { WorkerEnv } from "./env.js";
import { createR2CatalogStore, needsModEnrichment } from "./r2Catalog.js";

export interface SyncOutcome {
  status: number;
  body: Record<string, unknown>;
}

export async function synchronizeInventory(
  inventory: RawInventoryRequest,
  env: WorkerEnv,
): Promise<SyncOutcome> {
  const store = createR2CatalogStore(env.MOD_CATALOG);

  // Fast path: unchanged inventoryHash and complete enrichment -> 1 R2 read, 0 external calls
  const existing = await store.readRawInventory(inventory.serverId);
  if (
    existing &&
    existing.inventoryHash === inventory.inventoryHash &&
    !existing.enrichmentIncomplete &&
    existing.translationVersion === 1
  ) {
    return { status: 200, body: { status: "unchanged", serverId: inventory.serverId } };
  }

  // Load aggregated mod cache index (1 R2 read)
  const cache = await store.readModCache();
  const hasCfKey = Boolean(env.CURSEFORGE_API_KEY);

  const seenSha = new Set<string>();
  const metadataNeeds: typeof inventory.mods = [];
  const translationNeeds: typeof inventory.mods = [];
  for (const mod of inventory.mods) {
    if (seenSha.has(mod.sha512)) continue;
    seenSha.add(mod.sha512);
    const cached = cache.records.get(mod.sha512);
    if (needsModEnrichment(cached, hasCfKey)) {
      metadataNeeds.push(mod);
    } else if (!cached?.translationChecked) {
      translationNeeds.push(mod);
    }
  }
  const uncached =
    metadataNeeds.length > 0
      ? metadataNeeds
      : translationNeeds.sort((a, b) =>
          (cache.records.get(a.sha512)?.cachedAt ?? "").localeCompare(
            cache.records.get(b.sha512)?.cachedAt ?? "",
          ),
        );

  let hadTransientError = false;
  let failedCount = 0;

  if (uncached.length > 0) {
    const result = await enrichUncachedBatch({
      uncachedMods: uncached,
      curseforgeApiKey: env.CURSEFORGE_API_KEY,
      existingCache: cache.records,
      translationOnly: metadataNeeds.length === 0 && translationNeeds.length > 0,
    });
    hadTransientError = result.hadTransientError;
    failedCount = result.failedCount;

    if (result.recordsToPersist.length > 0) {
      for (const rec of result.recordsToPersist) {
        cache.records.set(rec.sha512, rec);
      }
      cache.updatedAt = new Date().toISOString();
      await store.writeModCache(cache);
    }

    const remaining = uncached.length - result.attemptedCount;
    if (remaining > 0) {
      if (result.completeCount === 0 && result.hadTransientError) {
        return {
          status: 502,
          body: {
            status: "error",
            error: "enrichment_upstream_failed",
            serverId: inventory.serverId,
            failed: result.failedCount,
            remaining,
          },
        };
      }
      return {
        status: 202,
        body: {
          status: "partial",
          serverId: inventory.serverId,
          processed: result.attemptedCount,
          remaining,
        },
      };
    }
  }

  const translationComplete = inventory.mods.every(
    (mod) => cache.records.get(mod.sha512)?.translationChecked === true,
  );
  const storedInventory: RawInventoryRequest = hadTransientError
    ? { ...inventory, enrichmentIncomplete: true }
    : {
        serverId: inventory.serverId,
        inventoryHash: inventory.inventoryHash,
        scannedAt: inventory.scannedAt,
        mods: inventory.mods,
        ...(translationComplete ? { translationVersion: 1 } : {}),
      };

  await store.writeRawInventory(storedInventory);

  const catalog = await rebuildPublishedCatalog(store, {
    cacheBySha512: cache.records,
    rawOverrides: new Map([[inventory.serverId, storedInventory]]),
  });
  return {
    status: 200,
    body: {
      status: "updated",
      serverId: inventory.serverId,
      serverCount: catalog.servers.length,
      ...(hadTransientError ? { partialEnrichment: true, failedCount } : {}),
    },
  };
}
