import { mergeServerCatalog, type SourceInventoryInput } from "../domain/shared/catalogBuild.js";
import type { PublishedCatalog, ServerCatalog } from "../domain/shared/catalogSchema.js";
import { getIndexBucketKey } from "../domain/shared/indexBucket.js";
import {
  applyServerConfigOverrides,
  discoverServerConfigs,
  resolveServerSources,
} from "../domain/shared/serverConfig.js";
import type {
  CachedModRecord,
  CommunityIndexEntry,
  ModOverride,
  RawInventoryRequest,
} from "../domain/shared/workerSchema.js";
import type { R2CatalogStore } from "./r2Catalog.js";

/**
 * Rebuild the Published Catalog purely from R2 state (0 external subrequests).
 */
export async function rebuildPublishedCatalog(
  store: R2CatalogStore,
  options?: {
    cacheBySha512?: ReadonlyMap<string, CachedModRecord>;
    rawOverrides?: ReadonlyMap<string, RawInventoryRequest>;
  },
): Promise<PublishedCatalog> {
  const serversCfg = (await store.readServersConfig()) ?? { servers: [] };
  const overridesCfg = (await store.readOverridesConfig()) ?? {
    overrides: {} as Record<string, ModOverride>,
  };

  const rawByInventoryId = await store.readRawInventories(options?.rawOverrides);
  const resolvedServers = applyServerConfigOverrides(
    discoverServerConfigs(rawByInventoryId),
    serversCfg.servers,
  );

  const sourcesByServerId = new Map<string, SourceInventoryInput[]>();
  const usedRawInventories = new Map<string, RawInventoryRequest>();

  for (const srv of resolvedServers) {
    if (srv.hidden) continue;
    const sources = resolveServerSources(srv);
    const loaded: SourceInventoryInput[] = [];
    for (const source of sources) {
      const rawInv = rawByInventoryId.get(source.inventoryId);
      if (rawInv) {
        loaded.push({ source, rawInventory: rawInv });
        usedRawInventories.set(source.inventoryId, rawInv);
      }
    }
    if (loaded.length > 0) {
      sourcesByServerId.set(srv.id, loaded);
    }
  }

  let cacheBySha512 = options?.cacheBySha512;
  if (!cacheBySha512) {
    cacheBySha512 = (await store.readModCache()).records;
  }

  // Determine only the sharded index buckets (0-f) needed by present modIds/slugs
  const neededBuckets = new Set<string>();
  for (const rawInv of usedRawInventories.values()) {
    for (const raw of rawInv.mods) {
      const modId = (raw.jarMeta?.modId ?? raw.filename.replace(/\.jar$/i, "")).trim();
      neededBuckets.add(getIndexBucketKey(modId));
      const cached = cacheBySha512.get(raw.sha512);
      const mrSlug = cached?.modrinth?.slug;
      if (mrSlug) neededBuckets.add(getIndexBucketKey(mrSlug));
      const cfSlug = cached?.curseforge?.slug;
      if (cfSlug) neededBuckets.add(getIndexBucketKey(cfSlug));
    }
  }

  const communityIndex = new Map<string, CommunityIndexEntry>();
  await Promise.all(
    [...neededBuckets].map(async (shard) => {
      const entries = await store.readCommunityIndexShard(shard);
      if (!entries) return;
      for (const [key, val] of entries) {
        communityIndex.set(key, val);
      }
    }),
  );

  const servers: ServerCatalog[] = [];
  for (const srv of resolvedServers) {
    if (srv.hidden) continue;
    const sourceInventories = sourcesByServerId.get(srv.id);
    if (!sourceInventories || sourceInventories.length === 0) continue;
    servers.push(
      mergeServerCatalog({
        serverConfig: srv,
        sourceInventories,
        cacheBySha512,
        communityIndex,
        overrides: overridesCfg.overrides,
      }),
    );
  }

  const catalog: PublishedCatalog = {
    schemaVersion: 1,
    generatedAt: new Date().toISOString(),
    servers,
  };

  await store.writePublishedCatalog(catalog);

  return catalog;
}
