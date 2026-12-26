import type {
  Column,
  ColumnVisibilityState,
  Row,
  SortingState,
  Updater,
} from "@tanstack/svelte-table";
import type { ModItem } from "../../../domain/catalogSchema.js";
import type { ActiveSortField, SortDir, SortField } from "../../../domain/ordering.js";
import type { ModDisplaySettings } from "../../shared/modDisplaySettings.js";
import type { ModColumnMeta, TableColumnFeatures } from "./columns.js";

export type TableColumn = Column<TableColumnFeatures, ModItem, unknown>;
export type TableSortState = "asc" | "desc" | null;

export type HeaderSortAction =
  | { kind: "store"; field: ActiveSortField }
  | { kind: "local"; sorting: SortingState };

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

export function mergeColumnVisibility(
  settingsVisibility: ColumnVisibilityState,
  overrides: ColumnVisibilityState,
): ColumnVisibilityState {
  return { ...settingsVisibility, ...overrides };
}

export function pruneChangedSettingsOverrides(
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

export function columnVisibilityOverridesFromUpdater(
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

export function showAllColumnOverrides(
  columns: readonly TableColumn[],
  settingsVisibility: ColumnVisibilityState,
): ColumnVisibilityState {
  const overrides: ColumnVisibilityState = {};
  for (const col of columns) {
    if (col.getCanHide() && settingsVisibility[col.id] === false) {
      overrides[col.id] = true;
    }
  }
  return overrides;
}

export function storeSortKey(sortBy: SortField, sortDir: SortDir): string {
  return `${sortBy}:${sortDir}`;
}

export function nextLocalSorting(sorting: SortingState, columnId: string): SortingState {
  const current = sorting.find((s) => s.id === columnId);
  if (!current) return [{ id: columnId, desc: false }];
  if (!current.desc) return [{ id: columnId, desc: true }];
  return [];
}

export function resolveHeaderSortAction(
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

export function getColumnSortState(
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
