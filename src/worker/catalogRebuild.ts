import { mergeServerCatalog, type SourceInventoryInput } from "../domain/catalogBuild.js";
import type { PublishedCatalog, ServerCatalog } from "../domain/catalogSchema.js";
import { getIndexBucketKey } from "../domain/indexBucket.js";
import {
  applyServerConfigOverrides,
  discoverServerConfigs,
  resolveServerSources,
} from "../domain/serverConfig.js";
import {
  type CachedModRecord,
  type CommunityIndexEntry,
  CommunityIndexEntrySchema,
  type ModOverride,
  OverridesConfigSchema,
  type RawInventoryRequest,
  ServersConfigSchema,
} from "../domain/workerSchema.js";
import { readModCacheIndex } from "./modCache.js";
import { readR2Json, readRawInventories } from "./r2Json.js";

/**
 * Rebuild `published/catalog.json` purely from R2 state (0 external subrequests).
 */
export async function rebuildPublishedCatalog(
  bucket: R2Bucket,
  options?: {
    cacheBySha512?: ReadonlyMap<string, CachedModRecord>;
    rawOverrides?: ReadonlyMap<string, RawInventoryRequest>;
  },
): Promise<PublishedCatalog> {
  const serversCfg = (await readR2Json(bucket, "config/servers.json", (raw) =>
    ServersConfigSchema.parse(raw),
  )) ?? { servers: [] };

  const overridesCfg = (await readR2Json(bucket, "config/overrides.json", (raw) =>
    OverridesConfigSchema.parse(raw),
  )) ?? { overrides: {} as Record<string, ModOverride> };

  const rawByInventoryId = await readRawInventories(bucket, options?.rawOverrides);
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
    const cacheIndex = await readModCacheIndex(bucket);
    cacheBySha512 = new Map(Object.entries(cacheIndex.records));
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
      const obj = await bucket.get(`index/zh-mcmod/${shard}.json`);
      if (!obj) return;
      const rawMap = (await obj.json()) as Record<string, unknown>;
      for (const [key, val] of Object.entries(rawMap)) {
        const parsed = CommunityIndexEntrySchema.safeParse(val);
        if (parsed.success) {
          communityIndex.set(key.toLowerCase(), parsed.data);
        }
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

  await bucket.put("published/catalog.json", JSON.stringify(catalog), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  return catalog;
}
