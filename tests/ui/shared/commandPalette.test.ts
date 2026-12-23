import { describe, expect, it, vi } from "vitest";
import { buildSearchFallbacks } from "../../../src/domain/catalog.js";
import { matchesModQuery, parseSearchQuery } from "../../../src/domain/query.js";
import type { Locale, ModItem, ServerCatalog } from "../../../src/domain/schema.js";
import {
  applyTabCompletion,
  buildNextFilterQuery,
  buildPaletteModel,
  getPaletteKeyHints,
  type PaletteContextInput,
  type PaletteOpHost,
  runPaletteOp,
  serializeKeyHints,
} from "../../../src/ui/shared/commandPalette.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_EN_UI,
  FIXTURE_ZH_CN_MODS,
  FIXTURE_ZH_CN_UI,
} from "../../fixtures/i18nCatalogs.js";

const EN_UI = FIXTURE_EN_UI;
const ZH_UI = FIXTURE_ZH_CN_UI;

function fillTemplate(template: string, params: Record<string, string | number>): string {
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

function caretBeforeClose(nextInput: string): number {
  return nextInput.length - 1;
}

function makeMod(overrides: Partial<ModItem> & { id: string; nameEn: string }): ModItem {
  const { id, nameEn, ...rest } = overrides;
  return {
    id,
    modId: id,
    filename: `${id}.jar`,
    source: "server",
    kind: "mod",
    nameZh: null,
    nameEn,
    version: "1.0.0",
    side: "both_required",
    sideDetail: "Modrinth",
    iconUrl: null,
    description: null,
    categories: [],
    links: { modrinth: null, curseforge: null, mcmod: null },
    searchFallbacks: buildSearchFallbacks(nameEn, rest.nameZh ?? null, rest.kind ?? "mod"),
    ...rest,
  };
}

const sampleMods: ModItem[] = [
  makeMod({
    id: "lithium",
    nameZh: "锂",
    nameEn: "Lithium",
    side: "server_only",
    categories: ["性能优化"],
  }),
  makeMod({
    id: "twilight",
    nameZh: "暮色森林",
    nameEn: "The Twilight Forest",
    side: "both_required",
    categories: ["冒险"],
  }),
  makeMod({
    id: "essentialsx",
    nameZh: "基础插件",
    nameEn: "EssentialsX",
    kind: "plugin",
    side: "server_only",
    categories: ["管理"],
  }),
];

const sampleServers: ServerCatalog[] = [
  {
    id: "isg",
    name: "ISG 1.3",
    loader: "Forge + Paper",
    mcVersion: "1.16.5",
    port: 25565,
    lastSyncedAt: "2026-12-10T00:00:00Z",
    mods: sampleMods,
  },
  {
    id: "ncraft",
    name: "NCraft",
    loader: "Forge",
    mcVersion: "1.20.1",
    port: null,
    lastSyncedAt: "2026-12-10T00:00:00Z",
    mods: [sampleMods[0]],
  },
];

function makeContext(inputValue: string, locale: Locale = "en"): PaletteContextInput {
  const ui = locale === "zh-CN" ? ZH_UI : EN_UI;
  return {
    inputValue,
    locale,
    servers: sampleServers,
    activeServer: sampleServers[0],
    sideFilters: [],
    sideCounts: { server: 3, client: 1, unknown: 0 },
    categoryFilters: [],
    availableCategories: [
      { id: "optimization", label: ui.category.optimization, count: 1 },
      { id: "adventure", label: ui.category.adventure, count: 1 },
      { id: "management", label: ui.category.management, count: 1 },
    ],
    sortBy: "name",
    sortDir: "asc",
    theme: "auto",
    filteredCount: sampleMods.length,
  };
}

describe("buildPaletteModel root and colon hinting", () => {
  it("flattens Actions, Sorts, and Filters into sections when empty or ':' / '：'", () => {
    for (const q of ["", ":", "："]) {
      const enModel = buildPaletteModel(makeContext(q, "en"));
      expect(enModel.mode).toBe("root");
      expect(enModel.groups.map((g) => g.heading)).toEqual([
        EN_UI.palette.actions,
        EN_UI.palette.sorts,
        EN_UI.palette.filters,
      ]);
      expect(enModel.groups[0]?.items.map((i) => i.id)).toEqual([
        "action:reset-filters",
        "action:copy-port",
        "action:export-txt",
        "action:export-markdown",
        "action:open-settings",
        "action:cycle-theme",
      ]);
      const enSorts = enModel.groups[1]?.items ?? [];
      expect(enSorts.map((i) => i.id)).toEqual(["sort:name", "sort:side"]);
      expect(enSorts.map((i) => i.primaryText)).toEqual([
        EN_UI.toolbar.sortName,
        EN_UI.toolbar.sortSide,
      ]);
      const enNameFill = `Sorts:(${EN_UI.toolbar.sortName}:)`;
      const enSideFill = `Sorts:(${EN_UI.toolbar.sortSide}:)`;
      expect(enSorts.map((i) => i.fillRule)).toEqual(["query", "query"]);
      expect(enSorts.map((i) => i.fillValue)).toEqual([enNameFill, enSideFill]);
      expect(enSorts.map((i) => i.execute)).toEqual([
        { type: "fill", nextInput: enNameFill, caret: caretBeforeClose(enNameFill) },
        { type: "fill", nextInput: enSideFill, caret: caretBeforeClose(enSideFill) },
      ]);
      if (enSorts[0]) expect(applyTabCompletion("", enSorts[0])).toBe(enNameFill);
      expect(enModel.groups[2]?.items.map((i) => i.primaryText)).toEqual([
        EN_UI.palette.facetServer,
        EN_UI.sidebar.side,
        EN_UI.palette.facetCategory,
        EN_UI.export.kindMod,
        EN_UI.export.kindPlugin,
      ]);

      const zhModel = buildPaletteModel(makeContext(q, "zh-CN"));
      expect(zhModel.groups.map((g) => g.heading)).toEqual([
        ZH_UI.palette.actions,
        ZH_UI.palette.sorts,
        ZH_UI.palette.filters,
      ]);
      const zhSorts = zhModel.groups[1]?.items ?? [];
      expect(zhSorts.map((i) => i.primaryText)).toEqual([
        ZH_UI.toolbar.sortName,
        ZH_UI.toolbar.sortSide,
      ]);
      const zhNameFill = `Sorts:(${ZH_UI.toolbar.sortName}:)`;
      const zhSideFill = `Sorts:(${ZH_UI.toolbar.sortSide}:)`;
      expect(zhSorts.map((i) => i.fillRule)).toEqual(["query", "query"]);
      expect(zhSorts.map((i) => i.fillValue)).toEqual([zhNameFill, zhSideFill]);
      expect(zhSorts.map((i) => i.execute)).toEqual([
        { type: "fill", nextInput: zhNameFill, caret: caretBeforeClose(zhNameFill) },
        { type: "fill", nextInput: zhSideFill, caret: caretBeforeClose(zhSideFill) },
      ]);
      if (zhSorts[0]) expect(applyTabCompletion("", zhSorts[0])).toBe(zhNameFill);
      expect(zhModel.groups[2]?.items.map((i) => i.primaryText)).toEqual([
        ZH_UI.palette.facetServer,
        ZH_UI.sidebar.side,
        ZH_UI.palette.facetCategory,
        ZH_UI.export.kindMod,
        ZH_UI.export.kindPlugin,
      ]);
    }
  });

  it("reveals a whole section when the root term matches its aliases", () => {
    const enSorts = buildPaletteModel(makeContext(":sor", "en"));
    expect(enSorts.mode).toBe("root");
    expect(enSorts.groups.map((g) => g.id)).toEqual(["sorts"]);
    expect(enSorts.items.map((i) => i.id)).toEqual(["sort:name", "sort:side"]);
    expect(enSorts.items.every((i) => i.fillRule === "query")).toBe(true);
    expect(enSorts.items.map((i) => applyTabCompletion(":sor", i))).toEqual([
      `Sorts:(${EN_UI.toolbar.sortName}:)`,
      `Sorts:(${EN_UI.toolbar.sortSide}:)`,
    ]);
    const sortHints = getPaletteKeyHints({
      locale: "en",
      itemCount: enSorts.items.length,
      selectedItem: enSorts.items[0] ?? null,
      caretAtEnd: true,
    });
    expect(sortHints.map((h) => h.id)).toEqual(["navigate", "autocomplete", "execute", "close"]);
    expect(sortHints.find((h) => h.id === "execute")?.label).toBe(EN_UI.palette.hintSort);

    const zhSorts = buildPaletteModel(makeContext("：sor", "zh-CN"));
    expect(zhSorts.groups.map((g) => g.heading)).toEqual([ZH_UI.palette.sorts]);
    expect(zhSorts.items.map((i) => i.primaryText)).toEqual([
      ZH_UI.toolbar.sortName,
      ZH_UI.toolbar.sortSide,
    ]);

    const zhFilters = buildPaletteModel(makeContext("：过滤器", "zh-CN"));
    expect(zhFilters.groups.map((g) => g.id)).toEqual(["filters"]);
    expect(zhFilters.items.map((i) => i.primaryText)).toEqual([
      ZH_UI.palette.facetServer,
      ZH_UI.sidebar.side,
      ZH_UI.palette.facetCategory,
      ZH_UI.export.kindMod,
      ZH_UI.export.kindPlugin,
    ]);

    // Item-level filtering still applies when no section alias is hit.
    const enServer = buildPaletteModel(makeContext(":serv", "en"));
    expect(enServer.groups.map((g) => g.id)).toEqual(["filters"]);
    expect(enServer.items.map((i) => i.id)).toEqual(["facet:server"]);
  });

  it("hints facet keys for a `:term` token even after a completed clause", () => {
    const zhModel = buildPaletteModel(makeContext("服务器:NCraft :ser", "zh-CN"));
    expect(zhModel.mode).toBe("root");
    const zhServer = zhModel.items.find((item) => item.id === "facet:server");
    expect(zhServer?.primaryText).toBe(ZH_UI.palette.facetServer);
    if (zhServer) {
      expect(applyTabCompletion("服务器:NCraft :ser", zhServer)).toBe(
        `Filters:(服务器:NCraft AND ${ZH_UI.palette.facetServer}:)`,
      );
    }

    const enModel = buildPaletteModel(makeContext("Server:NCraft :ser", "en"));
    const enServer = enModel.items.find((item) => item.id === "facet:server");
    expect(enServer?.primaryText).toBe(EN_UI.palette.facetServer);
    if (enServer) {
      expect(applyTabCompletion("Server:NCraft :ser", enServer)).toBe(
        `Filters:(Server:NCraft AND ${EN_UI.palette.facetServer}:)`,
      );
    }

    const boolModel = buildPaletteModel(makeContext("端侧:服务端 AND :ser", "zh-CN"));
    const boolServer = boolModel.items.find((item) => item.id === "facet:server");
    if (boolServer) {
      expect(applyTabCompletion("端侧:服务端 AND :ser", boolServer)).toBe(
        `Filters:(端侧:服务端 AND ${ZH_UI.palette.facetServer}:)`,
      );
    }
    expect(boolServer).toBeDefined();
  });
});

describe("section query builder", () => {
  const at = (inputValue: string, caret = inputValue.length, locale: Locale = "en") => ({
    ...makeContext(inputValue, locale),
    caret,
  });

  it("builds Filters and Sorts sections and keeps the caret inside", () => {
    const emptyFilters = buildPaletteModel(at("Filters:("));
    const sideFacet = emptyFilters.items.find((item) => item.id === "facet:side");
    const sideFacetFill = `Filters:(${EN_UI.sidebar.side}:)`;
    expect(sideFacet?.fillValue).toBe(sideFacetFill);
    expect(sideFacet?.fillCaret).toBe(caretBeforeClose(sideFacetFill));
    if (sideFacet) {
      expect(applyTabCompletion("Filters:(", sideFacet)).toBe(sideFacetFill);
    }

    const sideValues = buildPaletteModel(at("Filters:(Side:)", "Filters:(Side:)".length - 1));
    const serverValue = sideValues.items.find((item) => item.id === "value:side:server");
    const serverValueFill = `Filters:(${EN_UI.sidebar.side}:${EN_UI.side.server})`;
    expect(serverValue?.fillValue).toBe(serverValueFill);
    expect(serverValue?.fillCaret).toBe(caretBeforeClose(serverValueFill));
    if (serverValue) {
      expect(applyTabCompletion("Filters:(Side:)", serverValue)).toBe(serverValueFill);
    }

    const addSort = buildPaletteModel(at("Filters:(Side:Server) AND :name"));
    const nameSort = addSort.items.find((item) => item.id === "sort:name");
    expect(nameSort?.fillValue).toBe(
      `Filters:(Side:Server) AND Sorts:(${EN_UI.toolbar.sortName}:)`,
    );

    const sortDirections = buildPaletteModel(
      at(
        "Filters:(Side:Server) AND Sorts:(Name:)",
        "Filters:(Side:Server) AND Sorts:(Name:)".length - 1,
      ),
    );
    const asc = sortDirections.items.find((item) => item.id === "sort-dir:name:asc");
    expect(asc?.fillValue).toBe(
      `Filters:(Side:Server) AND Sorts:(${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`,
    );
  });

  it("omits empty Filters when a sort is added", () => {
    const sortField = buildPaletteModel(at("Filters:() AND :name"));
    const nameSort = sortField.items.find((item) => item.id === "sort:name");
    expect(nameSort?.fillValue).toBe(`Sorts:(${EN_UI.toolbar.sortName}:)`);

    const direction = buildPaletteModel(at("Sorts:(Name:)", "Sorts:(Name:)".length - 1));
    const asc = direction.items.find((item) => item.id === "sort-dir:name:asc");
    expect(asc?.fillValue).toBe(`Sorts:(${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`);
  });

  it("keeps root Side: values distinct from Sorts directions", () => {
    const root = buildPaletteModel(at("Side:"));
    expect(root.groups.map((group) => group.id)).toEqual(["filter-values"]);

    const filters = buildPaletteModel(at("Filters:(Side:)", "Filters:(Side:)".length - 1));
    expect(filters.groups.map((group) => group.id)).toEqual(["filter-values"]);

    const sorts = buildPaletteModel(at("Sorts:(Side:)", "Sorts:(Side:)".length - 1));
    expect(sorts.groups.map((group) => group.id)).toEqual(["sort-directions"]);
  });

  it("previews completed sections with an apply row", () => {
    for (const query of ["Filters:(Side:Server)", "Sorts:(Name:ASC)"]) {
      const model = buildPaletteModel(at(query));
      expect(model.mode).toBe("query");
      expect(model.groups.map((group) => group.id)).toEqual(["query-apply", "mods"]);
      expect(model.items[0]).toMatchObject({
        id: "apply-query",
        kind: "action",
        fillRule: "none",
        execute: { type: "apply-query", query },
      });
      expect(model.items.slice(1).every((item) => item.kind === "mod")).toBe(true);
    }

    const serverQuery = buildPaletteModel(at("Filters:(Server:NCraft)"));
    expect(serverQuery.items[0]?.execute).toEqual({
      type: "apply-query",
      query: "Filters:(Server:NCraft)",
    });
  });
});

describe("section drill-down and layer-2 filter choices", () => {
  it("shows section contents for Actions, Sorts, and Filters in both languages", () => {
    for (const q of ["Actions", "Actions:", "快捷操作", "快捷操作："]) {
      const model = buildPaletteModel(makeContext(q, "en"));
      expect(model.mode).toBe("actions");
      expect(model.items.every((i) => i.kind === "action")).toBe(true);
    }

    for (const q of ["Sorts", "Sorts:", "排序", "排序："]) {
      const enSorts = buildPaletteModel(makeContext(q, "en"));
      expect(enSorts.mode).toBe("sorts");
      expect(enSorts.items.map((i) => i.primaryText)).toEqual([
        EN_UI.toolbar.sortName,
        EN_UI.toolbar.sortSide,
      ]);

      const zhSorts = buildPaletteModel(makeContext(q, "zh-CN"));
      expect(zhSorts.items.map((i) => i.primaryText)).toEqual([
        ZH_UI.toolbar.sortName,
        ZH_UI.toolbar.sortSide,
      ]);
    }

    for (const q of ["Filters", "Filters:", "过滤器", "过滤器："]) {
      const enFilters = buildPaletteModel(makeContext(q, "en"));
      expect(enFilters.mode).toBe("filters");
      expect(enFilters.items.map((i) => i.primaryText)).toEqual([
        EN_UI.palette.facetServer,
        EN_UI.sidebar.side,
        EN_UI.palette.facetCategory,
        EN_UI.export.kindMod,
        EN_UI.export.kindPlugin,
      ]);

      const zhFilters = buildPaletteModel(makeContext(q, "zh-CN"));
      expect(zhFilters.items.map((i) => i.primaryText)).toEqual([
        ZH_UI.palette.facetServer,
        ZH_UI.sidebar.side,
        ZH_UI.palette.facetCategory,
        ZH_UI.export.kindMod,
        ZH_UI.export.kindPlugin,
      ]);
    }
  });

  it("shows layer-2 choices under filter facets and fills only primaryText on Tab/→", () => {
    const isgServer = sampleServers[0];
    if (!isgServer) throw new Error("missing sample server");
    const twilight = sampleMods[1];
    if (!twilight) throw new Error("missing sample mod");

    const serverModel = buildPaletteModel(makeContext("Server:", "en"));
    expect(serverModel.mode).toBe("filter-values");
    expect(serverModel.activeFacet).toBe("server");
    const isgItem = serverModel.items.find((i) => i.id === "value:server:isg");
    expect(isgItem?.primaryText).toBe(isgServer.name);
    expect(isgItem?.secondaryText).toBe(`${isgServer.loader} / MC ${isgServer.mcVersion}`);
    expect(isgItem?.execute).toMatchObject({ type: "fill" });
    const ncraftItem = serverModel.items.find((i) => i.id === "value:server:ncraft");
    expect(ncraftItem?.execute).toMatchObject({ type: "fill" });
    if (isgItem) {
      expect(applyTabCompletion("Server:", isgItem)).toBe(
        `Filters:(${EN_UI.palette.facetServer}:"${isgServer.name}")`,
      );
    }

    const sideModel = buildPaletteModel(makeContext("端侧:", "zh-CN"));
    expect(sideModel.mode).toBe("filter-values");
    expect(sideModel.activeFacet).toBe("side");
    expect(sideModel.groups.map((g) => g.id)).toEqual(["filter-values"]);
    expect(sideModel.groups.map((g) => g.heading)).toEqual([ZH_UI.sidebar.side]);
    expect(sideModel.items.map((i) => i.primaryText)).toEqual([
      ZH_UI.side.server,
      ZH_UI.side.client,
      ZH_UI.side.unknown,
    ]);
    const sideClient = sideModel.items.find((i) => i.id === "value:side:client");
    expect(sideClient?.execute).toMatchObject({ type: "fill" });
    if (sideClient) {
      expect(applyTabCompletion("端侧:", sideClient)).toBe(
        `Filters:(${ZH_UI.sidebar.side}:${ZH_UI.side.client})`,
      );
    }

    const modFacetModel = buildPaletteModel(makeContext("Mod:", "en"));
    expect(modFacetModel.mode).toBe("filter-values");
    const twilightItem = modFacetModel.items.find((i) => i.id === "mod:twilight");
    expect(twilightItem?.primaryText).toBe(twilight.nameEn);
    expect(twilightItem?.secondaryText).toContain(twilight.nameZh ?? "");
    if (twilightItem) {
      expect(applyTabCompletion("Mod:", twilightItem)).toBe(
        `Filters:(${EN_UI.export.kindMod}:"${twilight.nameEn}")`,
      );
    }

    const modSearchModel = buildPaletteModel(makeContext(twilight.id, "en"));
    const searchMod = modSearchModel.items.find((i) => i.id === "mod:twilight");
    expect(searchMod).toBeDefined();
    if (searchMod) {
      expect(applyTabCompletion(twilight.id, searchMod)).toBe(twilight.nameEn);
    }
  });

  it("uses localized server names for filter values and query headings", () => {
    const baseServer = sampleServers[0];
    if (!baseServer) throw new Error("missing sample server");
    const enServerName = FIXTURE_EN_SERVERS.servers["ISG1.3"];
    const localizedServer: ServerCatalog = {
      ...baseServer,
      id: "ISG1.3",
      name: "stale-server-name",
    };
    const valueModel = buildPaletteModel({
      ...makeContext("Server:", "en"),
      servers: [localizedServer],
      activeServer: localizedServer,
    });
    expect(valueModel.mode).toBe("filter-values");
    const item = valueModel.items.find((i) => i.id === "value:server:ISG1.3");
    const expectedFill = `Filters:(${EN_UI.palette.facetServer}:${enServerName})`;
    expect(item?.primaryText).toBe(enServerName);
    expect(item?.fillValue).toBe(expectedFill);
    if (item) {
      expect(applyTabCompletion("Server:", item)).toBe(expectedFill);
    }

    const queryModel = buildPaletteModel({
      ...makeContext(`Server:"${enServerName}"`, "en"),
      servers: [localizedServer],
      activeServer: localizedServer,
    });
    expect(queryModel.mode).toBe("query");
    expect(queryModel.groups.find((g) => g.id === "mods")?.heading).toContain(enServerName);
  });

  it("matches localized mod descriptions and renders locale file names", () => {
    const jei = makeMod({
      id: "jei",
      modId: "jei",
      nameEn: "Just Enough Items",
      description: null,
    });
    const baseServer = sampleServers[0];
    if (!baseServer) throw new Error("missing sample server");
    const zhDescription = FIXTURE_ZH_CN_MODS.modDescriptions.jei ?? "";
    const ctx = {
      ...makeContext(zhDescription.replace(/^[^:]*:/, ""), "zh-CN"),
      activeServer: { ...baseServer, mods: [jei] },
    };
    const model = buildPaletteModel(ctx);
    expect(model.mode).toBe("search");
    const item = model.items.find((i) => i.id === "mod:jei");
    expect(item?.primaryText).toBe(FIXTURE_ZH_CN_MODS.modNames.jei);
    expect(item?.secondaryText).toContain(jei.nameEn);
  });

  it("matches mod and server facets by resolved locale names, not stale raw fallbacks", () => {
    const staleZhName = "旧JEI名";
    const enRlcName = FIXTURE_EN_SERVERS.servers.RLC ?? "";
    const zhJeiName = FIXTURE_ZH_CN_MODS.modNames.jei ?? "";
    const jei = makeMod({
      id: "jei",
      modId: "jei",
      nameZh: staleZhName,
      nameEn: "Just Enough Items",
    });
    const baseServer = sampleServers[0];
    if (!baseServer) throw new Error("missing sample server");
    const rlcServer: ServerCatalog = {
      ...baseServer,
      id: "RLC",
      name: "Raw RLC",
      mods: [jei],
    };
    const contextFor = (inputValue: string, locale: Locale = "zh-CN") => ({
      ...makeContext(inputValue, locale),
      servers: [rlcServer],
      activeServer: rlcServer,
    });

    const staleModFacet = buildPaletteModel(contextFor(`Mod:${staleZhName}`));
    expect(staleModFacet.mode).toBe("filter-values");
    expect(staleModFacet.items.some((item) => item.id === "mod:jei")).toBe(false);

    const staleQuotedModFacet = buildPaletteModel(contextFor(`Mod:"${staleZhName}"`));
    expect(staleQuotedModFacet.mode).toBe("query");
    expect(staleQuotedModFacet.matchedModsCount).toBe(0);

    const resolvedModFacet = buildPaletteModel(contextFor(`Mod:${zhJeiName}`));
    expect(resolvedModFacet.mode).toBe("query");
    expect(resolvedModFacet.matchedModsCount).toBe(1);

    const staleServerFacet = buildPaletteModel(contextFor('Server:"Raw RLC"', "en"));
    expect(staleServerFacet.mode).toBe("filter-values");
    expect(staleServerFacet.items.some((item) => item.id === "value:server:RLC")).toBe(false);

    const resolvedServerFacet = buildPaletteModel(contextFor(`Server:"${enRlcName}"`, "en"));
    expect(resolvedServerFacet.mode).toBe("query");
    expect(resolvedServerFacet.matchedModsCount).toBe(1);
  });
});

describe("structured query evaluation and keybind footer hints", () => {
  it("evaluates structured legacy query aliases in query mode", () => {
    const q1 = buildPaletteModel(makeContext("端测:服务端", "zh-CN"));
    expect(q1.mode).toBe("query");
    expect(q1.matchedModsCount).toBe(4);

    const q2 = buildPaletteModel(makeContext("Server：服务端", "zh-CN"));
    expect(q2.mode).toBe("query");
    expect(q2.matchedModsCount).toBe(4);

    const q3 = buildPaletteModel(makeContext("端测：Server-side AND Category:adventure", "en"));
    expect(q3.mode).toBe("query");
    expect(q3.matchedModsCount).toBe(1);
    expect(q3.items[0]?.id).toBe("apply-query");
    expect(q3.items.find((item) => item.kind === "mod")?.id).toBe("mod:isg:twilight");
  });

  it("keeps an unresolved trailing clause in the value menu without an apply row", () => {
    const model = buildPaletteModel(makeContext("端测:服务端 AND 分类:不存在", "zh-CN"));
    expect(model.mode).toBe("filter-values");
    expect(model.items.some((item) => item.kind === "mod")).toBe(false);
  });

  it("computes context-aware footer keybind hints and stable serialization", () => {
    const model = buildPaletteModel(makeContext(":", "en"));
    const selected = model.items.find((item) => item.kind === "filter-facet") ?? null;
    expect(selected).not.toBeNull();

    const atEnd = getPaletteKeyHints({
      locale: "en",
      itemCount: model.items.length,
      selectedItem: selected,
      caretAtEnd: true,
    });
    expect(atEnd.find((h) => h.id === "autocomplete")?.keys).toEqual(["Tab", "→"]);

    const midCursor = getPaletteKeyHints({
      locale: "en",
      itemCount: model.items.length,
      selectedItem: selected,
      caretAtEnd: false,
    });
    expect(midCursor.find((h) => h.id === "autocomplete")?.keys).toEqual(["Tab"]);
    expect(serializeKeyHints(atEnd)).not.toBe(serializeKeyHints(midCursor));

    const queryModel = buildPaletteModel(makeContext("端测:服务端", "zh-CN"));
    const applyHint = getPaletteKeyHints({
      locale: "zh-CN",
      itemCount: queryModel.items.length,
      selectedItem: queryModel.items[0] ?? null,
      caretAtEnd: true,
    });
    expect(applyHint.find((h) => h.id === "autocomplete")).toBeUndefined();
    expect(applyHint.find((h) => h.id === "execute")?.label).toBe(ZH_UI.palette.hintApply);
  });
});

describe("keybind hint set, order, and stability", () => {
  it("keeps the full hint order for a multiple-item context", () => {
    const model = buildPaletteModel(makeContext(":", "en"));
    expect(model.items.length).toBeGreaterThan(2);
    const facet = model.items.find((item) => item.kind === "filter-facet" && !item.disabled);
    expect(facet).toBeDefined();

    const hints = getPaletteKeyHints({
      locale: "en",
      itemCount: model.items.length,
      selectedItem: facet ?? null,
      caretAtEnd: true,
      canGoBack: true,
    });

    expect(hints.map((h) => h.id)).toEqual([
      "navigate",
      "autocomplete",
      "execute",
      "back",
      "close",
    ]);
    expect(serializeKeyHints(hints)).toBe(
      `navigate:↑+↓:${EN_UI.palette.hintNavigate}|autocomplete:Tab+→:${EN_UI.palette.hintFill}|` +
        `execute:Enter:${EN_UI.palette.hintOpen}|back:Backspace:${EN_UI.palette.hintBack}|` +
        `close:Esc:${EN_UI.palette.hintExit}`,
    );
    expect(new Set(hints.map((h) => h.id)).size).toBe(hints.length);
  });

  it("never adds Home/End hints, with localized copy", () => {
    const twoItems = getPaletteKeyHints({
      locale: "en",
      itemCount: 2,
      selectedItem: null,
      caretAtEnd: true,
    });
    expect(twoItems.map((h) => h.id)).toEqual(["navigate", "close"]);

    const threeItems = getPaletteKeyHints({
      locale: "zh-CN",
      itemCount: 3,
      selectedItem: null,
      caretAtEnd: true,
    });
    expect(threeItems.map((h) => h.id)).toEqual(["navigate", "close"]);
    expect(threeItems[1]).toEqual({
      id: "close",
      keys: ["Esc"],
      label: ZH_UI.palette.hintExit,
    });
    expect(new Set(threeItems.map((h) => h.id)).size).toBe(threeItems.length);
  });

  it("always ends with Esc and never duplicates hint ids", () => {
    const model = buildPaletteModel(makeContext(":", "en"));
    const selected = model.items.find((item) => item.kind === "filter-facet") ?? null;
    expect(selected).not.toBeNull();

    for (const [caretAtEnd, canGoBack] of [
      [true, true],
      [false, false],
    ] as const) {
      const hints = getPaletteKeyHints({
        locale: "en",
        itemCount: model.items.length,
        selectedItem: selected,
        caretAtEnd,
        canGoBack,
      });
      const last = hints[hints.length - 1];
      expect(last?.id).toBe("close");
      expect(last?.keys).toEqual(["Esc"]);
      expect(last?.label).toBe(EN_UI.palette.hintExit);
      expect(new Set(hints.map((h) => h.id)).size).toBe(hints.length);
    }

    const atEnd = getPaletteKeyHints({
      locale: "en",
      itemCount: model.items.length,
      selectedItem: selected,
      caretAtEnd: true,
    });
    const midCursor = getPaletteKeyHints({
      locale: "en",
      itemCount: model.items.length,
      selectedItem: selected,
      caretAtEnd: false,
    });
    expect(atEnd.find((h) => h.id === "autocomplete")?.keys).toEqual(["Tab", "→"]);
    expect(midCursor.find((h) => h.id === "autocomplete")?.keys).toEqual(["Tab"]);
  });
});

describe("buildNextFilterQuery connector assembly", () => {
  it("joins same-field clauses with OR inside parentheses", () => {
    expect(buildNextFilterQuery("", "端侧", "服务端")).toBe("端侧:服务端 ");
    expect(buildNextFilterQuery("   ", "端侧", "服务端")).toBe("端侧:服务端 ");
    expect(buildNextFilterQuery("端侧:服务端 ", "端侧", "客户端")).toBe(
      "(端侧:服务端 OR 端侧:客户端) ",
    );
  });

  it("joins different fields with AND", () => {
    expect(buildNextFilterQuery("端侧:服务端 ", "分类", "冒险")).toBe("端侧:服务端 AND 分类:冒险 ");
  });

  it("keeps existing OR groups parenthesized when adding another field", () => {
    expect(buildNextFilterQuery("(端侧:服务端 OR 端侧:客户端)", "分类", "冒险")).toBe(
      "(端侧:服务端 OR 端侧:客户端) AND 分类:冒险 ",
    );
  });

  it("extends an existing OR group with a third same-field value", () => {
    expect(
      buildNextFilterQuery("(端侧:服务端 OR 端侧:客户端) AND 分类:冒险", "端侧", "未知端侧"),
    ).toBe("(端侧:服务端 OR 端侧:客户端 OR 端侧:未知端侧) AND 分类:冒险 ");
  });

  it("keeps quoted values with spaces quoted", () => {
    expect(buildNextFilterQuery("", "服务器", "ISG 1.3")).toBe('服务器:"ISG 1.3" ');
    expect(buildNextFilterQuery('服务器:"ISG 1.3"', "端侧", "服务端")).toBe(
      '服务器:"ISG 1.3" AND 端侧:服务端 ',
    );
  });

  it("falls back to a flat append when the prefix is not a pure field tree", () => {
    expect(buildNextFilterQuery("冒险 AND 端侧:服务端 ", "端侧", "客户端")).toBe(
      "冒险 AND 端侧:服务端 OR 端侧:客户端 ",
    );
    expect(buildNextFilterQuery("冒险 AND 端侧:服务端 ", "分类", "冒险")).toBe(
      "冒险 AND 端侧:服务端 AND 分类:冒险 ",
    );
    expect(buildNextFilterQuery("冒险 ", "端侧", "服务端")).toBe("冒险 端侧:服务端 ");
  });

  it("never changes the prefix when it does not parse", () => {
    expect(buildNextFilterQuery("NOT ", "端侧", "服务端")).toBe("NOT 端侧:服务端 ");
  });

  it("makes Tab completion and facet clicks fill the identical string", () => {
    const input = "端侧:服务端 AND 端侧:";
    const model = buildPaletteModel(makeContext(input, "zh-CN"));
    expect(model.mode).toBe("filter-values");
    const expected = `Filters:(端侧:服务端 AND ${ZH_UI.sidebar.side}:${ZH_UI.side.client})`;
    const client = model.items.find((item) => item.id === "value:side:client");
    expect(client?.execute).toMatchObject({
      type: "fill",
      nextInput: expected,
    });
    if (client) {
      expect(applyTabCompletion(input, client)).toBe(expected);
    }
  });

  it("round-trips the generated query into the expected mod matches", () => {
    const nextQuery = buildNextFilterQuery("(端侧:服务端 OR 端侧:客户端)", "分类", "冒险");
    expect(nextQuery).toBe("(端侧:服务端 OR 端侧:客户端) AND 分类:冒险 ");
    const parsed = parseSearchQuery(nextQuery);
    expect(parsed).not.toBeNull();
    if (!parsed) return;
    const matched = sampleMods.filter((mod) =>
      matchesModQuery(mod, parsed, { server: sampleServers[0] }),
    );
    expect(matched.map((mod) => mod.id)).toEqual(["twilight"]);
  });
});

describe("sort direction commands", () => {
  it("fills resolved sort commands as Sorts sections", () => {
    const enSortFill = `Sorts:(${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`;
    const en = buildPaletteModel(makeContext("Name:ASC", "en"));
    expect(en.mode).toBe("sorts");
    expect(en.items).toHaveLength(1);
    expect(en.items[0]?.execute).toEqual({
      type: "fill",
      nextInput: enSortFill,
      caret: caretBeforeClose(enSortFill),
    });
    expect(en.items[0]?.primaryText).toBe(
      fillTemplate(EN_UI.palette.sortBy, {
        field: EN_UI.toolbar.sortName,
        dir: EN_UI.palette.sortAsc,
      }),
    );

    const zh = buildPaletteModel(makeContext("名称:降序", "zh-CN"));
    expect(zh.items[0]?.execute).toMatchObject({
      type: "fill",
      nextInput: `Sorts:(${ZH_UI.toolbar.sortName}:${ZH_UI.palette.sortDesc})`,
    });
    expect(zh.items[0]?.primaryText).toBe(
      fillTemplate(ZH_UI.palette.sortBy, {
        field: ZH_UI.toolbar.sortName,
        dir: ZH_UI.palette.sortDesc,
      }),
    );

    const zhSide = buildPaletteModel(makeContext("端侧:DSC", "zh-CN"));
    expect(zhSide.items[0]?.execute).toMatchObject({
      type: "fill",
      nextInput: `Sorts:(${ZH_UI.toolbar.sortSide}:${ZH_UI.palette.sortDesc})`,
    });

    const fullWidth = buildPaletteModel(makeContext("名称：升序", "zh-CN"));
    expect(fullWidth.items[0]?.execute).toMatchObject({
      type: "fill",
      nextInput: `Sorts:(${ZH_UI.toolbar.sortName}:${ZH_UI.palette.sortAsc})`,
    });

    const trailingSpace = buildPaletteModel(makeContext("Name:ASC ", "en"));
    expect(trailingSpace.items[0]?.execute).toMatchObject({
      type: "fill",
      nextInput: enSortFill,
    });
  });

  it("lists matching direction choices and fills the full Sorts section", () => {
    const zhAscFill = `Sorts:(${ZH_UI.toolbar.sortName}:${ZH_UI.palette.sortAsc})`;
    const zh = buildPaletteModel(makeContext("名称:", "zh-CN"));
    expect(zh.mode).toBe("sorts");
    expect(zh.items.map((item) => item.primaryText)).toEqual([
      ZH_UI.palette.sortAsc,
      ZH_UI.palette.sortDesc,
    ]);
    const zhAsc = zh.items[0];
    if (zhAsc) expect(applyTabCompletion("名称:", zhAsc)).toBe(zhAscFill);

    const enAscFill = `Sorts:(${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`;
    const en = buildPaletteModel(makeContext("Name:as", "en"));
    expect(en.items.map((item) => item.primaryText)).toEqual([EN_UI.palette.sortAsc]);
    const enAsc = en.items[0];
    if (enAsc) expect(applyTabCompletion("Name:as", enAsc)).toBe(enAscFill);
  });

  it("keeps root Side: as filter values and only shows directions inside Sorts", () => {
    for (const [q, locale, facetHeading] of [
      ["Side:", "en", EN_UI.sidebar.side],
      ["端侧:", "zh-CN", ZH_UI.sidebar.side],
    ] as const) {
      const model = buildPaletteModel(makeContext(q, locale));
      expect(model.mode).toBe("filter-values");
      expect(model.activeFacet).toBe("side");
      expect(model.groups.map((g) => g.id)).toEqual(["filter-values"]);
      expect(model.groups.map((g) => g.heading)).toEqual([facetHeading]);
      expect(model.items[0]?.execute).toMatchObject({ type: "fill" });
    }

    const enSideSort = buildPaletteModel(makeContext("Side:升序", "en"));
    expect(enSideSort.mode).toBe("sorts");
    expect(enSideSort.items[0]?.execute).toMatchObject({
      type: "fill",
      nextInput: `Sorts:(${EN_UI.toolbar.sortSide}:${EN_UI.palette.sortAsc})`,
    });

    const zhSideSort = buildPaletteModel(makeContext("端侧:升序", "zh-CN"));
    expect(zhSideSort.mode).toBe("sorts");
    expect(zhSideSort.items[0]?.execute).toMatchObject({
      type: "fill",
      nextInput: `Sorts:(${ZH_UI.toolbar.sortSide}:${ZH_UI.palette.sortAsc})`,
    });

    const afterClauses = buildPaletteModel(makeContext("端侧:服务端 AND 端侧:", "zh-CN"));
    expect(afterClauses.mode).toBe("filter-values");
    expect(afterClauses.groups.map((g) => g.id)).toEqual(["filter-values"]);
  });

  it("fills sort prompts from Layer-1 sort items and shows directions for the filled key", () => {
    const nameFill = `Sorts:(${EN_UI.toolbar.sortName}:)`;
    const root = buildPaletteModel(makeContext("", "en"));
    const nameSort = root.items.find((i) => i.id === "sort:name");
    expect(nameSort?.execute).toEqual({
      type: "fill",
      nextInput: nameFill,
      caret: caretBeforeClose(nameFill),
    });
    expect(nameSort?.fillValue).toBe(nameFill);

    const host: PaletteOpHost = {
      resetFilters: vi.fn(),
      copyServerPort: vi.fn(),
      exportFiltered: vi.fn(),
      cycleTheme: vi.fn(),
      applyQuery: vi.fn(),
      openSettings: vi.fn(),
      openExternal: vi.fn(),
    };
    if (nameSort) {
      expect(runPaletteOp(nameSort.execute, host)).toEqual({
        type: "fill",
        nextInput: nameFill,
        caret: caretBeforeClose(nameFill),
      });
    }
    expect(host.applyQuery).not.toHaveBeenCalled();

    const directions = buildPaletteModel(makeContext("Name:", "en"));
    expect(directions.mode).toBe("sorts");
    expect(directions.items.map((i) => i.primaryText)).toEqual([
      EN_UI.palette.sortAsc,
      EN_UI.palette.sortDesc,
    ]);

    const prefixedFill = `Filters:(端侧:服务端) AND ${nameFill}`;
    const prefixed = buildPaletteModel(makeContext("端侧:服务端 AND :sor", "en"));
    const prefixedName = prefixed.items.find((i) => i.id === "sort:name");
    expect(prefixedName?.execute).toEqual({
      type: "fill",
      nextInput: prefixedFill,
      caret: caretBeforeClose(prefixedFill),
    });
    if (prefixedName) {
      expect(applyTabCompletion("端侧:服务端 AND :sor", prefixedName)).toBe(prefixedFill);
    }
  });

  it("runs fill, apply-query, action, and open-mod through the shared op host", () => {
    const host: PaletteOpHost = {
      resetFilters: vi.fn(),
      copyServerPort: vi.fn(),
      exportFiltered: vi.fn(),
      cycleTheme: vi.fn(),
      applyQuery: vi.fn(),
      openSettings: vi.fn(),
      openExternal: vi.fn(),
    };
    const sortFill = `Sorts:(${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`;
    expect(
      runPaletteOp({ type: "fill", nextInput: sortFill, caret: caretBeforeClose(sortFill) }, host),
    ).toEqual({
      type: "fill",
      nextInput: sortFill,
      caret: caretBeforeClose(sortFill),
    });

    const applyQuery = `Filters:(Server:NCraft) AND ${sortFill}`;
    const applyOutcome = runPaletteOp(
      {
        type: "apply-query",
        query: applyQuery,
      },
      host,
    );
    expect(applyOutcome).toEqual({ type: "done", close: true });
    expect(host.applyQuery).toHaveBeenCalledWith(applyQuery);

    const actionOutcome = runPaletteOp({ type: "action", action: "cycle-theme" }, host);
    expect(actionOutcome).toEqual({ type: "done", close: true });
    expect(host.cycleTheme).toHaveBeenCalledTimes(1);

    const mod = sampleMods[0];
    if (mod) {
      const modOutcome = runPaletteOp({ type: "open-mod", mod }, host);
      expect(modOutcome).toEqual({ type: "done", close: true });
      expect(host.openExternal).toHaveBeenCalledWith(mod.searchFallbacks.modrinth);
    }
  });
});

describe("smart non-conflicting colon hints", () => {
  const nffServer: ServerCatalog = {
    id: "nff-vanilla",
    name: "NFF原版生电服",
    loader: "Fabric",
    mcVersion: "1.21.1",
    port: null,
    lastSyncedAt: "2026-12-10T00:00:00Z",
    mods: [
      makeMod({
        id: "create",
        nameZh: "机械动力",
        nameEn: "Create",
        side: "both_required",
        categories: ["科技"],
      }),
      makeMod({
        id: "createcobblestone",
        nameZh: "机械动力：圆石生成器",
        nameEn: "Create: Steam 'n' Rails",
        side: "both_required",
        categories: ["科技"],
      }),
      ...sampleMods,
    ],
  };

  const atNff = (
    inputValue: string,
    caret = inputValue.length,
    locale: Locale = "zh-CN",
  ): PaletteContextInput => ({
    ...makeContext(inputValue, locale),
    servers: [nffServer, ...sampleServers],
    activeServer: nffServer,
    caret,
  });

  it("shows hints after closed section parens for : / ： and :sor without interrupting fill", () => {
    const sideFill = `Filters:(服务器:NFF原版生电服 AND ${ZH_UI.sidebar.side}:)`;
    const nameFill = `Filters:(服务器:NFF原版生电服) AND Sorts:(${ZH_UI.toolbar.sortName}:)`;
    for (const q of ["Filters:(服务器:NFF原版生电服):", "Filters:(服务器:NFF原版生电服)："]) {
      const model = buildPaletteModel(atNff(q));
      expect(model.mode).toBe("root");
      expect(model.groups.map((g) => g.id)).toEqual(["filters", "sorts"]);
      const sideFacet = model.items.find((i) => i.id === "facet:side");
      expect(sideFacet?.fillValue).toBe(sideFill);
      const nameSort = model.items.find((i) => i.id === "sort:name");
      expect(nameSort?.fillValue).toBe(nameFill);
    }

    const sortFiltered = buildPaletteModel(atNff("Filters:(服务器:NFF原版生电服):sor"));
    expect(sortFiltered.mode).toBe("root");
    expect(sortFiltered.groups.map((g) => g.id)).toEqual(["sorts"]);
    const nameSort = sortFiltered.items.find((i) => i.id === "sort:name");
    expect(nameSort?.fillValue).toBe(nameFill);
  });

  it("shows hints immediately after resolved clause inside section (caret inside or at end)", () => {
    const sideFill = `Filters:(服务器:NFF原版生电服 AND ${ZH_UI.sidebar.side}:)`;
    const nameFill = `Filters:(服务器:NFF原版生电服) AND Sorts:(${ZH_UI.toolbar.sortName}:)`;
    for (const q of ["Filters:(服务器:NFF原版生电服:)", "Filters:(服务器:NFF原版生电服：)"]) {
      for (const caret of [q.length - 1, q.length]) {
        const model = buildPaletteModel(atNff(q, caret));
        expect(model.mode).toBe("root");
        expect(model.groups.map((g) => g.id)).toEqual(["filters", "sorts"]);
        const sideFacet = model.items.find((i) => i.id === "facet:side");
        expect(sideFacet?.fillValue).toBe(sideFill);
        const nameSort = model.items.find((i) => i.id === "sort:name");
        expect(nameSort?.fillValue).toBe(nameFill);
      }
    }

    const innerSort = buildPaletteModel(
      atNff("Filters:(服务器:NFF原版生电服:sor)", "Filters:(服务器:NFF原版生电服:sor)".length - 1),
    );
    expect(innerSort.mode).toBe("root");
    expect(innerSort.groups.map((g) => g.id)).toEqual(["sorts"]);
    expect(innerSort.items.find((i) => i.id === "sort:name")?.fillValue).toBe(nameFill);
  });

  it("keeps cross-section hints consistent for space-colon, AND-colon, quotes, Sorts, empty parens, legacy, and mid-query", () => {
    for (const q of ["Filters:(服务器:NFF原版生电服) :", "Filters:(服务器:NFF原版生电服) AND :"]) {
      const model = buildPaletteModel(atNff(q));
      expect(model.mode).toBe("root");
      expect(model.groups.map((g) => g.id)).toEqual(["filters", "sorts"]);
    }

    const afterQuote = buildPaletteModel(atNff('Filters:(Server:"ISG 1.3":)', 26, "en"));
    expect(afterQuote.mode).toBe("root");
    expect(afterQuote.groups.map((g) => g.id)).toEqual(["filters", "sorts"]);
    expect(afterQuote.items.find((i) => i.id === "facet:side")?.fillValue).toBe(
      `Filters:(Server:"ISG 1.3" AND ${EN_UI.sidebar.side}:)`,
    );

    for (const [q, caret] of [
      ["Sorts:(Name:ASC:)", 16],
      ["Sorts:(Name:ASC:)", 17],
      ["Sorts:(Name:ASC):", 17],
    ] as const) {
      const model = buildPaletteModel(atNff(q, caret, "en"));
      expect(model.mode).toBe("root");
      expect(model.groups.map((g) => g.id)).toEqual(["sorts", "filters"]);
    }

    const emptyParens = buildPaletteModel(atNff("Filters:(:)", 10, "en"));
    expect(emptyParens.mode).toBe("root");
    expect(emptyParens.items.find((i) => i.id === "facet:side")?.fillValue).toBe(
      `Filters:(${EN_UI.sidebar.side}:)`,
    );

    const groupedParen = buildPaletteModel(atNff("(Side:Server):", 14, "en"));
    expect(groupedParen.mode).toBe("root");
    expect(groupedParen.items.find((i) => i.id === "facet:category")?.fillValue).toBe(
      `Filters:(Side:Server AND ${EN_UI.palette.facetCategory}:)`,
    );

    const legacy = buildPaletteModel(atNff("服务器:NFF原版生电服:"));
    expect(legacy.mode).toBe("root");
    expect(legacy.items.find((i) => i.id === "facet:side")?.fillValue).toBe(
      `Filters:(服务器:NFF原版生电服 AND ${ZH_UI.sidebar.side}:)`,
    );

    const midQueryStr = "Filters:(服务器:NFF原版生电服: AND 分类:冒险)";
    const midQuery = buildPaletteModel(atNff(midQueryStr, "Filters:(服务器:NFF原版生电服:".length));
    expect(midQuery.mode).toBe("root");
    expect(midQuery.items.find((i) => i.id === "facet:side")?.fillValue).toBe(
      `Filters:(服务器:NFF原版生电服 AND 分类:冒险 AND ${ZH_UI.sidebar.side}:)`,
    );
  });

  it("never interrupts open quotes, candidate-value colons, key-value separators, or unknown colons", () => {
    const openQuote1 = buildPaletteModel(atNff('Mod:"Create:', 12, "en"));
    expect(openQuote1.mode).toBe("filter-values");

    const openQuote2 = buildPaletteModel(atNff('Filters:(Mod:"Re:', 17, "en"));
    expect(openQuote2.mode).toBe("filter-values");

    const zhCreateCobblestone = FIXTURE_ZH_CN_MODS.modNames.createcobblestone ?? "";
    const colonPrefix = zhCreateCobblestone.slice(0, zhCreateCobblestone.indexOf(":") + 1);
    const candidateInput = `Filters:(模组:${colonPrefix})`;
    const candidateCollision = buildPaletteModel(atNff(candidateInput, candidateInput.length - 1));
    expect(candidateCollision.mode).toBe("filter-values");
    expect(candidateCollision.items.some((i) => i.primaryText === zhCreateCobblestone)).toBe(true);

    const twilightZh = sampleMods[1]?.nameZh ?? "";
    const noCandidateInput = `Filters:(模组:${twilightZh}:)`;
    const noCandidateCollision = buildPaletteModel(
      atNff(noCandidateInput, noCandidateInput.length - 1),
    );
    expect(noCandidateCollision.mode).toBe("root");

    expect(buildPaletteModel(atNff("Side:", 5, "en")).mode).toBe("filter-values");
    expect(buildPaletteModel(atNff("Name:", 5, "en")).mode).toBe("sorts");
    expect(buildPaletteModel(atNff("Filters:", 8, "en")).mode).toBe("filters");
    expect(buildPaletteModel(atNff("Sorts:", 6, "en")).mode).toBe("sorts");
    expect(buildPaletteModel(atNff("Actions:", 8, "en")).mode).toBe("actions");

    expect(buildPaletteModel(atNff("minecraft:", 10, "en")).mode).toBe("search");
    expect(buildPaletteModel(atNff("https:", 6, "en")).mode).toBe("search");
    expect(buildPaletteModel(atNff("Mod:re:", 7, "en")).mode).toBe("filter-values");
  });
});

describe("query builder completeness, multi-clause sections, and edge cases", () => {
  const at = (inputValue: string, caret = inputValue.length, locale: Locale = "en") => ({
    ...makeContext(inputValue, locale),
    caret,
  });

  it("treats closed quotes, resolved mod names, and category slugs inside Filters as complete", () => {
    for (const [q, caret] of [
      ['Filters:(Server:"ISG 1.3")', 'Filters:(Server:"ISG 1.3"'.length],
      ["Filters:(Mod:暮色森林)", "Filters:(Mod:暮色森林".length],
      ["Filters:(Category:adventure)", "Filters:(Category:adventure".length],
    ] as const) {
      const model = buildPaletteModel(at(q, caret));
      expect(model.mode).toBe("query");
      expect(model.items[0]?.id).toBe("apply-query");
    }

    const openQuote = buildPaletteModel(at('Filters:(Server:"ISG 1'));
    expect(openQuote.mode).toBe("filter-values");
    const isg = openQuote.items.find((i) => i.id === "value:server:isg");
    expect(isg?.fillValue).toBe(`Filters:(${EN_UI.palette.facetServer}:"ISG 1.3")`);
  });

  it("handles parenthesized and spaced facet prompts", () => {
    const paren = buildPaletteModel(at("(Side:"));
    expect(paren.mode).toBe("filter-values");
    expect(paren.activeFacet).toBe("side");

    const spaced = buildPaletteModel(at("Category: "));
    expect(spaced.mode).toBe("filter-values");
    expect(spaced.activeFacet).toBe("category");
  });

  it("supports multi-clause Sorts:(...) without wiping earlier sort clauses", () => {
    const sideDir = buildPaletteModel(
      at("Sorts:(Name:ASC AND Side:)", "Sorts:(Name:ASC AND Side:)".length - 1),
    );
    expect(sideDir.mode).toBe("sorts");
    expect(sideDir.groups.map((g) => g.id)).toEqual(["sort-directions"]);
    expect(sideDir.items.find((i) => i.id === "sort-dir:side:asc")?.fillValue).toBe(
      `Sorts:(Name:ASC AND ${EN_UI.toolbar.sortSide}:${EN_UI.palette.sortAsc})`,
    );

    const sidePartial = buildPaletteModel(
      at("Sorts:(Name:ASC AND Side:as)", "Sorts:(Name:ASC AND Side:as)".length - 1),
    );
    expect(sidePartial.mode).toBe("sorts");
    expect(sidePartial.items.find((i) => i.id === "sort-dir:side:asc")?.fillValue).toBe(
      `Sorts:(Name:ASC AND ${EN_UI.toolbar.sortSide}:${EN_UI.palette.sortAsc})`,
    );

    const nameDir = buildPaletteModel(
      at("Sorts:(Side:ASC AND Name:)", "Sorts:(Side:ASC AND Name:)".length - 1),
    );
    expect(nameDir.mode).toBe("sorts");
    expect(nameDir.items.find((i) => i.id === "sort-dir:name:asc")?.fillValue).toBe(
      `Sorts:(Side:ASC AND ${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`,
    );

    const crossSection = buildPaletteModel(
      at("Sorts:(Name:ASC :fil)", "Sorts:(Name:ASC :fil)".length - 1),
    );
    expect(crossSection.mode).toBe("root");
    const sideFacet = crossSection.items.find((i) => i.id === "facet:side");
    expect(sideFacet?.fillValue).toBe(`Filters:(${EN_UI.sidebar.side}:) AND Sorts:(Name:ASC)`);
  });

  it("handles trailing clauses after closed sections", () => {
    const cat = buildPaletteModel(at("Filters:(Side:Server) AND Category:"));
    expect(cat.mode).toBe("filter-values");
    expect(cat.activeFacet).toBe("category");
    expect(
      cat.items.find((i) => i.id === `value:category:${EN_UI.category.adventure}`)?.fillValue,
    ).toBe(`Filters:(Side:Server AND ${EN_UI.palette.facetCategory}:${EN_UI.category.adventure})`);

    const sortsCat = buildPaletteModel(at("Filters:(Side:Server) Sorts:"));
    expect(sortsCat.mode).toBe("sorts");
    expect(sortsCat.items.find((i) => i.id === "sort:name")?.fillValue).toBe(
      `Filters:(Side:Server) AND Sorts:(${EN_UI.toolbar.sortName}:)`,
    );

    const sortDir = buildPaletteModel(at("Filters:(Side:Server) AND Name:as"));
    expect(sortDir.mode).toBe("sorts");
    expect(sortDir.items.find((i) => i.id === "sort-dir:name:asc")?.fillValue).toBe(
      `Filters:(Side:Server) AND Sorts:(${EN_UI.toolbar.sortName}:${EN_UI.palette.sortAsc})`,
    );
  });

  it("handles trailing boolean operators, implicit AND, NOT preservation, and earlier-group facet prompts", () => {
    const trailingAnd = buildPaletteModel(
      at("Filters:(Side:Server AND )", "Filters:(Side:Server AND )".length - 1),
    );
    expect(trailingAnd.mode).toBe("filters");
    expect(trailingAnd.items.find((i) => i.id === "facet:category")?.fillValue).toBe(
      `Filters:(Side:Server AND ${EN_UI.palette.facetCategory}:)`,
    );

    const trailingSortAnd = buildPaletteModel(
      at("Sorts:(Name:ASC AND )", "Sorts:(Name:ASC AND )".length - 1),
    );
    expect(trailingSortAnd.mode).toBe("sorts");
    expect(trailingSortAnd.items.find((i) => i.id === "sort:side")?.fillValue).toBe(
      `Sorts:(Name:ASC AND ${EN_UI.toolbar.sortSide}:)`,
    );

    const withNot = buildPaletteModel(
      at(
        "Filters:(Side:Server AND NOT Category:adv)",
        "Filters:(Side:Server AND NOT Category:adv)".length - 1,
      ),
    );
    expect(withNot.mode).toBe("filter-values");
    expect(
      withNot.items.find((i) => i.id === `value:category:${EN_UI.category.adventure}`)?.fillValue,
    ).toBe(
      `Filters:(Side:Server AND NOT ${EN_UI.palette.facetCategory}:${EN_UI.category.adventure})`,
    );

    const implicitAnd = buildPaletteModel(
      at("Filters:(端侧:服务端 分类:adv)", "Filters:(端侧:服务端 分类:adv)".length - 1, "zh-CN"),
    );
    expect(implicitAnd.mode).toBe("filter-values");
    expect(
      implicitAnd.items.find((i) => i.id === `value:category:${ZH_UI.category.adventure}`)
        ?.fillValue,
    ).toBe(`Filters:(端侧:服务端 AND ${ZH_UI.palette.facetCategory}:${ZH_UI.category.adventure})`);

    const earlierGroupInput = "Filters:((Side:Server OR Side:Client) AND Category:adventure)";
    const earlierGroupModel = buildPaletteModel(
      at(earlierGroupInput, earlierGroupInput.length - 1),
    );
    // Add Side facet to earlier group via colon hint
    const colonPrompt = buildPaletteModel(
      at(
        "Filters:((Side:Server OR Side:Client) AND Category:adventure:)",
        "Filters:((Side:Server OR Side:Client) AND Category:adventure:)".length - 1,
      ),
    );
    const sideFacet = colonPrompt.items.find((i) => i.id === "facet:side");
    expect(sideFacet?.fillValue).toBe(
      `Filters:((Side:Server OR Side:Client) AND Category:adventure AND ${EN_UI.sidebar.side}:)`,
    );
    expect(sideFacet?.fillCaret).toBe(
      `Filters:((Side:Server OR Side:Client) AND Category:adventure AND ${EN_UI.sidebar.side}:`
        .length,
    );
    expect(earlierGroupModel.mode).toBe("query");

    const addUnknown = buildPaletteModel(
      at(
        "Filters:((Side:Server OR Side:Client) AND Category:adventure AND Side:)",
        "Filters:((Side:Server OR Side:Client) AND Category:adventure AND Side:".length,
      ),
    );
    const unknownVal = addUnknown.items.find((i) => i.id === "value:side:unknown");
    expect(unknownVal?.fillValue).toBe(
      `Filters:((Side:Server OR Side:Client) AND Category:adventure AND ${EN_UI.sidebar.side}:${EN_UI.side.unknown})`,
    );
  });

  it("scopes Mod suggestions to the target Server in the query", () => {
    const model = buildPaletteModel(
      at("Filters:(Server:NCraft AND Mod:)", "Filters:(Server:NCraft AND Mod:)".length - 1),
    );
    expect(model.mode).toBe("filter-values");
    expect(model.items.some((i) => i.id === "mod:lithium")).toBe(true);
    expect(model.items.some((i) => i.id === "mod:twilight")).toBe(false);
  });

  it("previews multi-server queries with cross-server heading, unique mod IDs, and pooled facet suggestions", () => {
    const preview = buildPaletteModel(at('Filters:(Server:"ISG 1.3" OR Server:NCraft)'));
    expect(preview.mode).toBe("query");
    expect(preview.matchedModsCount).toBe(4);
    expect(preview.groups[1]?.heading).toBe(
      fillTemplate(EN_UI.palette.crossServerMatchesHeading, { count: 4 }),
    );
    const previewModIds = preview.items
      .filter((item) => item.kind === "mod")
      .map((item) => item.id);
    expect(previewModIds).toContain("mod:isg:lithium");
    expect(previewModIds).toContain("mod:ncraft:lithium");

    const multiFacet = buildPaletteModel(
      at(
        'Filters:((Server:"ISG 1.3" OR Server:NCraft) AND Mod:)',
        'Filters:((Server:"ISG 1.3" OR Server:NCraft) AND Mod:)'.length - 1,
      ),
    );
    expect(multiFacet.mode).toBe("filter-values");
    expect(multiFacet.items.some((i) => i.id === "mod:twilight")).toBe(true);
    expect(multiFacet.items.some((i) => i.id === "mod:lithium")).toBe(true);
  });

  it("isolates Filters:(...) from sorts mode for Side:a, Side:d, and Sorts:", () => {
    for (const q of ["Filters:(Side:a)", "Filters:(Side:d)"]) {
      const model = buildPaletteModel(at(q, q.length - 1));
      expect(model.mode).toBe("filter-values");
      expect(model.activeFacet).toBe("side");
      expect(model.groups.map((g) => g.id)).not.toContain("sort-directions");
      expect(
        model.items.some(
          (i) =>
            i.primaryText === EN_UI.palette.sortAsc || i.primaryText === EN_UI.palette.sortDesc,
        ),
      ).toBe(false);
    }

    const sortsInFilters = buildPaletteModel(at("Filters:(Sorts:)", "Filters:(Sorts:)".length - 1));
    expect(sortsInFilters.mode).not.toBe("sorts");
    expect(sortsInFilters.groups.map((g) => g.id)).not.toContain("sorts");
  });

  it("deduplicates shared mods across multiple target servers to avoid duplicate item IDs", () => {
    const sharedServers: ServerCatalog[] = [
      { ...sampleServers[0], id: "a", name: "A" },
      { ...sampleServers[1], id: "b", name: "B" },
    ];
    const query = "Filters:(Server:A OR Server:B AND Mod:)";
    const model = buildPaletteModel({
      ...makeContext(query, "en"),
      servers: sharedServers,
      activeServer: sharedServers[0],
      caret: query.length - 1,
    });
    expect(model.mode).toBe("filter-values");
    const ids = model.items.map((item) => item.id);
    expect(ids).toContain("mod:lithium");
    expect(new Set(ids).size).toBe(ids.length);
  });

  it("does not scope facet suggestions to an excluded server in NOT Server:...", () => {
    const query = "Filters:(NOT Server:NCraft AND Mod:)";
    const model = buildPaletteModel(at(query, query.length - 1));
    expect(model.mode).toBe("filter-values");
    expect(model.items.some((i) => i.id === "mod:twilight")).toBe(true);
  });

  it("preserves active categoryFilters when previewing a query targeting another server", () => {
    const previewAdventure = buildPaletteModel({
      ...makeContext("Filters:(Server:NCraft)", "en"),
      categoryFilters: ["adventure"],
    });
    expect(previewAdventure.mode).toBe("query");
    expect(previewAdventure.matchedModsCount).toBe(0);

    const previewOptimization = buildPaletteModel({
      ...makeContext("Filters:(Server:NCraft)", "en"),
      categoryFilters: ["optimization"],
    });
    expect(previewOptimization.mode).toBe("query");
    expect(previewOptimization.matchedModsCount).toBe(1);
  });
});
