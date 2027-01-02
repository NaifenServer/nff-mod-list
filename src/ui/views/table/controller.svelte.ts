import type {
  Column,
  ColumnVisibilityState,
  Row,
  SortingState,
  Updater,
} from "@tanstack/svelte-table";
import { tick, untrack } from "svelte";
import { SvelteSet } from "svelte/reactivity";
import type { ModItem } from "../../../domain/shared/catalogSchema.js";
import type { Locale } from "../../../i18n/locale.js";
import type { ActiveSortField, SortDir, SortField } from "../../../domain/ordering.js";
import { SIDE_FACET_ORDER, type SideTag } from "../../../domain/shared/side.js";
import { translateSideTag } from "../../../i18n/messages.js";
import type { ModDisplaySettings } from "../../settings/modDisplaySettings.js";
import type { ModColumnMeta, TableColumnFeatures, TableColumnId } from "./columns.js";

export type TableColumn = Column<TableColumnFeatures, ModItem, unknown>;
export type TableSortState = "asc" | "desc" | null;

export interface FilterOption {
  value: string;
  label: string;
  count: number;
}

export type FilterKind = "side" | "categories";

export type CategoryFilterSource = ReadonlyArray<{ id: string; label: string; count: number }>;

export const COLLAPSED_ROW_SETTLE_MS = 180;

type HeaderSortAction =
  { kind: "store"; field: ActiveSortField } | { kind: "local"; sorting: SortingState };

interface RowTogglePlan {
  expanded: boolean;
  collapsedAnimation: boolean;
}

export function buildSettingsColumnVisibility(settings: ModDisplaySettings): ColumnVisibilityState {
  return {
    icon: settings.showModIcons,
    secondaryName: settings.showSecondaryName,
    version: settings.showVersion,
    side: settings.showSideBadges,
    categories: settings.showCategories,
    filename: settings.showFilenames,
    links: settings.platformLinksVisibility !== "hidden",
  };
}

function mergeColumnVisibility(
  settingsVisibility: ColumnVisibilityState,
  overrides: ColumnVisibilityState,
): ColumnVisibilityState {
  return { ...settingsVisibility, ...overrides };
}

function pruneChangedSettingsOverrides(
  previous: ColumnVisibilityState | null,
  current: ColumnVisibilityState,
  overrides: ColumnVisibilityState,
): ColumnVisibilityState | null {
  if (previous === null) return null;
  const next: ColumnVisibilityState = { ...overrides };
  let changed = false;
  for (const key of Object.keys(current)) {
    if (previous[key] !== current[key] && key in next) {
      delete next[key];
      changed = true;
    }
  }
  return changed ? next : null;
}

function columnVisibilityOverridesFromUpdater(
  previous: ColumnVisibilityState,
  updater: Updater<ColumnVisibilityState>,
  settingsVisibility: ColumnVisibilityState,
  overrides: ColumnVisibilityState,
): ColumnVisibilityState {
  const next = typeof updater === "function" ? updater(previous) : updater;
  const nextOverrides: ColumnVisibilityState = { ...overrides };
  for (const [key, val] of Object.entries(next)) {
    if (val === settingsVisibility[key]) {
      delete nextOverrides[key];
    } else {
      nextOverrides[key] = val;
    }
  }
  return nextOverrides;
}

export function storeSortKey(sortBy: SortField, sortDir: SortDir): string {
  return `${sortBy}:${sortDir}`;
}

function nextLocalSorting(sorting: SortingState, columnId: string): SortingState {
  const current = sorting.find((s) => s.id === columnId);
  if (!current) return [{ id: columnId, desc: false }];
  if (!current.desc) return [{ id: columnId, desc: true }];
  return [];
}

function resolveHeaderSortAction(
  column: TableColumn,
  localSorting: SortingState,
): HeaderSortAction | null {
  const meta = column.columnDef.meta as ModColumnMeta | undefined;
  if (meta?.storeSort) {
    return { kind: "store", field: meta.storeSort };
  }
  if (meta?.localSortable) {
    return { kind: "local", sorting: nextLocalSorting(localSorting, column.id) };
  }
  return null;
}

function computeColumnSortState(
  column: TableColumn,
  localSorting: SortingState,
  storeSortBy: SortField,
  storeSortDir: SortDir,
): TableSortState {
  const meta = column.columnDef.meta as ModColumnMeta | undefined;
  if (localSorting.length > 0) {
    const hit = localSorting.find((s) => s.id === column.id);
    if (!hit) return null;
    return hit.desc ? "desc" : "asc";
  }
  if (meta?.storeSort && storeSortBy === meta.storeSort) {
    return storeSortDir;
  }
  return null;
}

export function collectDisplayedMods(
  isActiveHybrid: boolean,
  modRows: readonly Row<TableColumnFeatures, ModItem>[],
  pluginRows: readonly Row<TableColumnFeatures, ModItem>[],
): ModItem[] {
  if (isActiveHybrid) {
    return [...modRows.map((r) => r.original), ...pluginRows.map((r) => r.original)];
  }
  return modRows.map((r) => r.original);
}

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

function resolveRowTogglePlan(expanded: boolean): RowTogglePlan {
  if (expanded) {
    return { expanded: false, collapsedAnimation: true };
  }
  return { expanded: true, collapsedAnimation: false };
}

function escapeSelectorAttr(value: string): string {
  if (typeof CSS !== "undefined" && typeof CSS.escape === "function") {
    return CSS.escape(value);
  }
  return value.replace(/["\\]/g, "\\$&");
}

function shouldRestoreRowToggleFocus(activeEl: HTMLElement | null, rowId: string): boolean {
  if (activeEl === null) return false;
  return (
    activeEl.dataset?.rowToggle === rowId ||
    Boolean(
      activeEl.closest?.("tr")?.querySelector(`[data-row-toggle="${escapeSelectorAttr(rowId)}"]`),
    )
  );
}

export function isInteractiveRowClickTarget(target: EventTarget | null): boolean {
  return Boolean((target as HTMLElement | null)?.closest?.("a, button"));
}

/** Reactive column-visibility controller merging display settings with per-session overrides. */
export function createTableColumnVisibilityController(getSettings: () => ModDisplaySettings) {
  let overrides = $state<ColumnVisibilityState>({});
  const settingsVisibility = $derived<ColumnVisibilityState>(
    buildSettingsColumnVisibility(getSettings()),
  );
  const effectiveVisibility = $derived<ColumnVisibilityState>(
    mergeColumnVisibility(settingsVisibility, overrides),
  );

  let prevSettingsVisibility: ColumnVisibilityState | null = null;

  function reconcileSettings(): void {
    const current = settingsVisibility;
    const nextOverrides = pruneChangedSettingsOverrides(
      prevSettingsVisibility,
      current,
      untrack(() => overrides),
    );
    if (nextOverrides !== null) {
      overrides = nextOverrides;
    }
    prevSettingsVisibility = { ...current };
  }

  function applyUpdater(updater: Updater<ColumnVisibilityState>): void {
    overrides = columnVisibilityOverridesFromUpdater(
      effectiveVisibility,
      updater,
      settingsVisibility,
      overrides,
    );
  }

  function toggleColumn(colId: TableColumnId): void {
    if (colId === "name") return;
    const baseVisible = settingsVisibility[colId] ?? true;
    const currentVisible = overrides[colId] ?? baseVisible;
    const nextVisible = !currentVisible;
    const nextOverrides: ColumnVisibilityState = { ...overrides };
    if (nextVisible === baseVisible) {
      delete nextOverrides[colId];
    } else {
      nextOverrides[colId] = nextVisible;
    }
    overrides = nextOverrides;
  }

  function showAll(hideableColumnIds: readonly string[]): void {
    const nextOverrides: ColumnVisibilityState = {};
    for (const id of hideableColumnIds) {
      if (settingsVisibility[id] === false) {
        nextOverrides[id] = true;
      }
    }
    overrides = nextOverrides;
  }

  return {
    get overrides() {
      return overrides;
    },
    get settingsVisibility() {
      return settingsVisibility;
    },
    get effectiveVisibility() {
      return effectiveVisibility;
    },
    reconcileSettings,
    applyUpdater,
    toggleColumn,
    showAll,
  };
}

/** Reactive row/category expansion and collapse-settle animation controller for table views. */
export function createTableRowExpansionController(options?: {
  getScrollContainer?: () => HTMLElement | null;
  settleMs?: number;
}) {
  const settleMs = options?.settleMs ?? COLLAPSED_ROW_SETTLE_MS;
  const expandedRowIds = new SvelteSet<string>();
  const expandedCategoryRowIds = new SvelteSet<string>();
  const collapsedRowIds = new SvelteSet<string>();
  const collapsedTimers = new Map<string, ReturnType<typeof setTimeout>>();

  function clearCollapsedState(): void {
    for (const timer of collapsedTimers.values()) {
      clearTimeout(timer);
    }
    collapsedTimers.clear();
    collapsedRowIds.clear();
  }

  function toggleRow(rowId: string): void {
    const activeEl =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const shouldRestoreFocus = shouldRestoreRowToggleFocus(activeEl, rowId);
    const plan = resolveRowTogglePlan(expandedRowIds.has(rowId));

    const prevTimer = collapsedTimers.get(rowId);
    if (prevTimer) {
      clearTimeout(prevTimer);
      collapsedTimers.delete(rowId);
    }

    if (plan.expanded) {
      collapsedRowIds.delete(rowId);
      expandedRowIds.add(rowId);
    } else {
      expandedRowIds.delete(rowId);
      if (plan.collapsedAnimation) {
        collapsedRowIds.add(rowId);
        collapsedTimers.set(
          rowId,
          setTimeout(() => {
            collapsedRowIds.delete(rowId);
            collapsedTimers.delete(rowId);
          }, settleMs),
        );
      }
    }

    if (shouldRestoreFocus) {
      void tick().then(() => {
        options
          ?.getScrollContainer?.()
          ?.querySelector<HTMLButtonElement>(
            `button[data-row-toggle="${escapeSelectorAttr(rowId)}"]`,
          )
          ?.focus();
      });
    }
  }

  function handleRowClick(rowId: string, event: MouseEvent): void {
    if (isInteractiveRowClickTarget(event.target)) return;
    if (typeof window !== "undefined" && window.getSelection?.()?.toString().trim().length) return;
    toggleRow(rowId);
  }

  function toggleCategory(rowId: string): void {
    if (expandedCategoryRowIds.has(rowId)) {
      expandedCategoryRowIds.delete(rowId);
    } else {
      expandedCategoryRowIds.add(rowId);
    }
  }

  function reset(): void {
    expandedRowIds.clear();
    expandedCategoryRowIds.clear();
    clearCollapsedState();
  }

  function destroy(): void {
    clearCollapsedState();
  }

  return {
    expandedRowIds,
    expandedCategoryRowIds,
    collapsedRowIds,
    toggleRow,
    handleRowClick,
    toggleCategory,
    reset,
    destroy,
  };
}

/** Reactive Data Table controller composing column visibility, row expansion, and sort handoff. */
export function createDataTableController(options: {
  getSettings: () => ModDisplaySettings;
  getStoreSort: () => { sortBy: SortField; sortDir: SortDir };
  onStoreSort: (field: ActiveSortField) => void;
  getScrollContainer?: () => HTMLElement | null;
  settleMs?: number;
}) {
  const columnVisibility = createTableColumnVisibilityController(options.getSettings);
  const expansion = createTableRowExpansionController({
    getScrollContainer: options.getScrollContainer,
    settleMs: options.settleMs,
  });

  let localSorting = $state<SortingState>([]);
  let prevStoreSort = "";

  function setLocalSorting(updater: Updater<SortingState>): void {
    localSorting = typeof updater === "function" ? updater(localSorting) : updater;
  }

  function syncStoreSort(): void {
    const { sortBy, sortDir } = options.getStoreSort();
    const key = storeSortKey(sortBy, sortDir);
    if (prevStoreSort !== "" && key !== prevStoreSort) {
      localSorting = [];
    }
    prevStoreSort = key;
  }

  function handleHeaderSort(column: TableColumn): void {
    const action = resolveHeaderSortAction(column, localSorting);
    if (!action) return;
    if (action.kind === "store") {
      localSorting = [];
      options.onStoreSort(action.field);
      return;
    }
    localSorting = action.sorting;
  }

  function getColumnSortState(column: TableColumn): TableSortState {
    const { sortBy, sortDir } = options.getStoreSort();
    return computeColumnSortState(column, localSorting, sortBy, sortDir);
  }

  return {
    columnVisibility,
    expansion,
    get localSorting() {
      return localSorting;
    },
    setLocalSorting,
    syncStoreSort,
    handleHeaderSort,
    getColumnSortState,
  };
}
