import { type MessageKey, t } from "../../i18n/messages.js";
import { SUPPORTED_LOCALES } from "../../i18n/locale.js";
import {
  type ActiveSortField,
  COMMAND_CATEGORY_ORDER,
  type CommandCategory,
  FILTER_FACET_ORDER,
  type FilterFacet,
  SORT_FIELD_ORDER,
  type SortDir,
} from "../ordering.js";
import { SIDE_FACET_ORDER, type SideTag } from "../shared/side.js";
import type { QuerySectionKind } from "./types.js";

export const FACET_LABEL_KEYS: Record<FilterFacet, MessageKey> = {
  server: "palette.facetServer",
  side: "sidebar.side",
  category: "palette.facetCategory",
  mod: "export.kindMod",
  plugin: "export.kindPlugin",
};

export const SIDE_LABEL_KEYS: Record<SideTag, MessageKey> = {
  server: "side.server",
  client: "side.client",
  unknown: "side.unknown",
};

export const COMMAND_CATEGORY_LABEL_KEYS: Record<CommandCategory, MessageKey> = {
  actions: "palette.actions",
  sorts: "palette.sorts",
  filters: "palette.filters",
};

export const SECTION_WRAPPER_KEYS: Record<QuerySectionKind, MessageKey> = {
  filters: "palette.sectionFilters",
  sorts: "palette.sectionSorts",
};

export const SORT_FIELD_LABEL_KEYS: Record<ActiveSortField, MessageKey> = {
  name: "toolbar.sortName",
  side: "toolbar.sortSide",
};

export const SORT_DIRECTION_LABEL_KEYS: Record<SortDir, MessageKey> = {
  asc: "palette.sortAsc",
  desc: "palette.sortDesc",
};

function registerAlias<T>(table: Record<string, T>, raw: string, target: T): void {
  const normalized = raw.trim().toLowerCase();
  if (!normalized || normalized.includes(":") || normalized.includes("：")) return;
  table[normalized] = target;
}

const FIELD_ALIASES: Record<string, FilterFacet> = {};
const SIDE_ALIASES: Record<string, SideTag> = {};
const COMMAND_CATEGORY_ALIASES: Record<string, CommandCategory> = {};
const SORT_FIELD_ALIASES: Record<string, ActiveSortField> = {};
const SORT_DIRECTION_ALIASES: Record<string, SortDir> = {};

// Canonical English keys
for (const field of FILTER_FACET_ORDER) {
  registerAlias(FIELD_ALIASES, field, field);
}
for (const side of SIDE_FACET_ORDER) {
  registerAlias(SIDE_ALIASES, side, side);
}
for (const category of COMMAND_CATEGORY_ORDER) {
  registerAlias(COMMAND_CATEGORY_ALIASES, category, category);
}
for (const field of SORT_FIELD_ORDER) {
  registerAlias(SORT_FIELD_ALIASES, field, field);
}
registerAlias(SORT_DIRECTION_ALIASES, "asc", "asc");
registerAlias(SORT_DIRECTION_ALIASES, "desc", "desc");

// Locale-derived labels from ui.json catalogs
for (const locale of SUPPORTED_LOCALES) {
  for (const field of FILTER_FACET_ORDER) {
    registerAlias(FIELD_ALIASES, t(locale, FACET_LABEL_KEYS[field]), field);
  }
  for (const side of SIDE_FACET_ORDER) {
    registerAlias(SIDE_ALIASES, t(locale, SIDE_LABEL_KEYS[side]), side);
  }
  for (const category of COMMAND_CATEGORY_ORDER) {
    registerAlias(
      COMMAND_CATEGORY_ALIASES,
      t(locale, COMMAND_CATEGORY_LABEL_KEYS[category]),
      category,
    );
  }
  registerAlias(COMMAND_CATEGORY_ALIASES, t(locale, SECTION_WRAPPER_KEYS.sorts), "sorts");
  registerAlias(COMMAND_CATEGORY_ALIASES, t(locale, SECTION_WRAPPER_KEYS.filters), "filters");
  for (const field of SORT_FIELD_ORDER) {
    registerAlias(SORT_FIELD_ALIASES, t(locale, SORT_FIELD_LABEL_KEYS[field]), field);
  }
  registerAlias(SORT_DIRECTION_ALIASES, t(locale, SORT_DIRECTION_LABEL_KEYS.asc), "asc");
  registerAlias(SORT_DIRECTION_ALIASES, t(locale, SORT_DIRECTION_LABEL_KEYS.desc), "desc");
}

function groupAliases<K extends string>(
  table: Record<string, K>,
  keys: readonly K[],
): Record<K, readonly string[]> {
  const grouped = {} as Record<K, string[]>;
  for (const key of keys) {
    grouped[key] = [];
  }
  for (const [alias, target] of Object.entries(table)) {
    grouped[target].push(alias);
  }
  return grouped;
}

export const FIELD_ALIAS_LIST: Record<FilterFacet, readonly string[]> = groupAliases(
  FIELD_ALIASES,
  FILTER_FACET_ORDER,
);

export const COMMAND_CATEGORY_ALIAS_LIST: Record<CommandCategory, readonly string[]> = groupAliases(
  COMMAND_CATEGORY_ALIASES,
  COMMAND_CATEGORY_ORDER,
);

export const SORT_DIRECTION_ALIAS_LIST: Record<SortDir, readonly string[]> = groupAliases(
  SORT_DIRECTION_ALIASES,
  ["asc", "desc"],
);

export function resolveQueryField(rawKey: string): FilterFacet | null {
  return FIELD_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveSortField(raw: string): ActiveSortField | null {
  return SORT_FIELD_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function resolveSortDirection(raw: string): SortDir | null {
  return SORT_DIRECTION_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function isSortDirectionPrefix(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  if (!lower) return true;
  return Object.keys(SORT_DIRECTION_ALIASES).some((alias) => alias.startsWith(lower));
}

export function resolveSideAlias(rawValue: string): SideTag | null {
  return SIDE_ALIASES[rawValue.trim().toLowerCase()] ?? null;
}

export function resolveCommandCategoryAlias(rawKey: string): CommandCategory | null {
  return COMMAND_CATEGORY_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveQuerySectionKind(rawKey: string): QuerySectionKind | null {
  const category = resolveCommandCategoryAlias(rawKey);
  return category === "filters" || category === "sorts" ? category : null;
}
