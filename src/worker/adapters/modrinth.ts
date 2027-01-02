import type { RawModFile } from "../../domain/shared/workerSchema.js";
import { chunkArray } from "../chunk.js";

const MODRINTH_CHUNK_SIZE = 100;
const MODRINTH_USER_AGENT = "nff-mod-list/0.1.0 (github.com/nff-mod-list)";

export interface ModrinthVersionResponse {
  project_id: string;
  version_number?: string;
}

export interface ModrinthProjectResponse {
  id: string;
  slug: string;
  title: string;
  description?: string;
  icon_url?: string | null;
  categories?: string[];
  client_side?: string;
  server_side?: string;
}

export interface ModrinthLookupResult {
  versions: Map<string, ModrinthVersionResponse>;
  projects: Map<string, ModrinthProjectResponse>;
  failedSha: ReadonlySet<string>;
}

export async function fetchModrinthLookup(
  fetcher: typeof fetch,
  mods: readonly RawModFile[],
): Promise<ModrinthLookupResult> {
  const versions = new Map<string, ModrinthVersionResponse>();
  const projects = new Map<string, ModrinthProjectResponse>();
  const failedSha = new Set<string>();

  for (const chunk of chunkArray(mods, MODRINTH_CHUNK_SIZE)) {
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
          versions.set(hash, ver);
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
              projects.set(p.id, p);
            }
          }
        } catch {
          chunkOk = false;
        }
      }
    }

    if (!chunkOk) {
      for (const m of chunk) {
        failedSha.add(m.sha512);
      }
    }
  }

  return { versions, projects, failedSha };
}
