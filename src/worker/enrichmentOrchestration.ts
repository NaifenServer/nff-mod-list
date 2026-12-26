import { isValidatedTranslation } from "../domain/modText.js";
import type { CachedModRecord, RawModFile } from "../domain/workerSchema.js";
import { type CurseForgeModResponse, fetchCurseForgeLookup } from "./adapters/curseforge.js";
import { fetchMcimCurseForgeTranslations, fetchMcimModrinthTranslations } from "./adapters/mcim.js";
import {
  fetchModrinthLookup,
  type ModrinthProjectResponse,
  type ModrinthVersionResponse,
} from "./adapters/modrinth.js";
import { normalizeHttpUrl } from "./http.js";

export const MAX_UNCACHED_PER_SYNC = 100;

export interface EnrichBatchResult {
  attemptedCount: number;
  recordsToPersist: CachedModRecord[];
  completeCount: number;
  failedCount: number;
  hadTransientError: boolean;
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
  const hasCfKey = Boolean(options.curseforgeApiKey);
  const modrinthLookup = translationOnly
    ? {
        versions: new Map<string, ModrinthVersionResponse>(),
        projects: new Map<string, ModrinthProjectResponse>(),
        failedSha: new Set<string>(),
      }
    : await fetchModrinthLookup(fetcher, batch);
  const curseforgeLookup =
    !translationOnly && options.curseforgeApiKey
      ? await fetchCurseForgeLookup(fetcher, batch, options.curseforgeApiKey)
      : { byFingerprint: new Map<number, CurseForgeModResponse>(), failedSha: new Set<string>() };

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
    const mrFailed = modrinthLookup.failedSha.has(raw.sha512);
    const cfFailed = hasCfKey && curseforgeLookup.failedSha.has(raw.sha512);
    const mrVer = modrinthLookup.versions.get(raw.sha512);
    const mrProj = mrVer ? modrinthLookup.projects.get(mrVer.project_id) : undefined;
    const cfMod = curseforgeLookup.byFingerprint.get(raw.murmur2);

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
    fetchMcimModrinthTranslations(fetcher, mrProjectIds),
    fetchMcimCurseForgeTranslations(fetcher, cfModIds),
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
