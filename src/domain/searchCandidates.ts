import { translateCategory } from "../i18n/messages.js";
import type { ModItem, ServerCatalog } from "./catalogSchema.js";
import { normalizeCategoryKey } from "./categories.js";
import { DEFAULT_LOCALE, type Locale } from "./locale.js";
import { getModDescriptionDisplay } from "./localize/descriptions.js";
import { getModDisplayNames, getServerDisplayName } from "./localize/names.js";

export function getServerNameCandidates(
  server: Pick<ServerCatalog, "id" | "name">,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  return [getServerDisplayName(server, locale), server.id];
}

export function getServerSearchCandidates(
  server: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  return [...getServerNameCandidates(server, locale), server.loader, server.mcVersion];
}

export function getModSearchCandidates(
  mod: Pick<
    ModItem,
    | "modId"
    | "nameEn"
    | "nameZh"
    | "description"
    | "translatedDescription"
    | "filename"
    | "categories"
  >,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  const names = getModDisplayNames(mod, locale);
  const descDisplay = getModDescriptionDisplay(mod, locale, "hover");
  return [
    names.primary,
    names.secondary ?? "",
    descDisplay?.original ?? "",
    descDisplay?.translated ?? "",
    mod.modId,
    mod.filename,
    ...mod.categories.flatMap((category) => [
      category,
      normalizeCategoryKey(category),
      translateCategory(category, locale),
    ]),
  ];
}

export function matchesSearchCandidates(query: string, candidates: readonly string[]): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  return candidates.some((candidate) => candidate.toLowerCase().includes(q));
}
