import type { UiLanguage } from "../../../domain/schema.js";

export type TableColumnId =
  | "icon"
  | "nameZh"
  | "nameEn"
  | "version"
  | "side"
  | "categories"
  | "filename"
  | "links";

export interface TableCopy {
  columnsButton: string;
  showColumnsTitle: string;
  showAllColumns: string;
  columnLabels: Record<TableColumnId, string>;
  iconHeaderShort: string;
  filterColumnPrefix: string;
  filterSideTitle: string;
  filterCategoryTitle: string;
  filterCategoryPlaceholder: string;
  filterMultiHint: string;
  noFilterMatches: string;
  sortPrefix: string;
  untranslatedTag: string;
  noDescription: string;
  uncategorized: string;
  sideDetailLabel: string;
  categoriesLabel: string;
  modIdLabel: string;
  loaderLabel: string;
  fullFilenameLabel: string;
  externalPagesLabel: string;
  searchSuffix: string;
  collapseGroup: string;
  expandGroup: string;
  shownPrefix: string;
  modsUnit: string;
  hybridUnit: (mods: number, plugins: number) => string;
  sheetTabsAriaLabel: string;
  sideChipPrefix: string;
  categoryChipPrefix: string;
}

const ZH_TABLE_COPY: TableCopy = {
  columnsButton: "列显示",
  showColumnsTitle: "显示列",
  showAllColumns: "全部显示",
  columnLabels: {
    icon: "图标",
    nameZh: "中文名",
    nameEn: "English",
    version: "版本",
    side: "端侧",
    categories: "分类",
    filename: "文件名",
    links: "链接",
  },
  iconHeaderShort: "图",
  filterColumnPrefix: "筛选",
  filterSideTitle: "筛选端侧",
  filterCategoryTitle: "筛选分类",
  filterCategoryPlaceholder: "筛选分类...",
  filterMultiHint: "多选",
  noFilterMatches: "无匹配项",
  sortPrefix: "排序:",
  untranslatedTag: "未译",
  noDescription: "暂无模组简介。",
  uncategorized: "未分类",
  sideDetailLabel: "端侧详情：",
  categoriesLabel: "分类：",
  modIdLabel: "Mod ID：",
  loaderLabel: "加载器：",
  fullFilenameLabel: "完整文件名：",
  externalPagesLabel: "外部页面",
  searchSuffix: " 搜索",
  collapseGroup: "点击收起",
  expandGroup: "点击展开",
  shownPrefix: "显示",
  modsUnit: "个模组",
  hybridUnit: (mods, plugins) => `(${mods} 模组 / ${plugins} 插件)`,
  sheetTabsAriaLabel: "服务器工作表切换",
  sideChipPrefix: "端侧:",
  categoryChipPrefix: "分类:",
};

const EN_TABLE_COPY: TableCopy = {
  columnsButton: "Columns",
  showColumnsTitle: "Visible Columns",
  showAllColumns: "Show All",
  columnLabels: {
    icon: "Icon",
    nameZh: "Chinese Name",
    nameEn: "English Name",
    version: "Version",
    side: "Side",
    categories: "Categories",
    filename: "Filename",
    links: "Links",
  },
  iconHeaderShort: "Icon",
  filterColumnPrefix: "Filter ",
  filterSideTitle: "Filter Side",
  filterCategoryTitle: "Filter Category",
  filterCategoryPlaceholder: "Filter categories...",
  filterMultiHint: "Multi",
  noFilterMatches: "No matches",
  sortPrefix: "Sort:",
  untranslatedTag: "No zh",
  noDescription: "No description available.",
  uncategorized: "Uncategorized",
  sideDetailLabel: "Side detail:",
  categoriesLabel: "Categories:",
  modIdLabel: "Mod ID:",
  loaderLabel: "Loader:",
  fullFilenameLabel: "Filename:",
  externalPagesLabel: "External Links",
  searchSuffix: " Search",
  collapseGroup: "Click to collapse",
  expandGroup: "Click to expand",
  shownPrefix: "Showing",
  modsUnit: "mods",
  hybridUnit: (mods, plugins) => `(${mods} mods / ${plugins} plugins)`,
  sheetTabsAriaLabel: "Server sheets",
  sideChipPrefix: "Side:",
  categoryChipPrefix: "Cat:",
};

export function getTableCopy(language: UiLanguage): TableCopy {
  return language === "en" ? EN_TABLE_COPY : ZH_TABLE_COPY;
}
