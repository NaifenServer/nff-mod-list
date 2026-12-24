import { describe, expect, it } from "vitest";
import { buildSearchFallbacks, filterAndSortMods, sortMods } from "../../src/domain/catalog.js";
import {
  extractServerTargetsFromQuery,
  findQuerySections,
  hasStructuredPredicates,
  matchesModQuery,
  parseQueryPlan,
  parseSearchQuery,
  resolveCommandCategoryAlias,
  resolveQueryField,
  resolveSideAlias,
  resolveSortDirection,
  resolveSortField,
} from "../../src/domain/query.js";
import type { ModItem, ServerCatalog } from "../../src/domain/schema.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_ZH_CN_MODS,
  FIXTURE_ZH_CN_SERVERS,
} from "../fixtures/i18nCatalogs.js";

const plainFixtureText = (value: string): string => value.slice(value.indexOf(":") + 1);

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
    id: "twilightforest",
    nameZh: "暮色森林",
    nameEn: "The Twilight Forest",
    side: "both_required",
    categories: ["冒险", "世界生成"],
  }),
  makeMod({
    id: "jei",
    nameZh: "旧JEI名",
    nameEn: "Just Enough Items",
    side: "client_optional",
    categories: ["实用工具"],
  }),
  makeMod({
    id: "minihud",
    nameZh: null,
    nameEn: "MiniHUD",
    side: "client_only",
    categories: ["实用工具"],
  }),
  makeMod({
    id: "essentialsx",
    nameZh: "基础插件",
    nameEn: "EssentialsX",
    kind: "plugin",
    loader: "Paper",
    side: "server_only",
    categories: ["管理"],
  }),
];

const sampleServers: ServerCatalog[] = [
  {
    id: "isg",
    name: "Fallback ISG",
    loader: "Forge + Paper",
    mcVersion: "1.16.5",
    port: null,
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
    mods: [sampleMods[0], sampleMods[2]],
  },
];

describe("query aliases", () => {
  it("resolves canonical and common IME typo field keys", () => {
    expect(resolveQueryField("端侧")).toBe("side");
    expect(resolveQueryField("端测")).toBe("side");
    expect(resolveQueryField("Side")).toBe("side");
    expect(resolveQueryField("Category")).toBe("category");
    expect(resolveQueryField("分类")).toBe("category");
    expect(resolveQueryField("Server")).toBe("server");
    expect(resolveQueryField("服务器")).toBe("server");
    expect(resolveQueryField("Mod")).toBe("mod");
    expect(resolveQueryField("模组")).toBe("mod");
    expect(resolveQueryField("Plugin")).toBe("plugin");
    expect(resolveQueryField("插件")).toBe("plugin");
    expect(resolveQueryField("minecraft")).toBeNull();
  });

  it("resolves side and command category aliases", () => {
    expect(resolveSideAlias("服务端")).toBe("server");
    expect(resolveSideAlias("Server-side")).toBe("server");
    expect(resolveSideAlias("客户端")).toBe("client");
    expect(resolveSideAlias("未知")).toBe("unknown");
    expect(resolveCommandCategoryAlias("快捷操作")).toBe("actions");
    expect(resolveCommandCategoryAlias("Sorts")).toBe("sorts");
    expect(resolveCommandCategoryAlias("过滤器")).toBe("filters");
  });
});

describe("structured search query parsing and matching", () => {
  it("filters mods with server-side badge for 端测:服务端, 端侧:服务端, and Server：服务端", () => {
    for (const q of ["端测:服务端", "端侧:服务端", "Server：服务端"]) {
      const result = filterAndSortMods(sampleMods, {
        query: q,
        sideFilters: [],
        categoryFilters: [],
        sortBy: "name",
        sortDir: "asc",
        server: sampleServers[0],
      });
      expect(result.map((m) => m.id)).toEqual(["essentialsx", "lithium", "twilightforest"]);
    }
  });

  it("evaluates complex boolean queries like 端测：Server-side AND Category:冒险", () => {
    const ast = parseSearchQuery("端测：Server-side AND Category:冒险");
    expect(ast).not.toBeNull();
    expect(hasStructuredPredicates(ast)).toBe(true);

    const matched = sampleMods.filter((mod) =>
      ast ? matchesModQuery(mod, ast, { server: sampleServers[0] }) : false,
    );
    expect(matched.map((m) => m.id)).toEqual(["twilightforest"]);
  });

  it("maps English category slugs via CATEGORY_ZH and handles spaces after colons", () => {
    const result = filterAndSortMods(sampleMods, {
      query: "Category: adventure",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(result.map((m) => m.id)).toEqual(["twilightforest"]);
  });

  it("supports OR, NOT, prefix negation, parentheses, quotes, Mod, and Plugin", () => {
    const orRes = filterAndSortMods(sampleMods, {
      query: "(Category:性能优化 OR Plugin:*) AND -Side:Client",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(orRes.map((m) => m.id)).toEqual(["essentialsx", "lithium"]);

    const modOnly = filterAndSortMods(sampleMods, {
      query: 'Mod:"Just Enough"',
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(modOnly.map((m) => m.id)).toEqual(["jei"]);

    const notRes = filterAndSortMods(sampleMods, {
      query: "NOT Side:Client",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(notRes.map((m) => m.id)).toEqual(["essentialsx", "lithium"]);
  });

  it("extracts target server from Server:<name> without treating Server:服务端 as a server switch", () => {
    const serverAst = parseSearchQuery('Server:"Fallback ISG" AND Category:冒险');
    expect(serverAst).not.toBeNull();
    if (serverAst) {
      expect(extractServerTargetsFromQuery(serverAst, sampleServers).map((s) => s.id)).toEqual([
        "isg",
      ]);
    }

    const sideAliasAst = parseSearchQuery("Server：服务端");
    expect(sideAliasAst).not.toBeNull();
    if (sideAliasAst) {
      expect(extractServerTargetsFromQuery(sideAliasAst, sampleServers)).toEqual([]);
    }
  });

  it("excludes negated Server clauses and preserves union targets in extractServerTargetsFromQuery", () => {
    const negatedOnly = parseSearchQuery('NOT Server:"Fallback ISG"');
    expect(negatedOnly).not.toBeNull();
    if (negatedOnly) {
      expect(extractServerTargetsFromQuery(negatedOnly, sampleServers)).toEqual([]);
    }

    const mixed = parseSearchQuery('Server:"Fallback ISG" AND NOT Server:NCraft');
    expect(mixed).not.toBeNull();
    if (mixed) {
      expect(extractServerTargetsFromQuery(mixed, sampleServers).map((s) => s.id)).toEqual(["isg"]);
    }

    const union = parseSearchQuery('Server:"Fallback ISG" OR Server:NCraft');
    expect(union).not.toBeNull();
    if (union) {
      expect(extractServerTargetsFromQuery(union, sampleServers).map((s) => s.id)).toEqual([
        "isg",
        "ncraft",
      ]);
    }
  });

  it("handles half-typed and malformed queries without throwing", () => {
    for (const q of ["端侧:", "Category：", "AND", "(", "端侧:服务端 AND", 'Category:"冒险']) {
      expect(() =>
        filterAndSortMods(sampleMods, {
          query: q,
          sideFilters: [],
          categoryFilters: [],
          sortBy: "name",
          sortDir: "asc",
        }),
      ).not.toThrow();
    }

    const trailingOp = filterAndSortMods(sampleMods, {
      query: "端侧:服务端 AND",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(trailingOp.map((m) => m.id)).toEqual(["essentialsx", "lithium", "twilightforest"]);
  });
});

describe("structured query sections", () => {
  it("reports spans for closed filter and sort sections", () => {
    const input = "端侧:服务端 Filters:(分类:冒险) Sorts:(名称:升序) 分类:实用工具";
    const sections = findQuerySections(input);
    expect(sections.map((s) => s.kind)).toEqual(["filters", "sorts"]);

    const filters = sections[0];
    expect(input.slice(filters.start, filters.contentStart)).toBe("Filters:(");
    expect(input.slice(filters.contentStart, filters.contentEnd)).toBe("分类:冒险");
    expect(input.slice(filters.contentEnd, filters.end)).toBe(")");
    expect(filters.closed).toBe(true);

    const sorts = sections[1];
    expect(input.slice(sorts.start, sorts.contentStart)).toBe("Sorts:(");
    expect(input.slice(sorts.contentStart, sorts.contentEnd)).toBe("名称:升序");
    expect(sorts.closed).toBe(true);
  });

  it("accepts full-width colons and spaced headers", () => {
    const input = "筛选 ： (分类:冒险)";
    const sections = findQuerySections(input);
    expect(sections).toHaveLength(1);
    expect(sections[0].kind).toBe("filters");
    expect(input.slice(sections[0].contentStart, sections[0].contentEnd)).toBe("分类:冒险");
  });

  it("ignores section headers inside quotes or nested parentheses", () => {
    expect(findQuerySections('Mod:"Filters:(x)"')).toEqual([]);
    expect(findQuerySections("(Filters:(x))")).toEqual([]);
  });

  it("tolerates unclosed sections and reads content to end of input", () => {
    const input = "分类:冒险 AND Filters:(端侧:服务端";
    const sections = findQuerySections(input);
    expect(sections).toHaveLength(1);
    expect(sections[0].closed).toBe(false);
    expect(sections[0].end).toBe(input.length);
    expect(input.slice(sections[0].contentStart, sections[0].contentEnd)).toBe("端侧:服务端");
  });

  it("keeps nested parentheses inside section content", () => {
    const input = "Sorts:(名称:升序 AND (端侧:降序))";
    const sections = findQuerySections(input);
    expect(sections).toHaveLength(1);
    expect(sections[0].closed).toBe(true);
    expect(sections[0].end).toBe(input.length);
    expect(input.slice(sections[0].contentStart, sections[0].contentEnd)).toBe(
      "名称:升序 AND (端侧:降序)",
    );
  });
});

describe("parseQueryPlan", () => {
  function matchedIds(plan: ReturnType<typeof parseQueryPlan>): string[] {
    return sampleMods
      .filter((mod) =>
        plan.filter ? matchesModQuery(mod, plan.filter, { server: sampleServers[0] }) : false,
      )
      .map((mod) => mod.id);
  }

  it("parses filter and sort sections together", () => {
    const plan = parseQueryPlan("Filters:(端侧:服务端) AND Sorts:(名称:升序)");
    expect(plan.sort).toEqual({ field: "name", dir: "asc" });
    expect(matchedIds(plan)).toEqual(["lithium", "twilightforest", "essentialsx"]);
  });

  it("parses standalone sort sections with field and direction aliases", () => {
    expect(parseQueryPlan("Sorts:(名称：降序)")).toEqual({
      filter: null,
      sort: { field: "name", dir: "desc" },
    });
    expect(parseQueryPlan("排序:(端测:升)").sort).toEqual({ field: "side", dir: "asc" });
    expect(parseQueryPlan("sort:(Side:DSC)").sort).toEqual({ field: "side", dir: "desc" });
  });

  it("treats empty filter sections as no predicate", () => {
    expect(parseQueryPlan("Filters:()")).toEqual({ filter: null, sort: null });
    expect(matchedIds(parseQueryPlan("分类:冒险 Filters:()"))).toEqual(["twilightforest"]);
  });

  it("combines multiple filter sections with AND", () => {
    const plan = parseQueryPlan("Filters:(端侧:服务端) Filters:(分类:冒险)");
    expect(matchedIds(plan)).toEqual(["twilightforest"]);
  });

  it("supports legacy filter text before or after sections", () => {
    const legacyFirst = parseQueryPlan("端侧:服务端 Sorts:(名称:降序)");
    expect(legacyFirst.sort).toEqual({ field: "name", dir: "desc" });
    expect(matchedIds(legacyFirst)).toEqual(["lithium", "twilightforest", "essentialsx"]);

    const legacyLast = parseQueryPlan("Sorts:(名称:升序) 分类:冒险");
    expect(legacyLast.sort).toEqual({ field: "name", dir: "asc" });
    expect(matchedIds(legacyLast)).toEqual(["twilightforest"]);
  });

  it("tolerates unclosed sections and keeps parsing their content", () => {
    expect(matchedIds(parseQueryPlan("Filters:(端侧:服务端"))).toEqual([
      "lithium",
      "twilightforest",
      "essentialsx",
    ]);
    expect(parseQueryPlan("Sorts:(名称:升").sort).toEqual({ field: "name", dir: "asc" });
  });

  it("rejects incomplete or unsupported sort specs", () => {
    for (const query of [
      "Sorts:(名称)",
      "Sorts:(版本:升序)",
      "Sorts:(名称:侧向)",
      "Sorts:(端侧:服务端)",
    ]) {
      expect(parseQueryPlan(query).sort).toBeNull();
    }
  });

  it("keeps the last valid sort clause and ignores invalid trailing clauses", () => {
    expect(parseQueryPlan("Sorts:(名称:升序 AND 端侧:降序)").sort).toEqual({
      field: "side",
      dir: "desc",
    });
    expect(parseQueryPlan("Sorts:(名称:升序 && 端侧:侧向)").sort).toEqual({
      field: "name",
      dir: "asc",
    });
  });

  it("never treats section content as the other section kind", () => {
    const filtersOnly = parseQueryPlan("Filters:(名称:升序)");
    expect(filtersOnly.sort).toBeNull();
    expect(matchedIds(filtersOnly)).toEqual([]);

    const sortsOnly = parseQueryPlan("Sorts:(端侧:服务端)");
    expect(sortsOnly.filter).toBeNull();
  });
});

describe("parseSearchQuery section stripping", () => {
  it("returns only the filter AST and drops sort sections", () => {
    expect(parseSearchQuery("Sorts:(名称:升序)")).toBeNull();
    expect(parseSearchQuery("端侧:服务端 Sorts:(名称:升序)")).toEqual(
      parseSearchQuery("端侧:服务端"),
    );
  });
});

describe("query-driven sorting", () => {
  it("resolves sort field and direction aliases", () => {
    expect(resolveSortField("名称")).toBe("name");
    expect(resolveSortField("端测")).toBe("side");
    expect(resolveSortField("版本")).toBeNull();
    expect(resolveSortDirection("升")).toBe("asc");
    expect(resolveSortDirection("降序")).toBe("desc");
    expect(resolveSortDirection("DSC")).toBe("desc");
    expect(resolveSortDirection("side")).toBeNull();
  });

  it("exports the existing sort comparator", () => {
    const sideAsc = sortMods(sampleMods, "side", "asc").map((mod) => mod.id);
    const sideDesc = sortMods(sampleMods, "side", "desc").map((mod) => mod.id);
    expect(sideAsc.indexOf("twilightforest")).toBe(0);
    expect(sideDesc.indexOf("twilightforest")).toBe(sideDesc.length - 1);
  });

  it("applies query sort over the toolbar sort and falls back when absent", () => {
    const asc = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    }).map((mod) => mod.id);
    const queryDesc = filterAndSortMods(sampleMods, {
      query: "Sorts:(名称:降序)",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    }).map((mod) => mod.id);
    expect(queryDesc).toEqual([...asc].reverse());

    const legacyAsc = filterAndSortMods(sampleMods, {
      query: "端侧:服务端",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    }).map((mod) => mod.id);
    const legacyDesc = filterAndSortMods(sampleMods, {
      query: "端侧:服务端",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "desc",
    }).map((mod) => mod.id);
    expect(legacyDesc).toEqual([...legacyAsc].reverse());
  });

  it("extracts one or multiple Server targets from a query AST", () => {
    const multi = parseSearchQuery('Filters:(Server:"Fallback ISG" OR Server:NCraft)');
    expect(multi).not.toBeNull();
    if (multi) {
      expect(extractServerTargetsFromQuery(multi, sampleServers).map((s) => s.id)).toEqual([
        "isg",
        "ncraft",
      ]);
    }

    const single = parseSearchQuery("Filters:(Server:ncraft)");
    expect(single).not.toBeNull();
    if (single) {
      expect(extractServerTargetsFromQuery(single, sampleServers).map((s) => s.id)).toEqual([
        "ncraft",
      ]);
    }

    const none = parseSearchQuery("Filters:(Side:Server)");
    expect(none).not.toBeNull();
    if (none) {
      expect(extractServerTargetsFromQuery(none, sampleServers)).toEqual([]);
    }
  });

  it("matches localized mod names/descriptions and localized server names", () => {
    const torchmaster = makeMod({
      id: "torchmaster",
      modId: "torchmaster",
      nameZh: "旧译名",
      nameEn: "Torch Master",
      description: "legacy description",
    });
    const zhNameAst = parseSearchQuery(plainFixtureText(FIXTURE_ZH_CN_MODS.modNames.torchmaster));
    const zhDescriptionAst = parseSearchQuery(
      plainFixtureText(FIXTURE_ZH_CN_MODS.modDescriptions.torchmaster),
    );
    expect(zhNameAst).not.toBeNull();
    expect(zhDescriptionAst).not.toBeNull();
    if (zhNameAst && zhDescriptionAst) {
      expect(matchesModQuery(torchmaster, zhNameAst, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(torchmaster, zhDescriptionAst, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(torchmaster, zhDescriptionAst, { locale: "en" })).toBe(false);
    }

    const localizedServer: ServerCatalog = {
      id: "ISG1.3",
      name: "Fallback ISG",
      loader: "Forge",
      mcVersion: "1.16.5",
      port: null,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [torchmaster],
    };
    const serverAst = parseSearchQuery(`Server:"${FIXTURE_ZH_CN_SERVERS.servers["ISG1.3"]}"`);
    expect(serverAst).not.toBeNull();
    if (serverAst) {
      expect(
        matchesModQuery(torchmaster, serverAst, { server: localizedServer, locale: "zh-CN" }),
      ).toBe(true);
      expect(
        extractServerTargetsFromQuery(serverAst, [localizedServer], "zh-CN").map((s) => s.id),
      ).toEqual(["ISG1.3"]);
    }
  });

  it("does not match stale raw mod or server names when locale catalogs resolve them", () => {
    const jei = makeMod({
      id: "jei",
      modId: "jei",
      nameZh: "旧JEI名",
      nameEn: "Just Enough Items",
    });
    const jeiZhName = FIXTURE_ZH_CN_MODS.modNames.jei;
    const queries = {
      staleName: parseSearchQuery("旧JEI名"),
      resolvedZhName: parseSearchQuery(plainFixtureText(jeiZhName)),
      resolvedSecondaryName: parseSearchQuery("Just Enough Items"),
      staleModFacet: parseSearchQuery("Mod:旧JEI名"),
      resolvedModFacet: parseSearchQuery(`Mod:"${jeiZhName}"`),
    };
    for (const ast of Object.values(queries)) expect(ast).not.toBeNull();
    if (
      queries.staleName &&
      queries.resolvedZhName &&
      queries.resolvedSecondaryName &&
      queries.staleModFacet &&
      queries.resolvedModFacet
    ) {
      expect(matchesModQuery(jei, queries.staleName, { locale: "zh-CN" })).toBe(false);
      expect(matchesModQuery(jei, queries.resolvedZhName, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(jei, queries.resolvedSecondaryName, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(jei, queries.staleModFacet, { locale: "zh-CN" })).toBe(false);
      expect(matchesModQuery(jei, queries.resolvedModFacet, { locale: "zh-CN" })).toBe(true);
    }

    const rlcServer: ServerCatalog = {
      id: "RLC",
      name: "Raw RLC",
      loader: "Forge",
      mcVersion: "1.20.1",
      port: null,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [jei],
    };
    const staleServer = parseSearchQuery('Server:"Raw RLC"');
    const resolvedServer = parseSearchQuery(`Server:"${FIXTURE_EN_SERVERS.servers.RLC}"`);
    expect(staleServer).not.toBeNull();
    expect(resolvedServer).not.toBeNull();
    if (staleServer && resolvedServer) {
      expect(matchesModQuery(jei, staleServer, { server: rlcServer, locale: "en" })).toBe(false);
      expect(matchesModQuery(jei, resolvedServer, { server: rlcServer, locale: "en" })).toBe(true);
      expect(extractServerTargetsFromQuery(staleServer, [rlcServer], "en")).toEqual([]);
      expect(
        extractServerTargetsFromQuery(resolvedServer, [rlcServer], "en").map((s) => s.id),
      ).toEqual(["RLC"]);
    }
  });

  it("matches both MCIM translation and fallback English description only when Crowdin lacks zh-CN text", () => {
    const unlocalized = makeMod({
      id: "unlocalized",
      modId: "unlocalized-desc-mod",
      nameEn: "Unlocalized Desc Mod",
      description: "English fallback summary",
      translatedDescription: "机翻中文摘要",
    });
    const mcimAst = parseSearchQuery("机翻中文摘要");
    const enAst = parseSearchQuery("English fallback summary");
    expect(mcimAst).not.toBeNull();
    expect(enAst).not.toBeNull();
    if (mcimAst && enAst) {
      expect(matchesModQuery(unlocalized, mcimAst, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(unlocalized, enAst, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(unlocalized, mcimAst, { locale: "en" })).toBe(false);
    }

    const localized = makeMod({
      id: "jei",
      modId: "jei",
      nameEn: "Just Enough Items",
      description: "Stale English description",
      translatedDescription: "不应匹配的机翻",
    });
    const crowdinAst = parseSearchQuery(plainFixtureText(FIXTURE_ZH_CN_MODS.modDescriptions.jei));
    const staleRawAst = parseSearchQuery("Stale English description");
    const suppressedMcimAst = parseSearchQuery("不应匹配的机翻");
    expect(crowdinAst).not.toBeNull();
    expect(staleRawAst).not.toBeNull();
    expect(suppressedMcimAst).not.toBeNull();
    if (crowdinAst && staleRawAst && suppressedMcimAst) {
      expect(matchesModQuery(localized, crowdinAst, { locale: "zh-CN" })).toBe(true);
      expect(matchesModQuery(localized, staleRawAst, { locale: "zh-CN" })).toBe(false);
      expect(matchesModQuery(localized, suppressedMcimAst, { locale: "zh-CN" })).toBe(false);
    }
  });
});
