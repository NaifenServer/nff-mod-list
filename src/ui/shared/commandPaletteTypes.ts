import { evaluateCrossServerQuery, filterCrossServerEntries } from "../../domain/catalog.js";
import {
  autoCloseTrailingQuery,
  findQuerySections,
  type QueryAnalysis,
  type QuerySection,
  type QuerySectionKind,
} from "../../domain/query.js";
import type {
  ActiveSortField,
  FilterFacet,
  Locale,
  ModItem,
  ServerCatalog,
  SideTag,
  SortDir,
  SortField,
  ThemeMode,
} from "../../domain/schema.js";
import { type MessageKey, t } from "../../i18n/index.js";

export type PaletteMode =
  | "root"
  | "actions"
  | "sorts"
  | "filters"
  | "filter-values"
  | "query"
  | "search";

export type PaletteActionId =
  | "reset-filters"
  | "copy-port"
  | "export-txt"
  | "export-markdown"
  | "open-settings"
  | "cycle-theme";

export type PaletteItemKind =
  | "action"
  | "sort-field"
  | "sort-direction"
  | "filter-facet"
  | "filter-value"
  | "filter-fallback"
  | "variant"
  | "mod";

export type PaletteFillRule = "none" | "query";

export type PaletteExecuteOp =
  | { type: "fill"; nextInput: string; caret?: number }
  | { type: "action"; action: PaletteActionId }
  | { type: "apply-query"; query: string }
  | { type: "open-mod"; mod: ModItem };

export interface VariantFormulaToken {
  kind: "op" | "paren" | "slot";
  text: string;
  diff?: boolean;
}

export interface VariantMeaningPart {
  kind: "exclude" | "include" | "and" | "or" | "paren" | "val" | "punct";
  text: string;
  slot?: "A" | "B";
}

export interface QueryVariantOption {
  id: string;
  query: string;
  caret: number;
  matches: number;
  isDefault: boolean;
  formula: VariantFormulaToken[];
  meaningParts: VariantMeaningPart[];
}

export interface ActiveVariantRing {
  activeIdx: number;
  variants: QueryVariantOption[];
  blockStart: number;
  blockEnd: number;
}

export interface ZeroMatchAction {
  kind: "exit-quotes" | "auto-quote";
  tabFill: { nextInput: string; caret: number };
  enterApply: string;
}

export interface PaletteItem {
  id: string;
  groupId: string;
  kind: PaletteItemKind;
  /** Rendered with `text-foreground`; used on non-query items or display titles. */
  primaryText: string;
  /** Optional muted secondary label (`text-muted-foreground`). */
  secondaryText?: string;
  trailingText?: string;
  active?: boolean;
  disabled?: boolean;
  iconKey:
    | "actions"
    | "sorts"
    | "filters"
    | "reset"
    | "copy"
    | "export-txt"
    | "export-md"
    | "settings"
    | "theme"
    | "sort"
    | "server"
    | "side"
    | "category"
    | "mod"
    | "plugin"
    | "query";
  fillRule: PaletteFillRule;
  /** Explicit string inserted on Tab fill when fillRule is `query`. */
  fillValue?: string;
  /** Caret offset to restore after a Tab fill. */
  fillCaret?: number;
  execute: PaletteExecuteOp;
}

export interface PaletteGroup {
  id: string;
  heading: string;
  items: PaletteItem[];
}

export interface PaletteContextInput {
  inputValue: string;
  caret?: number;
  locale: Locale;
  servers: readonly ServerCatalog[];
  activeServer: ServerCatalog | null;
  sideFilters: readonly SideTag[];
  sideCounts: Record<SideTag, number>;
  categoryFilters: readonly string[];
  availableCategories: ReadonlyArray<{ id: string; label: string; count: number }>;
  sortBy: SortField;
  sortDir: SortDir;
  theme: ThemeMode;
  filteredCount: number;
}

export interface PaletteModelResult {
  mode: PaletteMode;
  activeFacet: FilterFacet | null;
  groups: PaletteGroup[];
  items: PaletteItem[];
  matchedModsCount: number;
  analysis: QueryAnalysis;
  hasHardErrors: boolean;
  isBlockedApply: boolean;
  zeroMatchAction: ZeroMatchAction | null;
  operatorTabFill: { nextInput: string; caret: number } | null;
  variantRing: ActiveVariantRing | null;
}

export interface PaletteKeyHint {
  id: string;
  keys: string[];
  label: string;
}

/** Side effects a palette item may trigger; supplied by the component that owns the store. */
export interface PaletteOpHost {
  resetFilters: () => void;
  copyServerPort: () => Promise<void> | void;
  exportFiltered: (format: "text" | "markdown") => void;
  cycleTheme: () => void;
  applyQuery: (query: string) => void;
  openSettings: () => void;
  openExternal: (url: string) => void;
}

export type PaletteOpOutcome =
  | { type: "fill"; nextInput: string; caret?: number }
  | { type: "done"; close: boolean };

export const FACET_LABEL_KEYS: Record<FilterFacet, MessageKey> = {
  server: "palette.facetServer",
  side: "sidebar.side",
  category: "palette.facetCategory",
  mod: "export.kindMod",
  plugin: "export.kindPlugin",
};

export const SORT_FIELD_LABEL_KEYS: Record<ActiveSortField, MessageKey> = {
  name: "toolbar.sortName",
  side: "toolbar.sortSide",
};

export const SORT_DIRECTION_LABEL_KEYS: Record<SortDir, MessageKey> = {
  asc: "palette.sortAsc",
  desc: "palette.sortDesc",
};

export const SECTION_HEADING_KEYS: Record<"actions" | "sorts" | "filters", MessageKey> = {
  actions: "palette.actions",
  sorts: "palette.sorts",
  filters: "palette.filters",
};

export function facetLabel(locale: Locale, facet: FilterFacet): string {
  return t(locale, FACET_LABEL_KEYS[facet]);
}

export function sortFieldLabel(locale: Locale, field: ActiveSortField): string {
  return t(locale, SORT_FIELD_LABEL_KEYS[field]);
}

export function sortDirectionLabel(locale: Locale, dir: SortDir): string {
  return t(locale, SORT_DIRECTION_LABEL_KEYS[dir]);
}

export function sectionWrapperLabel(locale: Locale, kind: QuerySectionKind): string {
  if (locale === "zh-CN") {
    return kind === "filters" ? "筛选" : "排序";
  }
  return kind === "filters" ? "Filters" : "Sorts";
}

export function clampCaret(input: string, caret: number | undefined): number {
  return Math.min(Math.max(caret ?? input.length, 0), input.length);
}

export function formatQuotedValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

export function unescapeQuoted(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === "\\" && i + 1 < raw.length) {
      i += 1;
      out += raw[i];
      continue;
    }
    out += raw[i];
  }
  return out;
}

export function isInsideDoubleQuotes(input: string, caret: number): boolean {
  let inQ = false;
  const limit = Math.min(Math.max(caret, 0), input.length);
  for (let i = 0; i < limit; i += 1) {
    if (inQ && input[i] === "\\" && i + 1 < limit) {
      i += 1;
      continue;
    }
    if (input[i] === '"') inQ = !inQ;
  }
  return inQ;
}

export function matchesSearchTerms(term: string, candidates: readonly string[]): boolean {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  return candidates.some((c) => c.toLowerCase().includes(q));
}

export function findSectionByKind(input: string, kind: QuerySectionKind): QuerySection | null {
  return findQuerySections(input).find((s) => s.kind === kind) ?? null;
}

export function findActiveSection(input: string, caret: number): QuerySection | null {
  const sections = findQuerySections(input);
  return (
    [...sections].reverse().find((s) => caret >= s.contentStart && caret <= s.contentEnd) ?? null
  );
}

export function findEnclosingClosingQuote(input: string, caret: number): number {
  let i = caret;
  while (i < input.length) {
    if (input[i] === "\\" && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (input[i] === '"') return i + 1;
    i += 1;
  }
  return input.length;
}

export function countFilteredCrossServer(ctx: PaletteContextInput, query: string): number {
  const closed = autoCloseTrailingQuery(query);
  const pool = evaluateCrossServerQuery(ctx.servers, closed, ctx.locale);
  return filterCrossServerEntries(pool, {
    viewSearch: "",
    sideFilters: ctx.sideFilters,
    categoryFilters: ctx.categoryFilters,
    locale: ctx.locale,
  }).length;
}
