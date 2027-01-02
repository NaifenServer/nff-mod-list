import type { Column } from "@tanstack/svelte-table";
import type { ModItem } from "../../../domain/shared/catalogSchema.js";
import type { Locale } from "../../../i18n/locale.js";
import { t } from "../../../i18n/messages.js";
import {
  type ModColumnMeta,
  TABLE_COLUMN_LABEL_KEYS,
  type TableColumnFeatures,
  type TableColumnId,
} from "./columns.js";

export const TABLE_NARROW_MEDIA_QUERY = "(max-width: 51.25rem)";

export interface TableColumnMenuItem {
  id: string;
  label: string;
  visible: boolean;
  canHide: boolean;
  onToggle: () => void;
}

export function buildLeafColumnMenuItems(
  columns: readonly Column<TableColumnFeatures, ModItem, unknown>[],
  locale: Locale,
): TableColumnMenuItem[] {
  return columns.map((col) => {
    const meta = col.columnDef.meta as ModColumnMeta | undefined;
    return {
      id: col.id,
      label: meta ? t(locale, TABLE_COLUMN_LABEL_KEYS[meta.id]) : col.id,
      visible: col.getIsVisible(),
      canHide: col.getCanHide(),
      onToggle: () => col.toggleVisibility(),
    };
  });
}

export function buildFilterColumnMenuItems(
  columnIds: readonly TableColumnId[],
  visibility: Readonly<Record<TableColumnId, boolean>>,
  locale: Locale,
  onToggle: (colId: TableColumnId) => void,
): TableColumnMenuItem[] {
  return columnIds.map((colId) => ({
    id: colId,
    label: t(locale, TABLE_COLUMN_LABEL_KEYS[colId]),
    visible: visibility[colId],
    canHide: colId !== "name",
    onToggle: () => onToggle(colId),
  }));
}

export function resolveNextMenuItemIndex(
  currentIndex: number,
  key: string,
  itemCount: number,
): number | null {
  if (itemCount <= 0) return null;
  if (key === "Home") return 0;
  if (key === "End") return itemCount - 1;
  if (key === "ArrowDown") {
    return currentIndex < 0 ? 0 : (currentIndex + 1) % itemCount;
  }
  if (key === "ArrowUp") {
    return currentIndex < 0 ? itemCount - 1 : (currentIndex - 1 + itemCount) % itemCount;
  }
  return null;
}
