export type SortField = "name" | "side" | "version";
export const SORT_FIELD_ORDER = ["name", "side"] as const;
export type ActiveSortField = (typeof SORT_FIELD_ORDER)[number];

export const FILTER_FACET_ORDER = ["server", "side", "category", "mod", "plugin"] as const;
export type FilterFacet = (typeof FILTER_FACET_ORDER)[number];

export const COMMAND_CATEGORY_ORDER = ["actions", "sorts", "filters"] as const;
export type CommandCategory = (typeof COMMAND_CATEGORY_ORDER)[number];

export type SortDir = "asc" | "desc";
