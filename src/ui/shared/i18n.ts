import {
  type ActiveSortField,
  type CommandCategory,
  type FilterFacet,
  SIDE_TAG_LABELS,
  type SideTag,
  type SortDir,
  type ThemeMode,
  type UiLanguage,
} from "../../domain/schema.js";

export interface UiCopy {
  siteTitle: string;
  loadingCatalog: string;
  loadErrorPrefix: string;
  toggleSidebar: string;
  serverList: string;
  sideTitle: string;
  clear: string;
  all: string;
  categories: string;
  modCategories: string;
  settings: string;
  settingsTitle: string;
  settingsDescription: string;
  appearanceTitle: string;
  layoutTitle: string;
  languageTitle: string;
  themeLabels: Record<ThemeMode, string>;
  themeShort: Record<ThemeMode, string>;
  languageNames: Record<UiLanguage, string>;
  portLabel: string;
  copyPortTip: string;
  exportText: string;
  exportTextTip: string;
  exportMarkdown: string;
  exportMarkdownTip: string;
  searchPlaceholder: string;
  searchPlaceholderHybrid: string;
  sortName: string;
  sortSide: string;
  modsLabel: string;
  pluginsLabel: string;
  serverOnlyNote: string;
  showingCount: (shown: number, total: number) => string;
  hybridSummary: (total: number, mods: number, plugins: number) => string;
  singleSummary: (total: number) => string;
  lastSynced: string;
  missingZhBadge: string;
  emptyMods: string;
  emptyHybrid: string;
  resetFilters: string;
  close: string;
  sideTagLabels: Record<SideTag, string>;
  clickToFilter: string;
  clickToClearFilter: string;
  commandPalette: string;
  commandCategories: Record<CommandCategory, string>;
  sortFieldLabels: Record<ActiveSortField, string>;
  sortDirectionLabels: Record<SortDir, string>;
  filterFacetLabels: Record<FilterFacet, string>;
}

const ZH_COPY: UiCopy = {
  siteTitle: "奶粉服模组目录",
  loadingCatalog: "正在加载模组目录...",
  loadErrorPrefix: "加载失败：",
  toggleSidebar: "切换侧边栏",
  serverList: "服务器列表",
  sideTitle: "端侧",
  clear: "清除",
  all: "全部",
  categories: "分类",
  modCategories: "模组分类",
  settings: "网页设置",
  settingsTitle: "网页设置",
  settingsDescription: "调整全局主题外观、页面布局与界面显示语言。",
  appearanceTitle: "外观主题",
  layoutTitle: "页面布局",
  languageTitle: "界面语言",
  themeLabels: {
    auto: "跟随系统",
    light: "浅色模式",
    dark: "深色模式",
  },
  themeShort: {
    auto: "系统",
    light: "浅色",
    dark: "深色",
  },
  languageNames: {
    "zh-CN": "简体中文",
    en: "English",
  },
  portLabel: "端口:",
  copyPortTip: "复制端口",
  exportText: "导出文本",
  exportTextTip: "导出TXT文本",
  exportMarkdown: "导出Markdown",
  exportMarkdownTip: "导出Markdown文档",
  searchPlaceholder: "搜索模组中文名、英文名、描述或文件名...",
  searchPlaceholderHybrid: "搜索中文名、英文名、描述或文件名...",
  sortName: "名称",
  sortSide: "端侧",
  modsLabel: "模组",
  pluginsLabel: "插件",
  serverOnlyNote: "仅服务端",
  showingCount: (shown, total) => `显示${shown}/${total}`,
  hybridSummary: (total, mods, plugins) => `共 ${total} 项（${mods} 模组 + ${plugins} 插件）`,
  singleSummary: (total) => `共${total}个模组`,
  lastSynced: "最近同步",
  missingZhBadge: "缺中文名",
  emptyMods: "没有符合条件的模组。",
  emptyHybrid: "没有符合条件的条目。",
  resetFilters: "重置全部筛选",
  close: "关闭",
  sideTagLabels: SIDE_TAG_LABELS,
  clickToFilter: "点击筛选",
  clickToClearFilter: "点击取消筛选",
  commandPalette: "命令面板",
  commandCategories: {
    actions: "快捷操作",
    sorts: "排序",
    filters: "过滤器",
  },
  sortFieldLabels: {
    name: "名称",
    side: "端侧",
  },
  sortDirectionLabels: {
    asc: "升序",
    desc: "降序",
  },
  filterFacetLabels: {
    server: "服务器",
    side: "端侧",
    category: "分类",
    mod: "模组",
    plugin: "插件",
  },
};

const EN_COPY: UiCopy = {
  siteTitle: "NFF Mod Directory",
  loadingCatalog: "Loading mod directory...",
  loadErrorPrefix: "Failed to load: ",
  toggleSidebar: "Toggle sidebar",
  serverList: "Servers",
  sideTitle: "Side",
  clear: "Clear",
  all: "All",
  categories: "Categories",
  modCategories: "Mod Categories",
  settings: "Settings",
  settingsTitle: "Webpage Settings",
  settingsDescription: "Configure site-wide appearance, page layout, and interface language.",
  appearanceTitle: "Appearance",
  layoutTitle: "Layout",
  languageTitle: "Language",
  themeLabels: {
    auto: "System",
    light: "Light",
    dark: "Dark",
  },
  themeShort: {
    auto: "Auto",
    light: "Light",
    dark: "Dark",
  },
  languageNames: {
    "zh-CN": "简体中文",
    en: "English",
  },
  portLabel: "Port:",
  copyPortTip: "Copy port",
  exportText: "Export TXT",
  exportTextTip: "Export as plain text",
  exportMarkdown: "Export MD",
  exportMarkdownTip: "Export as Markdown",
  searchPlaceholder: "Search Chinese/English name, description, or filename...",
  searchPlaceholderHybrid: "Search Chinese/English name, description, or filename...",
  sortName: "Name",
  sortSide: "Side",
  modsLabel: "Mods",
  pluginsLabel: "Plugins",
  serverOnlyNote: "Server only",
  showingCount: (shown, total) => `${shown} / ${total}`,
  hybridSummary: (total, mods, plugins) => `${total} total (${mods} mods + ${plugins} plugins)`,
  singleSummary: (total) => `${total} mods`,
  lastSynced: "Synced",
  missingZhBadge: "No zh-CN",
  emptyMods: "No matching mods.",
  emptyHybrid: "No matching entries.",
  resetFilters: "Reset all filters",
  close: "Close",
  sideTagLabels: {
    server: "Server",
    client: "Client",
    unknown: "Unknown",
  },
  clickToFilter: "Click to filter",
  clickToClearFilter: "Click to clear filter",
  commandPalette: "Command Palette",
  commandCategories: {
    actions: "Actions",
    sorts: "Sorts",
    filters: "Filters",
  },
  sortFieldLabels: {
    name: "Name",
    side: "Side",
  },
  sortDirectionLabels: {
    asc: "ASC",
    desc: "DSC",
  },
  filterFacetLabels: {
    server: "Server",
    side: "Side",
    category: "Category",
    mod: "Mod",
    plugin: "Plugin",
  },
};

export function getCopy(language: UiLanguage): UiCopy {
  return language === "en" ? EN_COPY : ZH_COPY;
}
