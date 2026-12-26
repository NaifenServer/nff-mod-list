import {
  type CachedModRecord,
  CachedModRecordSchema,
  type ModCacheIndex,
  ModCacheIndexSchema,
} from "../domain/workerSchema.js";
import { normalizeHttpUrl } from "./http.js";
import { readR2Json } from "./r2Json.js";

export const MOD_CACHE_KEY = "cache/mods/index.json";

function emptyModCacheIndex(): ModCacheIndex {
  return {
    schemaVersion: 1,
    updatedAt: "",
    records: {},
  };
}

export async function readModCacheIndex(bucket: R2Bucket): Promise<ModCacheIndex> {
  try {
    const raw = await readR2Json(bucket, MOD_CACHE_KEY, (val) => val);
    if (!raw || typeof raw !== "object") return emptyModCacheIndex();
    const obj = raw as Record<string, unknown>;
    if (obj.schemaVersion !== 1 || !obj.records || typeof obj.records !== "object") {
      return emptyModCacheIndex();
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
    return parsedIndex.success ? parsedIndex.data : emptyModCacheIndex();
  } catch {
    return emptyModCacheIndex();
  }
}

export async function writeModCacheIndex(bucket: R2Bucket, cache: ModCacheIndex): Promise<void> {
  await bucket.put(MOD_CACHE_KEY, JSON.stringify(cache), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });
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
