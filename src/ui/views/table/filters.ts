import type { ServerLoader } from "../../../domain/catalogSchema.js";
import type { Locale } from "../../../domain/locale.js";
import { SIDE_FACET_ORDER, type SideTag } from "../../../domain/side.js";
import { t, translateSideTag } from "../../../i18n/messages.js";

export interface FilterOption {
  value: string;
  label: string;
  count: number;
}

export type FilterKind = "side" | "categories";

export type CategoryFilterSource = ReadonlyArray<{ id: string; label: string; count: number }>;

export function buildSideFilterOptions(
  sideCounts: Record<SideTag, number>,
  locale: Locale,
): FilterOption[] {
  return SIDE_FACET_ORDER.map((tag) => ({
    value: tag,
    label: translateSideTag(tag, locale),
    count: sideCounts[tag],
  }));
}

export function buildCategoryFilterOptions(categories: CategoryFilterSource): FilterOption[] {
  return categories.map((cat) => ({
    value: cat.id,
    label: cat.label,
    count: cat.count,
  }));
}

export function getActiveFilterCount(
  filterKind: FilterKind | undefined,
  sideFilters: readonly SideTag[],
  categoryFilters: readonly string[],
): number {
  if (filterKind === "side") return sideFilters.length;
  if (filterKind === "categories") return categoryFilters.length;
  return 0;
}

export function resolveLoaderNames(
  loaders: readonly ServerLoader[],
  locale: Locale,
): { mod: string; plugin: string } {
  return {
    mod: loaders.find((l) => l.kind === "mod")?.name ?? t(locale, "export.kindMod"),
    plugin: loaders.find((l) => l.kind === "plugin")?.name ?? t(locale, "export.kindPlugin"),
  };
}
