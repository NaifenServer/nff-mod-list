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
import type { TableColumnId } from "./copy.js";
import TableCellIcon from "./TableCellIcon.svelte";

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
      header: "",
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
      header: "中文名",
      enableHiding: false,
      enableSorting: false,
      meta: {
        id: "nameZh",
        widthClass: "w-[18%]",
        storeSort: "name",
      },
    }),
    helper.accessor("nameEn", {
      id: "nameEn",
      header: "English",
      sortFn: compareZhString,
      meta: {
        id: "nameEn",
        widthClass: "w-[18%]",
        localSortable: true,
      },
    }),
    helper.accessor("version", {
      id: "version",
      header: "版本",
      sortFn: compareZhString,
      meta: {
        id: "version",
        widthClass: "w-[12%]",
        localSortable: true,
      },
    }),
    helper.accessor("side", {
      id: "side",
      header: "端侧",
      enableSorting: false,
      meta: {
        id: "side",
        widthClass: "w-[144px]",
        storeSort: "side",
        filterKind: "side",
      },
    }),
    helper.accessor((row) => row.categories.join(" / "), {
      id: "categories",
      header: "分类",
      sortFn: compareCategories,
      meta: {
        id: "categories",
        widthClass: "w-[14%]",
        localSortable: true,
        filterKind: "categories",
      },
    }),
    helper.accessor("filename", {
      id: "filename",
      header: "文件名",
      sortFn: compareZhString,
      meta: {
        id: "filename",
        widthClass: "w-[18%]",
        localSortable: true,
      },
    }),
    helper.display({
      id: "links",
      header: "链接",
      enableSorting: false,
      meta: {
        id: "links",
        widthClass: "w-[150px]",
      },
    }),
  ]);
}
