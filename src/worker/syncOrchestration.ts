import { type RawInventoryRequest, RawInventoryRequestSchema } from "../domain/workerSchema.js";
import { rebuildPublishedCatalog } from "./catalogRebuild.js";
import { enrichUncachedBatch } from "./enrichmentOrchestration.js";
import type { WorkerEnv } from "./env.js";
import { needsModEnrichment, readModCacheIndex, writeModCacheIndex } from "./modCache.js";
import { readR2Json } from "./r2Json.js";

export interface SyncOutcome {
  status: number;
  body: Record<string, unknown>;
}

export async function synchronizeInventory(
  inventory: RawInventoryRequest,
  env: WorkerEnv,
): Promise<SyncOutcome> {
  const rawKey = `raw/${inventory.serverId}.json`;

  // Fast path: unchanged inventoryHash and complete enrichment -> 1 R2 read, 0 external calls
  const existing = await readR2Json(env.MOD_CATALOG, rawKey, (raw) =>
    RawInventoryRequestSchema.parse(raw),
  );
  if (
    existing &&
    existing.inventoryHash === inventory.inventoryHash &&
    !existing.enrichmentIncomplete &&
    existing.translationVersion === 1
  ) {
    return { status: 200, body: { status: "unchanged", serverId: inventory.serverId } };
  }

  // Load aggregated mod cache index (1 R2 read)
  const cacheIndex = await readModCacheIndex(env.MOD_CATALOG);
  const hasCfKey = Boolean(env.CURSEFORGE_API_KEY);
  const existingCacheMap = new Map(Object.entries(cacheIndex.records));

  const seenSha = new Set<string>();
  const metadataNeeds: typeof inventory.mods = [];
  const translationNeeds: typeof inventory.mods = [];
  for (const mod of inventory.mods) {
    if (seenSha.has(mod.sha512)) continue;
    seenSha.add(mod.sha512);
    const cached = cacheIndex.records[mod.sha512];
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
          (cacheIndex.records[a.sha512]?.cachedAt ?? "").localeCompare(
            cacheIndex.records[b.sha512]?.cachedAt ?? "",
          ),
        );

  let hadTransientError = false;
  let failedCount = 0;

  if (uncached.length > 0) {
    const result = await enrichUncachedBatch({
      uncachedMods: uncached,
      curseforgeApiKey: env.CURSEFORGE_API_KEY,
      existingCache: existingCacheMap,
      translationOnly: metadataNeeds.length === 0 && translationNeeds.length > 0,
    });
    hadTransientError = result.hadTransientError;
    failedCount = result.failedCount;

    if (result.recordsToPersist.length > 0) {
      for (const rec of result.recordsToPersist) {
        cacheIndex.records[rec.sha512] = rec;
        existingCacheMap.set(rec.sha512, rec);
      }
      cacheIndex.updatedAt = new Date().toISOString();
      await writeModCacheIndex(env.MOD_CATALOG, cacheIndex);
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
    (mod) => existingCacheMap.get(mod.sha512)?.translationChecked === true,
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

  await env.MOD_CATALOG.put(rawKey, JSON.stringify(storedInventory), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  const catalog = await rebuildPublishedCatalog(env.MOD_CATALOG, {
    cacheBySha512: existingCacheMap,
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
