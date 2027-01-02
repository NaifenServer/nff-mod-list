import type { RawModFile } from "../../domain/shared/workerSchema.js";
import { chunkArray } from "../chunk.js";

const CURSEFORGE_CHUNK_SIZE = 50;

export interface CurseForgeFingerprintMatch {
  id: number;
  file?: { fileFingerprint?: number };
}

export interface CurseForgeCategoryResponse {
  id?: number;
  slug?: string;
  name?: string;
}

export interface CurseForgeModResponse {
  id: number;
  slug: string;
  name: string;
  summary?: string;
  logo?: { thumbnailUrl?: string; url?: string } | null;
  links?: { websiteUrl?: string };
  categories?: CurseForgeCategoryResponse[];
}

export interface CurseForgeLookupResult {
  byFingerprint: Map<number, CurseForgeModResponse>;
  failedSha: ReadonlySet<string>;
}

export async function fetchCurseForgeLookup(
  fetcher: typeof fetch,
  mods: readonly RawModFile[],
  apiKey: string,
): Promise<CurseForgeLookupResult> {
  const byFingerprint = new Map<number, CurseForgeModResponse>();
  const failedSha = new Set<string>();

  for (const chunk of chunkArray(mods, CURSEFORGE_CHUNK_SIZE)) {
    let chunkOk = true;
    try {
      const fpResp = await fetcher("https://api.curseforge.com/v1/fingerprints/432", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-api-key": apiKey,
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
              "x-api-key": apiKey,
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
                byFingerprint.set(fp, mod);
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
        failedSha.add(m.sha512);
      }
    }
  }

  return { byFingerprint, failedSha };
}
