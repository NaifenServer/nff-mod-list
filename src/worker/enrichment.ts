import { getIndexBucketKey, mergeServerCatalog, stripJsoncComments } from "../domain/catalog.js";
import {
  type CachedModRecord,
  CachedModRecordSchema,
  type CommunityIndexEntry,
  CommunityIndexEntrySchema,
  type ModOverride,
  OverridesConfigSchema,
  type PublishedCatalog,
  type RawInventoryRequest,
  RawInventoryRequestSchema,
  type RawModFile,
  type ServerCatalog,
  ServersConfigSchema,
} from "../domain/schema.js";

export const MAX_UNCACHED_PER_SYNC = 50;

const MODRINTH_USER_AGENT = "nff-mod-list/0.1.0 (github.com/nff-mod-list)";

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

interface CurseForgeModResponse {
  id: number;
  slug: string;
  name: string;
  summary?: string;
  logo?: { thumbnailUrl?: string; url?: string } | null;
  links?: { websiteUrl?: string };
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

export async function enrichUncachedBatch(options: {
  uncachedMods: readonly RawModFile[];
  curseforgeApiKey?: string;
  fetchImpl?: typeof fetch;
}): Promise<CachedModRecord[]> {
  const fetcher = options.fetchImpl ?? fetch;
  const batch = options.uncachedMods.slice(0, MAX_UNCACHED_PER_SYNC);
  if (batch.length === 0) return [];

  const sha512s = batch.map((m) => m.sha512);
  const mrVersions = new Map<string, ModrinthVersionResponse>();
  const mrProjects = new Map<string, ModrinthProjectResponse>();

  // 1) Modrinth SHA-512 batch lookup (1 external subrequest)
  try {
    const verResp = await fetcher("https://api.modrinth.com/v2/version_files", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "user-agent": MODRINTH_USER_AGENT,
      },
      body: JSON.stringify({ hashes: sha512s, algorithm: "sha512" }),
    });
    if (verResp.ok) {
      const payload = (await verResp.json()) as Record<string, ModrinthVersionResponse>;
      for (const [hash, ver] of Object.entries(payload)) {
        mrVersions.set(hash, ver);
      }
    }
  } catch {
    // Non-fatal: partial enrichment falls back to JAR/CurseForge/overrides
  }

  // 2) Modrinth batched project metadata (1 external subrequest)
  const projectIds = [...new Set([...mrVersions.values()].map((v) => v.project_id))];
  if (projectIds.length > 0) {
    try {
      const url = `https://api.modrinth.com/v2/projects?ids=${encodeURIComponent(JSON.stringify(projectIds))}`;
      const projResp = await fetcher(url, {
        headers: { "user-agent": MODRINTH_USER_AGENT },
      });
      if (projResp.ok) {
        const list = (await projResp.json()) as ModrinthProjectResponse[];
        for (const p of list) {
          mrProjects.set(p.id, p);
        }
      }
    } catch {
      // Non-fatal
    }
  }

  // 3) Optional CurseForge Murmur2 batch lookup (<= 2 external subrequests)
  const cfByFingerprint = new Map<number, CurseForgeModResponse>();
  if (options.curseforgeApiKey) {
    try {
      const fpResp = await fetcher("https://api.curseforge.com/v1/fingerprints/432", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": options.curseforgeApiKey,
        },
        body: JSON.stringify({ fingerprints: batch.map((m) => m.murmur2) }),
      });
      if (fpResp.ok) {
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
          if (modsResp.ok) {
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
      // Non-fatal
    }
  }

  const now = new Date().toISOString();
  return batch.map((raw) => {
    const mrVer = mrVersions.get(raw.sha512);
    const mrProj = mrVer ? mrProjects.get(mrVer.project_id) : undefined;
    const cfMod = cfByFingerprint.get(raw.murmur2);

    return {
      sha512: raw.sha512,
      murmur2: raw.murmur2,
      modrinth: mrProj
        ? {
            projectId: mrProj.id,
            slug: mrProj.slug,
            title: mrProj.title,
            description: mrProj.description ?? "",
            iconUrl: mrProj.icon_url ?? null,
            categories: mrProj.categories ?? [],
            clientSide: mrProj.client_side ?? "unknown",
            serverSide: mrProj.server_side ?? "unknown",
            versionNumber: mrVer?.version_number ?? null,
          }
        : null,
      curseforge: cfMod
        ? {
            modId: cfMod.id,
            slug: cfMod.slug,
            name: cfMod.name,
            summary: cfMod.summary ?? "",
            iconUrl: cfMod.logo?.thumbnailUrl ?? cfMod.logo?.url ?? null,
            websiteUrl: cfMod.links?.websiteUrl ?? null,
          }
        : null,
      cachedAt: now,
    };
  });
}

/**
 * Rebuild `published/catalog.json` purely from R2 state (0 external subrequests).
 */
export async function rebuildPublishedCatalog(bucket: R2Bucket): Promise<PublishedCatalog> {
  const serversCfg = (await readR2Json(bucket, "config/servers.json", (raw) =>
    ServersConfigSchema.parse(raw),
  )) ?? { servers: [] };

  const overridesCfg = (await readR2Json(bucket, "config/overrides.json", (raw) =>
    OverridesConfigSchema.parse(raw),
  )) ?? { overrides: {} as Record<string, ModOverride> };

  const rawByServer = new Map<string, RawInventoryRequest>();
  const allSha512 = new Set<string>();

  for (const srv of serversCfg.servers) {
    if (srv.hidden) continue;
    const rawInv = await readR2Json(bucket, `raw/${srv.id}.json`, (raw) =>
      RawInventoryRequestSchema.parse(raw),
    );
    if (!rawInv) continue;
    rawByServer.set(srv.id, rawInv);
    for (const mod of rawInv.mods) {
      allSha512.add(mod.sha512);
    }
  }

  const cacheBySha512 = new Map<string, CachedModRecord>();
  await Promise.all(
    [...allSha512].map(async (sha512) => {
      const record = await readR2Json(bucket, `cache/mods/${sha512}.json`, (raw) =>
        CachedModRecordSchema.parse(raw),
      );
      if (record) {
        cacheBySha512.set(sha512, record);
      }
    }),
  );

  // Determine only the sharded index buckets needed by present modIds/slugs
  const neededBuckets = new Set<string>();
  for (const rawInv of rawByServer.values()) {
    for (const raw of rawInv.mods) {
      const modId = (raw.jarMeta?.modId ?? raw.filename.replace(/\.jar$/i, "")).trim();
      neededBuckets.add(getIndexBucketKey(modId));
      const slug = cacheBySha512.get(raw.sha512)?.modrinth?.slug;
      if (slug) neededBuckets.add(getIndexBucketKey(slug));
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
  for (const srv of serversCfg.servers) {
    if (srv.hidden) continue;
    const rawInv = rawByServer.get(srv.id);
    if (!rawInv) continue;
    servers.push(
      mergeServerCatalog({
        serverConfig: srv,
        rawInventory: rawInv,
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
