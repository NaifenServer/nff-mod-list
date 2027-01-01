import {
  type ModLocaleCatalog,
  type ServerLocaleCatalog,
  type UiLocaleCatalog,
  UiLocaleCatalogSchema,
} from "../../src/i18n/schema.js";

type LocalePrefix = "en" | "zh-CN";

const UI_PLACEHOLDERS: Record<string, readonly string[]> = {
  "app.loadFailed": ["error"],
  "table.filterColumn": ["column"],
  "table.clearSelected": ["count"],
  "table.expandCategories": ["count"],
  "table.shownMods_one": ["shown", "total"],
  "table.shownMods_other": ["shown", "total"],
  "table.shownHybrid": ["shown", "total", "modsText", "pluginsText"],
  "table.hybridModsCount_one": ["count"],
  "table.hybridModsCount_other": ["count"],
  "table.hybridPluginsCount_one": ["count"],
  "table.hybridPluginsCount_other": ["count"],
  "header.singleSummary_one": ["count"],
  "header.singleSummary_other": ["count"],
  "header.hybridSummary": ["total", "modsText", "pluginsText"],
  "header.modsCount_one": ["count"],
  "header.modsCount_other": ["count"],
  "header.pluginsCount_one": ["count"],
  "header.pluginsCount_other": ["count"],
  "header.lastSynced": ["time"],
  "header.copyPortAria": ["port"],
  "toolbar.modsJump": ["count"],
  "toolbar.pluginsJump": ["count"],
  "toolbar.showingCount": ["shown", "total"],
  "list.modsSection": ["loader"],
  "list.pluginsSection": ["loader"],
  "palette.inputPlaceholder": ["key"],
  "palette.sortCurrent": ["dir"],
  "palette.sortBy": ["field", "dir"],
  "palette.searchSuffix": ["platform"],
  "palette.matchesHeading": ["server", "count"],
  "palette.crossServerMatchesHeading": ["count"],
  "palette.modsHeading": ["server"],
  "palette.filterByModFallback": ["text"],
  "palette.variantNotAnd": ["exclude", "a", "and", "include", "b"],
  "palette.variantNotOrGroup": ["exclude", "a", "and", "b"],
  "palette.variantNotOr": ["exclude", "a", "or", "include", "b"],
  "palette.variantNotAndGroup": ["exclude", "a", "and", "b"],
  "palette.variantAnd": ["include", "a", "and", "b"],
  "palette.variantOr": ["include", "a", "or", "b"],
  "palette.errDroppedNegation": ["op"],
  "palette.errDroppedBinaryOp": ["op"],
  "palette.errUnknownFacet": ["key"],
  "palette.errUnknownSortField": ["key"],
  "palette.errInvalidSortDirection": ["value"],
  "palette.errIncompleteExpr": ["op"],
  "palette.errBareWord": ["word"],
  "palette.errEmptyValue": ["key"],
  "filterView.exportHeader_one": ["count"],
  "filterView.exportHeader_other": ["count"],
  "filterView.serversCount_one": ["count"],
  "filterView.serversCount_other": ["count"],
  "filterView.statusSummary": ["shown", "total", "serversText"],
  "platform.openTooltip": ["platform"],
  "platform.searchTooltip": ["platform"],
  "export.textHeaderMods_one": ["serverName", "loader", "mcVersion", "count"],
  "export.textHeaderMods_other": ["serverName", "loader", "mcVersion", "count"],
  "export.textHeaderHybrid_one": ["serverName", "loader", "mcVersion", "count"],
  "export.textHeaderHybrid_other": ["serverName", "loader", "mcVersion", "count"],
  "toast.portCopied": ["port"],
  "toast.exported_one": ["count", "filename"],
  "toast.exported_other": ["count", "filename"],
  "toast.exportedMods_one": ["count", "filename"],
  "toast.exportedMods_other": ["count", "filename"],
  "sideDetail.pluginLoaderServerOnly": ["loader"],
  "minecraft.switchServerCount": ["count"],
  "minecraft.chipSide": ["value"],
  "minecraft.chipCategory": ["value"],
  "minecraft.chipSort": ["field", "dir"],
  "minecraft.removeFilter": ["label"],
  "minecraft.openFilterView": ["count"],
  "minecraft.tabServers": ["installed", "total"],
  "minecraft.switchedServer": ["server"],
  "minecraft.exportTitle": ["format", "count"],
};

const UI_LITERAL_VALUES: Record<LocalePrefix, Record<string, string>> = {
  en: {
    "palette.actions": "Actions",
    "palette.sorts": "Sorts",
    "palette.filters": "Filters",
    "palette.sectionFilters": "Filters",
    "palette.sectionSorts": "Sorts",
    "palette.facetServer": "Server",
    "palette.facetCategory": "Category",
    "palette.sortAsc": "ASC",
    "palette.sortDesc": "DESC",
    "sidebar.side": "Side",
    "toolbar.sortName": "Name",
    "toolbar.sortSide": "Side",
    "export.kindMod": "Mod",
    "export.kindPlugin": "Plugin",
    "side.server": "Server",
    "side.client": "Client",
    "side.unknown": "Unknown",
  },
  "zh-CN": {
    "palette.actions": "快捷操作",
    "palette.sorts": "排序器",
    "palette.filters": "筛选器",
    "palette.sectionFilters": "筛选",
    "palette.sectionSorts": "排序",
    "palette.facetServer": "服务器",
    "palette.facetCategory": "类别",
    "palette.sortAsc": "升序",
    "palette.sortDesc": "降序",
    "sidebar.side": "端侧",
    "toolbar.sortName": "名称",
    "toolbar.sortSide": "端侧",
    "export.kindMod": "模组",
    "export.kindPlugin": "插件",
    "side.server": "服务端",
    "side.client": "客户端",
    "side.unknown": "未知端侧",
  },
};

function buildUiCatalog(prefix: LocalePrefix): UiLocaleCatalog {
  const catalog: Record<string, Record<string, string>> = {};
  for (const [section, sectionSchema] of Object.entries(UiLocaleCatalogSchema.shape)) {
    const group: Record<string, string> = {};
    for (const key of Object.keys(sectionSchema.shape)) {
      const qualified = `${section}.${key}`;
      const base = `${prefix}:${qualified}`;
      const placeholders = UI_PLACEHOLDERS[qualified];
      group[key] =
        UI_LITERAL_VALUES[prefix][qualified] ??
        (placeholders ? `${base} ${placeholders.map((name) => `{${name}}`).join(" ")}` : base);
    }
    catalog[section] = group;
  }
  return UiLocaleCatalogSchema.parse(catalog);
}

export const FIXTURE_EN_UI: UiLocaleCatalog = buildUiCatalog("en");
export const FIXTURE_ZH_CN_UI: UiLocaleCatalog = buildUiCatalog("zh-CN");

export const FIXTURE_EN_SERVERS: ServerLocaleCatalog = {
  servers: {
    RLC: "en:servers.RLC",
    "ISG1.3": "en:servers.ISG1.3",
  },
};

export const FIXTURE_ZH_CN_SERVERS: ServerLocaleCatalog = {
  servers: {
    RLC: "zh-CN:servers.RLC",
    "ISG1.3": "zh-CN:servers.ISG1.3",
  },
};

const ZH_CN_MOD_IDS = [
  "jei",
  "torchmaster",
  "createcobblestone",
  "extremesoundmuffler",
  "webdisplays",
] as const;

const modEntries = (prefix: LocalePrefix, section: string): Record<string, string> =>
  Object.fromEntries(ZH_CN_MOD_IDS.map((id) => [id, `${prefix}:${section}.${id}`]));

export const FIXTURE_EN_MODS: ModLocaleCatalog = {
  modNames: {},
  modDescriptions: {},
};

export const FIXTURE_ZH_CN_MODS: ModLocaleCatalog = {
  modNames: modEntries("zh-CN", "modNames"),
  modDescriptions: modEntries("zh-CN", "modDescriptions"),
};
