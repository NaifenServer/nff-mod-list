import {
  type CachedTranslation,
  McimCurseForgeTranslationSchema,
  McimModrinthTranslationSchema,
} from "../../domain/shared/workerSchema.js";

const MCIM_USER_AGENT = "nff-mod-list/0.1.0";
const MCIM_MODRINTH_TRANSLATE_URL = "https://mod.mcimirror.top/translate/modrinth";
const MCIM_CURSEFORGE_TRANSLATE_URL = "https://mod.mcimirror.top/translate/curseforge";

export interface McimTranslations<TId> {
  ok: boolean;
  byId: Map<TId, CachedTranslation>;
}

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
): Promise<McimTranslations<TId>> {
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

export async function fetchMcimModrinthTranslations(
  fetcher: typeof fetch,
  projectIds: readonly string[],
): Promise<McimTranslations<string>> {
  if (projectIds.length === 0) return { ok: true, byId: new Map() };
  return fetchMcimTranslations(
    fetcher,
    MCIM_MODRINTH_TRANSLATE_URL,
    { project_ids: projectIds },
    parseMcimModrinthTranslation,
  );
}

export async function fetchMcimCurseForgeTranslations(
  fetcher: typeof fetch,
  modIds: readonly number[],
): Promise<McimTranslations<number>> {
  if (modIds.length === 0) return { ok: true, byId: new Map() };
  return fetchMcimTranslations(
    fetcher,
    MCIM_CURSEFORGE_TRANSLATE_URL,
    { modids: modIds },
    parseMcimCurseForgeTranslation,
  );
}
