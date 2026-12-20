import {
  columnVisibilityFeature,
  createColumnHelper,
  createSortedRowModel,
  renderComponent,
  rowSortingFeature,
  type SortFn,
  tableFeatures,
} from "@tanstack/svelte-table";
import { getModDisplayNames } from "../../../domain/catalog.js";
import type { Locale, ModItem } from "../../../domain/schema.js";
import { type MessageKey, translateCategory } from "../../../i18n/index.js";
import TableCellIcon from "./TableCellIcon.svelte";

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

const collators = new Map<Locale, Intl.Collator>();

function getCollator(locale: Locale): Intl.Collator {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(locale === "zh-CN" ? "zh-Hans-CN" : "en", {
      sensitivity: "base",
      numeric: true,
    });
    collators.set(locale, collator);
  }
  return collator;
}

const helper = createColumnHelper<LedgerFeatures, ModItem>();

export function createLedgerColumns(getLocale: () => Locale) {
  const compareLocaleString: SortFn<LedgerFeatures, ModItem> = (rowA, rowB, columnId) => {
    const a = String(rowA.getValue(columnId) ?? "");
    const b = String(rowB.getValue(columnId) ?? "");
    return getCollator(getLocale()).compare(a, b);
  };

  const compareSecondaryName: SortFn<LedgerFeatures, ModItem> = (rowA, rowB, columnId) => {
    const a = String(rowA.getValue(columnId) ?? "");
    const b = String(rowB.getValue(columnId) ?? "");
    if (!a && !b) return 0;
    if (!a) return 1;
    if (!b) return -1;
    return getCollator(getLocale()).compare(a, b);
  };

  const compareCategories: SortFn<LedgerFeatures, ModItem> = (rowA, rowB) => {
    const locale = getLocale();
    const collator = getCollator(locale);
    const aRaw = rowA.original.categories[0];
    const bRaw = rowB.original.categories[0];
    if (!aRaw && !bRaw) {
      return collator.compare(
        getModDisplayNames(rowA.original, locale).primary,
        getModDisplayNames(rowB.original, locale).primary,
      );
    }
    if (!aRaw) return 1;
    if (!bRaw) return -1;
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
        renderComponent(TableCellIcon, {
          iconUrl: ctx.row.original.iconUrl,
          name: getModDisplayNames(ctx.row.original, getLocale()).primary,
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
    helper.accessor((row) => getModDisplayNames(row, getLocale()).secondary ?? "", {
      id: "secondaryName",
      sortFn: compareSecondaryName,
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
