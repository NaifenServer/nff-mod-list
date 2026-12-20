import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  renderComponent,
  rowSortingFeature,
  type SortFn,
  tableFeatures,
} from "@tanstack/svelte-table";
import type { ModItem } from "../../../domain/schema.js";
import type { MessageKey } from "../../../i18n/index.js";
import TableCellIcon from "./TableCellIcon.svelte";

export type TableColumnId =
  | "icon"
  | "nameZh"
  | "nameEn"
  | "version"
  | "side"
  | "categories"
  | "filename"
  | "links";

export const TABLE_COLUMN_LABEL_KEYS: Record<TableColumnId, MessageKey> = {
  icon: "table.colIcon",
  nameZh: "table.colNameZh",
  nameEn: "table.colNameEn",
  version: "table.colVersion",
  side: "table.colSide",
  categories: "table.colCategories",
  filename: "table.colFilename",
  links: "table.colLinks",
};

export interface ModColumnMeta {
  id: TableColumnId;
  widthClass: string;
  storeSort?: "name" | "side";
  localSortable?: boolean;
  filterKind?: "side" | "categories";
  align?: "left" | "center" | "right";
}

export const ledgerFeatures = tableFeatures({
  columnVisibilityFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  columnMeta: {} as ModColumnMeta,
});

export type LedgerFeatures = typeof ledgerFeatures;

const zhCollator = new Intl.Collator("zh-Hans-CN", {
  sensitivity: "base",
  numeric: true,
});

const compareZhString: SortFn<LedgerFeatures, ModItem> = (rowA, rowB, columnId) => {
  const a = String(rowA.getValue(columnId) ?? "");
  const b = String(rowB.getValue(columnId) ?? "");
  return zhCollator.compare(a, b);
};

const compareCategories: SortFn<LedgerFeatures, ModItem> = (rowA, rowB) => {
  const aFirst = rowA.original.categories[0] ?? "\uffff";
  const bFirst = rowB.original.categories[0] ?? "\uffff";
  const cmp = zhCollator.compare(aFirst, bFirst);
  if (cmp !== 0) return cmp;
  return zhCollator.compare(
    rowA.original.nameZh ?? rowA.original.nameEn,
    rowB.original.nameZh ?? rowB.original.nameEn,
  );
};

const helper = createColumnHelper<LedgerFeatures, ModItem>();

export function createLedgerColumns() {
  return helper.columns([
    helper.display({
      id: "icon",
      enableSorting: false,
      enableHiding: true,
      cell: (ctx) =>
        renderComponent(TableCellIcon, {
          iconUrl: ctx.row.original.iconUrl,
          name: ctx.row.original.nameZh ?? ctx.row.original.nameEn,
        }),
      meta: {
        id: "icon",
        widthClass: "w-[44px]",
        align: "center",
      },
    }),
    helper.accessor((row) => row.nameZh ?? row.nameEn, {
      id: "nameZh",
      enableHiding: false,
      enableSorting: false,
      meta: {
        id: "nameZh",
        widthClass: "w-[19%]",
        storeSort: "name",
      },
    }),
    helper.accessor("nameEn", {
      id: "nameEn",
      sortFn: compareZhString,
      meta: {
        id: "nameEn",
        widthClass: "w-[17%]",
        localSortable: true,
      },
    }),
    helper.accessor("version", {
      id: "version",
      sortFn: compareZhString,
      meta: {
        id: "version",
        widthClass: "w-[10%]",
        localSortable: true,
      },
    }),
    helper.accessor("side", {
      id: "side",
      enableSorting: false,
      meta: {
        id: "side",
        widthClass: "w-[176px]",
        storeSort: "side",
        filterKind: "side",
      },
    }),
    helper.accessor((row) => row.categories.join(" / "), {
      id: "categories",
      sortFn: compareCategories,
      meta: {
        id: "categories",
        widthClass: "w-[224px]",
        localSortable: true,
        filterKind: "categories",
      },
    }),
    helper.accessor("filename", {
      id: "filename",
      sortFn: compareZhString,
      meta: {
        id: "filename",
        widthClass: "w-[15%]",
        localSortable: true,
      },
    }),
    helper.display({
      id: "links",
      enableSorting: false,
      meta: {
        id: "links",
        widthClass: "w-[124px]",
      },
    }),
  ]);
}
