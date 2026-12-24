import {
  applyServerConfigOverrides,
  discoverServerConfigs,
  getIndexBucketKey,
  isValidatedTranslation,
  mergeServerCatalog,
  resolveServerSources,
  type SourceInventoryInput,
  stripJsoncComments,
} from "../domain/catalog.js";
import {
  type CachedModRecord,
  CachedModRecordSchema,
  type CachedTranslation,
  type CommunityIndexEntry,
  CommunityIndexEntrySchema,
  McimCurseForgeTranslationSchema,
  McimModrinthTranslationSchema,
  type ModCacheIndex,
  type ModOverride,
  OverridesConfigSchema,
  type PublishedCatalog,
  type RawInventoryRequest,
  RawInventoryRequestSchema,
  type RawModFile,
  type ServerCatalog,
  ServersConfigSchema,
} from "../domain/schema.js";

export const MAX_UNCACHED_PER_SYNC = 100;
export const MOD_CACHE_KEY = "cache/mods/index.json";

const MODRINTH_CHUNK_SIZE = 100;
const CURSEFORGE_CHUNK_SIZE = 50;
const MODRINTH_USER_AGENT = "nff-mod-list/0.1.0 (github.com/nff-mod-list)";
const MCIM_USER_AGENT = "nff-mod-list/0.1.0";
const MCIM_MODRINTH_TRANSLATE_URL = "https://mod.mcimirror.top/translate/modrinth";
const MCIM_CURSEFORGE_TRANSLATE_URL = "https://mod.mcimirror.top/translate/curseforge";

function parseMcimModrinthTranslation(
  item: unknown,
): { id: string; translation: CachedTranslation } | null {
  const parsed = McimModrinthTranslationSchema.safeParse(item);
  if (!parsed.success) return null;
  return {
    id: parsed.data.project_id,
    translation: {
      original: parsed.data.original,
      translated: parsed.data.translated,
      translatedAt: parsed.data.translated_at,
    },
  };
}

function parseMcimCurseForgeTranslation(
  item: unknown,
): { id: number; translation: CachedTranslation } | null {
  const parsed = McimCurseForgeTranslationSchema.safeParse(item);
  if (!parsed.success) return null;
  return {
    id: parsed.data.modid,
    translation: {
      original: parsed.data.original,
      translated: parsed.data.translated,
      translatedAt: parsed.data.translated_at,
    },
  };
}

async function fetchMcimTranslations<TId>(
  fetcher: typeof fetch,
  url: string,
  body: Record<string, unknown>,
  parse: (item: unknown) => { id: TId; translation: CachedTranslation } | null,
): Promise<{ ok: boolean; byId: Map<TId, CachedTranslation> }> {
  try {
    const response = await fetcher(url, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": MCIM_USER_AGENT,
      },
      body: JSON.stringify(body),
    });
    if (!response.ok) return { ok: false, byId: new Map() };
    const raw: unknown = await response.json();
    if (!Array.isArray(raw)) return { ok: false, byId: new Map() };
    const byId = new Map<TId, CachedTranslation>();
    for (const item of raw) {
      const parsed = parse(item);
      if (parsed) byId.set(parsed.id, parsed.translation);
    }
    return { ok: true, byId };
  } catch {
    return { ok: false, byId: new Map() };
  }
}

interface ModrinthVersionResponse {
  project_id: string;
  version_number?: string;
}

interface ModrinthProjectResponse {
  id: string;
  slug: string;
  title: string;
  description?: string;
  icon_url?: string | null;
  categories?: string[];
  client_side?: string;
  server_side?: string;
}

interface CurseForgeFingerprintMatch {
  id: number;
  file?: { fileFingerprint?: number };
}

interface CurseForgeCategoryResponse {
  id?: number;
  slug?: string;
  name?: string;
}

interface CurseForgeModResponse {
  id: number;
  slug: string;
  name: string;
  summary?: string;
  logo?: { thumbnailUrl?: string; url?: string } | null;
  links?: { websiteUrl?: string };
  categories?: CurseForgeCategoryResponse[];
}

export interface EnrichBatchResult {
  attemptedCount: number;
  recordsToPersist: CachedModRecord[];
  completeCount: number;
  failedCount: number;
  hadTransientError: boolean;
}

function emptyModCacheIndex(): ModCacheIndex {
  return {
    schemaVersion: 1,
    updatedAt: "",
    records: {},
  };
}

function chunkArray<T>(items: readonly T[], size: number): T[][] {
  const chunks: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    chunks.push(items.slice(i, i + size));
  }
  return chunks;
}

export async function readR2Json<T>(
  bucket: R2Bucket,
  key: string,
  parse: (raw: unknown) => T,
): Promise<T | null> {
  const obj = await bucket.get(key);
  if (!obj) return null;
  const text = await obj.text();
  const raw: unknown = JSON.parse(stripJsoncComments(text));
  return parse(raw);
}

async function readRawInventories(
  bucket: R2Bucket,
  rawOverrides?: ReadonlyMap<string, RawInventoryRequest>,
): Promise<Map<string, RawInventoryRequest>> {
  const inventoryIds = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    const listed = await bucket.list(
      cursor ? { prefix: "raw/", cursor } : { prefix: "raw/", limit: 1000 },
    );
    for (const object of listed.objects) {
      if (!object.key.startsWith("raw/") || !object.key.endsWith(".json")) continue;
      const inventoryId = object.key.slice("raw/".length, -".json".length);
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
    const raw = await readR2Json(bucket, `raw/${inventoryId}.json`, (value) =>
      RawInventoryRequestSchema.parse(value),
    );
    if (raw) rawByInventoryId.set(inventoryId, raw);
  }
  return rawByInventoryId;
}

function normalizeHttpUrl(value: string | null | undefined): string | null {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === "http:" || parsed.protocol === "https:" ? trimmed : null;
  } catch {
    return null;
  }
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
    return {
      schemaVersion: 1,
      updatedAt: typeof obj.updatedAt === "string" ? obj.updatedAt : "",
      records,
    };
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

export async function enrichUncachedBatch(options: {
  uncachedMods: readonly RawModFile[];
  curseforgeApiKey?: string;
  fetchImpl?: typeof fetch;
  existingCache?: ReadonlyMap<string, CachedModRecord>;
  maxBatchSize?: number;
  translationOnly?: boolean;
}): Promise<EnrichBatchResult> {
  const fetcher = options.fetchImpl ?? fetch;
  const batch = options.uncachedMods.slice(0, options.maxBatchSize ?? MAX_UNCACHED_PER_SYNC);
  if (batch.length === 0) {
    return {
      attemptedCount: 0,
      recordsToPersist: [],
      completeCount: 0,
      failedCount: 0,
      hadTransientError: false,
    };
  }

  const translationOnly = Boolean(options.translationOnly);
  const mrVersions = new Map<string, ModrinthVersionResponse>();
  const mrProjects = new Map<string, ModrinthProjectResponse>();
  const modrinthFailedSha = new Set<string>();
  const hasCfKey = Boolean(options.curseforgeApiKey);
  const cfByFingerprint = new Map<number, CurseForgeModResponse>();
  const curseforgeFailedSha = new Set<string>();

  if (!translationOnly) {
    // 1) Modrinth SHA-512 batch lookup (chunked by 100)
    for (const chunk of chunkArray(batch, MODRINTH_CHUNK_SIZE)) {
      const sha512s = chunk.map((m) => m.sha512);
      let chunkOk = true;
      const chunkVersions = new Map<string, ModrinthVersionResponse>();

      try {
        const verResp = await fetcher("https://api.modrinth.com/v2/version_files", {
          method: "POST",
          headers: {
            "content-type": "application/json",
            "user-agent": MODRINTH_USER_AGENT,
          },
          body: JSON.stringify({ hashes: sha512s, algorithm: "sha512" }),
        });
        if (!verResp.ok) {
          chunkOk = false;
        } else {
          const payload = (await verResp.json()) as Record<string, ModrinthVersionResponse>;
          for (const [hash, ver] of Object.entries(payload)) {
            chunkVersions.set(hash, ver);
            mrVersions.set(hash, ver);
          }
        }
      } catch {
        chunkOk = false;
      }

      if (chunkOk) {
        const projectIds = [...new Set([...chunkVersions.values()].map((v) => v.project_id))];
        if (projectIds.length > 0) {
          try {
            const url = `https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(projectIds))}`;
            const projResp = await fetcher(url, {
              headers: { "user-agent": MODRINTH_USER_AGENT },
            });
            if (!projResp.ok) {
              chunkOk = false;
            } else {
              const list = (await projResp.json()) as ModrinthProjectResponse[];
              for (const p of list) {
                mrProjects.set(p.id, p);
              }
            }
          } catch {
            chunkOk = false;
          }
        }
      }

      if (!chunkOk) {
        for (const m of chunk) {
          modrinthFailedSha.add(m.sha512);
        }
      }
    }

    // 2) Optional CurseForge Murmur2 batch lookup (chunked by 50)
    if (options.curseforgeApiKey) {
      for (const chunk of chunkArray(batch, CURSEFORGE_CHUNK_SIZE)) {
        let chunkOk = true;
        try {
          const fpResp = await fetcher("https://api.curseforge.com/v1/fingerprints/432", {
            method: "POST",
            headers: {
              "content-type": "application/json",
              "x-api-key": options.curseforgeApiKey,
            },
            body: JSON.stringify({ fingerprints: chunk.map((m) => m.murmur2) }),
          });
          if (!fpResp.ok) {
            chunkOk = false;
          } else {
            const fpJson = (await fpResp.json()) as {
              data?: { exactMatches?: CurseForgeFingerprintMatch[] };
            };
            const matches = fpJson.data?.exactMatches ?? [];
            const cfIds = [...new Set(matches.map((m) => m.id))];
            if (cfIds.length > 0) {
              const modsResp = await fetcher("https://api.curseforge.com/v1/mods", {
                method: "POST",
                headers: {
                  "content-type": "application/json",
                  "x-api-key": options.curseforgeApiKey,
                },
                body: JSON.stringify({ modIds: cfIds }),
              });
              if (!modsResp.ok) {
                chunkOk = false;
              } else {
                const modsJson = (await modsResp.json()) as { data?: CurseForgeModResponse[] };
                const byId = new Map((modsJson.data ?? []).map((m) => [m.id, m]));
                for (const match of matches) {
                  const mod = byId.get(match.id);
                  const fp = match.file?.fileFingerprint;
                  if (mod && fp != null) {
                    cfByFingerprint.set(fp, mod);
                  }
                }
              }
            }
          }
        } catch {
          chunkOk = false;
        }

        if (!chunkOk) {
          for (const m of chunk) {
            curseforgeFailedSha.add(m.sha512);
          }
        }
      }
    }
  }

  const now = new Date().toISOString();
  const recordsToPersist: CachedModRecord[] = [];
  let completeCount = 0;
  let failedCount = 0;
  let hadTransientError = false;

  const pending: Array<{
    raw: RawModFile;
    existing: CachedModRecord | undefined;
    modrinth: CachedModRecord["modrinth"];
    curseforge: CachedModRecord["curseforge"];
    mrFailed: boolean;
    cfFailed: boolean;
    cfChecked: boolean;
    isComplete: boolean;
  }> = [];

  for (const raw of batch) {
    const existing = options.existingCache?.get(raw.sha512);
    const mrFailed = modrinthFailedSha.has(raw.sha512);
    const cfFailed = hasCfKey && curseforgeFailedSha.has(raw.sha512);
    const mrVer = mrVersions.get(raw.sha512);
    const mrProj = mrVer ? mrProjects.get(mrVer.project_id) : undefined;
    const cfMod = cfByFingerprint.get(raw.murmur2);

    const modrinth = mrFailed
      ? (existing?.modrinth ?? null)
      : mrProj
        ? {
            projectId: mrProj.id,
            slug: mrProj.slug,
            title: mrProj.title,
            description: mrProj.description ?? "",
            iconUrl: normalizeHttpUrl(mrProj.icon_url),
            categories: mrProj.categories ?? [],
            clientSide: mrProj.client_side ?? "unknown",
            serverSide: mrProj.server_side ?? "unknown",
            versionNumber: mrVer?.version_number ?? null,
          }
        : (existing?.modrinth ?? null);

    const curseforge = !hasCfKey
      ? (existing?.curseforge ?? null)
      : cfFailed
        ? (existing?.curseforge ?? null)
        : cfMod
          ? {
              modId: cfMod.id,
              slug: cfMod.slug,
              name: cfMod.name,
              summary: cfMod.summary ?? "",
              iconUrl:
                normalizeHttpUrl(cfMod.logo?.thumbnailUrl) ?? normalizeHttpUrl(cfMod.logo?.url),
              websiteUrl: normalizeHttpUrl(cfMod.links?.websiteUrl),
              categories: [
                ...new Set(
                  (cfMod.categories ?? [])
                    .map((c) => (c.slug ?? c.name ?? "").trim().toLowerCase())
                    .filter(Boolean),
                ),
              ],
            }
          : (existing?.curseforge ?? null);

    pending.push({
      raw,
      existing,
      modrinth,
      curseforge,
      mrFailed,
      cfFailed,
      cfChecked: translationOnly
        ? Boolean(existing?.cfChecked)
        : hasCfKey
          ? !cfFailed || Boolean(existing?.cfChecked)
          : Boolean(existing?.cfChecked),
      isComplete: !mrFailed && !cfFailed,
    });
  }

  const mrProjectIds = [
    ...new Set(
      pending.map((entry) => entry.modrinth?.projectId).filter((id): id is string => Boolean(id)),
    ),
  ];
  const cfModIds = [
    ...new Set(
      pending
        .filter((entry) => !entry.modrinth)
        .map((entry) => entry.curseforge?.modId)
        .filter((id): id is number => id !== undefined),
    ),
  ];
  const [mrTranslations, cfTranslations] = await Promise.all([
    mrProjectIds.length > 0
      ? fetchMcimTranslations(
          fetcher,
          MCIM_MODRINTH_TRANSLATE_URL,
          { project_ids: mrProjectIds },
          parseMcimModrinthTranslation,
        )
      : Promise.resolve({ ok: true, byId: new Map<string, CachedTranslation>() }),
    cfModIds.length > 0
      ? fetchMcimTranslations(
          fetcher,
          MCIM_CURSEFORGE_TRANSLATE_URL,
          { modids: cfModIds },
          parseMcimCurseForgeTranslation,
        )
      : Promise.resolve({ ok: true, byId: new Map<number, CachedTranslation>() }),
  ]);

  for (const entry of pending) {
    const { raw, existing, modrinth, curseforge, cfChecked, isComplete } = entry;
    const source = modrinth
      ? {
          original: modrinth.description,
          mcim: mrTranslations,
          response: mrTranslations.byId.get(modrinth.projectId),
        }
      : curseforge
        ? {
            original: curseforge.summary,
            mcim: cfTranslations,
            response: cfTranslations.byId.get(curseforge.modId),
          }
        : null;
    const existingTranslation = existing?.translation ?? null;
    const translation = source
      ? isValidatedTranslation(source.response, source.original)
        ? source.response
        : isValidatedTranslation(existingTranslation, source.original)
          ? existingTranslation
          : null
      : null;
    const translationChecked = source ? source.mcim.ok : true;

    if (isComplete) {
      completeCount += 1;
      recordsToPersist.push({
        sha512: raw.sha512,
        murmur2: raw.murmur2,
        modrinth,
        curseforge,
        cfChecked,
        translation,
        translationChecked,
        incomplete: false,
        cachedAt: now,
      });
    } else {
      failedCount += 1;
      hadTransientError = true;
      // Only persist partial records that have at least one usable source;
      // never cache transient all-null failures.
      if (modrinth !== null || curseforge !== null) {
        recordsToPersist.push({
          sha512: raw.sha512,
          murmur2: raw.murmur2,
          modrinth,
          curseforge,
          cfChecked,
          translation,
          translationChecked,
          incomplete: true,
          cachedAt: now,
        });
      }
    }
  }

  return {
    attemptedCount: batch.length,
    recordsToPersist,
    completeCount,
    failedCount,
    hadTransientError,
  };
}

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
