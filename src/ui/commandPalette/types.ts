import type { ThemeMode } from "../../domain/appearance.js";
import type { ModItem, ServerCatalog } from "../../domain/catalogSchema.js";
import type { Locale } from "../../domain/locale.js";
import type { FilterFacet, SortDir, SortField } from "../../domain/ordering.js";
import type { QueryAnalysis } from "../../domain/query/types.js";
import type { SideTag } from "../../domain/side.js";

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
  allowThemeToggle?: boolean;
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
