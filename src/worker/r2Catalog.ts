import type { PublishedCatalog } from "../domain/shared/catalogSchema.js";
import { stripJsoncComments, stripTrailingCommas } from "../domain/shared/jsonc.js";
import {
  type CachedModRecord,
  CachedModRecordSchema,
  type CommunityIndexEntry,
  CommunityIndexEntrySchema,
  ModCacheIndexSchema,
  type OverridesConfig,
  OverridesConfigSchema,
  type RawInventoryRequest,
  RawInventoryRequestSchema,
  type ServersConfig,
  ServersConfigSchema,
} from "../domain/shared/workerSchema.js";
import { normalizeHttpUrl } from "./http.js";

const PUBLISHED_CATALOG_KEY = "published/catalog.json";
const RAW_INVENTORY_PREFIX = "raw/";
const RAW_INVENTORY_SUFFIX = ".json";
const SERVERS_CONFIG_KEY = "config/servers.json";
const OVERRIDES_CONFIG_KEY = "config/overrides.json";
const COMMUNITY_INDEX_PREFIX = "index/zh-mcmod/";
const COMMUNITY_INDEX_SUFFIX = ".json";
export const MOD_CACHE_KEY = "cache/mods/index.json";

async function readStrictJson<T>(
  bucket: R2Bucket,
  key: string,
  parse: (raw: unknown) => T,
): Promise<T | null> {
  const obj = await bucket.get(key);
  if (!obj) return null;
  const raw: unknown = JSON.parse(await obj.text());
  return parse(raw);
}

async function readJsonc<T>(
  bucket: R2Bucket,
  key: string,
  parse: (raw: unknown) => T,
): Promise<T | null> {
  const obj = await bucket.get(key);
  if (!obj) return null;
  const raw: unknown = JSON.parse(stripTrailingCommas(stripJsoncComments(await obj.text())));
  return parse(raw);
}

async function writeJson(bucket: R2Bucket, key: string, value: unknown): Promise<void> {
  await bucket.put(key, JSON.stringify(value), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });
}

export interface ModCacheState {
  updatedAt: string;
  records: Map<string, CachedModRecord>;
}

export type PublishedCatalogRead =
  | { state: "not_ready" }
  | { state: "head"; object: R2Object }
  | { state: "not_modified"; object: R2Object }
  | { state: "ready"; object: R2ObjectBody };

export interface R2CatalogStore {
  readPublishedCatalog(request: Request): Promise<PublishedCatalogRead>;
  writePublishedCatalog(catalog: PublishedCatalog): Promise<void>;
  readRawInventory(inventoryId: string): Promise<RawInventoryRequest | null>;
  writeRawInventory(inventory: RawInventoryRequest): Promise<void>;
  readRawInventories(
    rawOverrides?: ReadonlyMap<string, RawInventoryRequest>,
  ): Promise<Map<string, RawInventoryRequest>>;
  readServersConfig(): Promise<ServersConfig | null>;
  readOverridesConfig(): Promise<OverridesConfig | null>;
  readCommunityIndexShard(shard: string): Promise<Map<string, CommunityIndexEntry> | null>;
  readModCache(): Promise<ModCacheState>;
  writeModCache(cache: ModCacheState): Promise<void>;
}

function emptyModCacheState(): ModCacheState {
  return { updatedAt: "", records: new Map() };
}

export function needsModEnrichment(
  cached: CachedModRecord | undefined,
  hasCurseForgeKey: boolean,
): boolean {
  if (!cached) return true;
  if (cached.incomplete) return true;
  if (hasCurseForgeKey && !cached.cfChecked) return true;
  return false;
}

export function createR2CatalogStore(bucket: R2Bucket): R2CatalogStore {
  const store: R2CatalogStore = {
    async readPublishedCatalog(request) {
      if (request.method === "HEAD") {
        const object = await bucket.head(PUBLISHED_CATALOG_KEY);
        return object ? { state: "head", object } : { state: "not_ready" };
      }
      const object = await bucket.get(PUBLISHED_CATALOG_KEY, { onlyIf: request.headers });
      if (!object) return { state: "not_ready" };
      if (!("body" in object) || object.body === undefined) {
        return { state: "not_modified", object };
      }
      return { state: "ready", object };
    },

    async writePublishedCatalog(catalog) {
      await writeJson(bucket, PUBLISHED_CATALOG_KEY, catalog);
    },

    async readRawInventory(inventoryId) {
      return readStrictJson(
        bucket,
        `${RAW_INVENTORY_PREFIX}${inventoryId}${RAW_INVENTORY_SUFFIX}`,
        (raw) => RawInventoryRequestSchema.parse(raw),
      );
    },

    async writeRawInventory(inventory) {
      await writeJson(
        bucket,
        `${RAW_INVENTORY_PREFIX}${inventory.serverId}${RAW_INVENTORY_SUFFIX}`,
        inventory,
      );
    },

    async readRawInventories(rawOverrides) {
      const inventoryIds = new Set<string>();
      let cursor: string | undefined;
      for (;;) {
        const listed = await bucket.list(
          cursor
            ? { prefix: RAW_INVENTORY_PREFIX, cursor }
            : { prefix: RAW_INVENTORY_PREFIX, limit: 1000 },
        );
        for (const object of listed.objects) {
          if (
            !object.key.startsWith(RAW_INVENTORY_PREFIX) ||
            !object.key.endsWith(RAW_INVENTORY_SUFFIX)
          ) {
            continue;
          }
          const inventoryId = object.key.slice(
            RAW_INVENTORY_PREFIX.length,
            -RAW_INVENTORY_SUFFIX.length,
          );
          if (inventoryId) inventoryIds.add(inventoryId);
        }
        if (!listed.truncated || !listed.cursor) break;
        cursor = listed.cursor;
      }
      if (rawOverrides) {
        for (const inventoryId of rawOverrides.keys()) {
          inventoryIds.add(inventoryId);
        }
      }

      const rawByInventoryId = new Map<string, RawInventoryRequest>();
      for (const inventoryId of [...inventoryIds].sort()) {
        const override = rawOverrides?.get(inventoryId);
        if (override) {
          rawByInventoryId.set(inventoryId, override);
          continue;
        }
        const raw = await store.readRawInventory(inventoryId);
        if (raw) rawByInventoryId.set(inventoryId, raw);
      }
      return rawByInventoryId;
    },

    readServersConfig: () =>
      readJsonc(bucket, SERVERS_CONFIG_KEY, (raw) => ServersConfigSchema.parse(raw)),

    readOverridesConfig: () =>
      readJsonc(bucket, OVERRIDES_CONFIG_KEY, (raw) => OverridesConfigSchema.parse(raw)),

    async readCommunityIndexShard(shard) {
      const rawMap = await readStrictJson(
        bucket,
        `${COMMUNITY_INDEX_PREFIX}${shard}${COMMUNITY_INDEX_SUFFIX}`,
        (raw) => raw,
      );
      if (!rawMap || typeof rawMap !== "object") return null;
      const entries = new Map<string, CommunityIndexEntry>();
      for (const [key, val] of Object.entries(rawMap as Record<string, unknown>)) {
        const parsed = CommunityIndexEntrySchema.safeParse(val);
        if (parsed.success) {
          entries.set(key.toLowerCase(), parsed.data);
        }
      }
      return entries;
    },

    async readModCache() {
      try {
        const raw = await readStrictJson(bucket, MOD_CACHE_KEY, (val) => val);
        if (!raw || typeof raw !== "object") return emptyModCacheState();
        const obj = raw as Record<string, unknown>;
        if (obj.schemaVersion !== 1 || !obj.records || typeof obj.records !== "object") {
          return emptyModCacheState();
        }
        const records: Record<string, CachedModRecord> = {};
        for (const [sha, entry] of Object.entries(obj.records as Record<string, unknown>)) {
          if (!entry || typeof entry !== "object") continue;
          const rec = structuredClone(entry) as Record<string, unknown>;
          if (rec.modrinth && typeof rec.modrinth === "object") {
            const mr = rec.modrinth as Record<string, unknown>;
            mr.iconUrl = normalizeHttpUrl(mr.iconUrl as string | null | undefined);
          }
          if (rec.curseforge && typeof rec.curseforge === "object") {
            const cf = rec.curseforge as Record<string, unknown>;
            cf.iconUrl = normalizeHttpUrl(cf.iconUrl as string | null | undefined);
            cf.websiteUrl = normalizeHttpUrl(cf.websiteUrl as string | null | undefined);
          }
          const parsed = CachedModRecordSchema.safeParse(rec);
          if (parsed.success) {
            records[sha] = parsed.data;
          }
        }
        const candidate = {
          schemaVersion: 1,
          updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : "",
          records,
        };
        const parsedIndex = ModCacheIndexSchema.safeParse(candidate);
        if (!parsedIndex.success) return emptyModCacheState();
        return {
          updatedAt: parsedIndex.data.updatedAt,
          records: new Map(Object.entries(parsedIndex.data.records)),
        };
      } catch {
        return emptyModCacheState();
      }
    },

    async writeModCache(cache) {
      await writeJson(bucket, MOD_CACHE_KEY, {
        schemaVersion: 1,
        updatedAt: cache.updatedAt,
        records: Object.fromEntries(cache.records),
      });
    },
  };
  return store;
}
