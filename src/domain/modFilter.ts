import { translateCategory } from "../i18n/messages.js";
import type { ModItem, ServerCatalog } from "./shared/catalogSchema.js";
import { normalizeCategoryKey } from "./shared/categories.js";
import { getCollator } from "./collator.js";
import { DEFAULT_LOCALE, type Locale } from "../i18n/locale.js";
import { getModDisplayNames } from "../i18n/catalog.js";
import type { SortDir, SortField } from "./ordering.js";
import { parseQueryPlan } from "./query/analyze.js";
import { matchesModQuery } from "./query/match.js";
import { findQuerySections } from "./query/sections.js";
import { getModSearchCandidates } from "./searchCandidates.js";
import { getSideTags, SIDE_ORDER, type SideTag } from "./shared/side.js";

export function compareMods(
  a: ModItem,
  b: ModItem,
  sortBy: SortField,
  dir: 1 | -1,
  collator: Intl.Collator,
  locale: Locale,
): number {
  if (sortBy === "side") {
    const diff = SIDE_ORDER[a.side] - SIDE_ORDER[b.side];
    if (diff !== 0) return diff * dir;
  } else if (sortBy === "version") {
    const diff = collator.compare(a.version, b.version);
    if (diff !== 0) return diff * dir;
  }
  const aPrimary = getModDisplayNames(a, locale).primary;
  const bPrimary = getModDisplayNames(b, locale).primary;
  return collator.compare(aPrimary, bPrimary) * dir;
}

export function sortMods(
  mods: readonly ModItem[],
  sortBy: SortField,
  sortDir: SortDir,
  locale: Locale = DEFAULT_LOCALE,
): ModItem[] {
  const collator = getCollator(locale);
  const dir = sortDir === "asc" ? 1 : -1;
  return [...mods].sort((a, b) => compareMods(a, b, sortBy, dir, collator, locale));
}

export function filterAndSortMods(
  mods: readonly ModItem[],
  options: {
    query: string;
    sideFilters: readonly SideTag[];
    categoryFilters: readonly string[];
    sortBy: SortField;
    sortDir: SortDir;
    locale?: Locale;
    server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">;
  },
): ModItem[] {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const normalizedCategoryFilters = new Set(options.categoryFilters.map(normalizeCategoryKey));
  const trimmedQuery = options.query.trim();
  const plan = trimmedQuery ? parseQueryPlan(trimmedQuery) : { filter: null, sort: null };
  const hasSections = trimmedQuery ? findQuerySections(trimmedQuery).length > 0 : false;
  const plainTerms =
    trimmedQuery && !plan.filter && !plan.sort && !hasSections
      ? trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean)
      : [];
  const matched = mods.filter((mod) => {
    if (
      options.sideFilters.length > 0 &&
      !getSideTags(mod.side).some((tag) => options.sideFilters.includes(tag))
    ) {
      return false;
    }
    if (
      normalizedCategoryFilters.size > 0 &&
      !mod.categories.some((c) => normalizedCategoryFilters.has(normalizeCategoryKey(c)))
    ) {
      return false;
    }
    if (plan.filter) {
      return matchesModQuery(mod, plan.filter, { server: options.server, locale });
    }
    if (plainTerms.length > 0) {
      const haystack = getModSearchCandidates(mod, locale).join(" ").toLowerCase();
      return plainTerms.every((term) => haystack.includes(term));
    }
    return true;
  });

  if (plan.sort) return sortMods(matched, plan.sort.field, plan.sort.dir, locale);
  return sortMods(matched, options.sortBy, options.sortDir, locale);
}

export function computeSideCounts(mods: readonly ModItem[]): Record<SideTag, number> {
  const counts: Record<SideTag, number> = {
    server: 0,
    client: 0,
    unknown: 0,
  };
  for (const mod of mods) {
    for (const tag of getSideTags(mod.side)) {
      counts[tag] += 1;
    }
  }
  return counts;
}

export function computeAvailableCategories(
  mods: readonly ModItem[],
  locale: Locale = DEFAULT_LOCALE,
): Array<{ id: string; label: string; count: number }> {
  const collator = getCollator(locale);
  const map = new Map<string, number>();
  for (const mod of mods) {
    const seen = new Set<string>();
    for (const cat of mod.categories) {
      const id = normalizeCategoryKey(cat);
      if (seen.has(id)) continue;
      seen.add(id);
      map.set(id, (map.get(id) ?? 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([id, count]) => ({
      id,
      label: translateCategory(id, locale),
      count,
    }))
    .sort((a, b) => b.count - a.count || collator.compare(a.label, b.label));
}
