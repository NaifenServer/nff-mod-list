import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  renderComponent,
  rowSortingFeature,
  type SortFn,
  tableFeatures,
} from "@tanstack/svelte-table";
import type { ModItem } from "../../../domain/catalogSchema.js";
import { getCollator } from "../../../domain/collator.js";
import type { Locale } from "../../../domain/locale.js";
import { getModDisplayNames } from "../../../domain/localize/catalog.js";
import type { ActiveSortField } from "../../../domain/ordering.js";
import { type MessageKey, translateCategory } from "../../../i18n/messages.js";
import ModIcon from "../../components/ModIcon.svelte";

export type TableColumnId =
  | "icon"
  | "name"
  | "secondaryName"
  | "version"
  | "side"
  | "categories"
  | "filename"
  | "links";

export const TABLE_COLUMN_LABEL_KEYS: Record<TableColumnId, MessageKey> = {
  icon: "table.colIcon",
  name: "table.colName",
  secondaryName: "table.colSecondaryName",
  version: "table.colVersion",
  side: "table.colSide",
  categories: "table.colCategories",
  filename: "table.colFilename",
  links: "table.colLinks",
};

export interface ModColumnMeta {
  id: TableColumnId;
  widthClass: string;
  storeSort?: ActiveSortField;
  localSortable?: boolean;
  filterKind?: "side" | "categories";
  align?: "center";
}

export const tableColumnFeatures = tableFeatures({
  columnVisibilityFeature,
  rowSortingFeature,
  sortedRowModel: createSortedRowModel(),
  columnMeta: {} as ModColumnMeta,
});

export type TableColumnFeatures = typeof tableColumnFeatures;

const helper = createColumnHelper<TableColumnFeatures, ModItem>();

export function createTableColumns(getLocale: () => Locale) {
  const compareLocaleString: SortFn<TableColumnFeatures, ModItem> = (rowA, rowB, columnId) => {
    const a = String(rowA.getValue(columnId) ?? "");
    const b = String(rowB.getValue(columnId) ?? "");
    return getCollator(getLocale()).compare(a, b);
  };

  const compareCategories: SortFn<TableColumnFeatures, ModItem> = (rowA, rowB) => {
    const locale = getLocale();
    const collator = getCollator(locale);
    const aRaw = rowA.original.categories[0] ?? "";
    const bRaw = rowB.original.categories[0] ?? "";
    const cmp = collator.compare(translateCategory(aRaw, locale), translateCategory(bRaw, locale));
    if (cmp !== 0) return cmp;
    return collator.compare(
      getModDisplayNames(rowA.original, locale).primary,
      getModDisplayNames(rowB.original, locale).primary,
    );
  };

  return helper.columns([
    helper.display({
      id: "icon",
      enableSorting: false,
      enableHiding: true,
      cell: (ctx) =>
        renderComponent(ModIcon, {
          iconUrl: ctx.row.original.iconUrl,
          name: getModDisplayNames(ctx.row.original, getLocale()).primary,
          size: "sm",
        }),
      meta: {
        id: "icon",
        widthClass: "w-[44px]",
        align: "center",
      },
    }),
    helper.accessor((row) => getModDisplayNames(row, getLocale()).primary, {
      id: "name",
      enableHiding: false,
      enableSorting: false,
      meta: {
        id: "name",
        widthClass: "w-[19%]",
        storeSort: "name",
      },
    }),
    helper.accessor((row) => getModDisplayNames(row, getLocale()).secondary || undefined, {
      id: "secondaryName",
      sortUndefined: "last",
      sortFn: compareLocaleString,
      meta: {
        id: "secondaryName",
        widthClass: "w-[17%]",
        localSortable: true,
      },
    }),
    helper.accessor("version", {
      id: "version",
      sortFn: compareLocaleString,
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
    helper.accessor((row) => (row.categories.length > 0 ? row.categories[0] : undefined), {
      id: "categories",
      sortUndefined: "last",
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
      sortFn: compareLocaleString,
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
