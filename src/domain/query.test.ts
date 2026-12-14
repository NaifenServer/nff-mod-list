import { describe, expect, it } from "vitest";
import { buildSearchFallbacks, filterAndSortMods } from "./catalog.js";
import {
  extractServerTargetFromQuery,
  hasStructuredPredicates,
  matchesModQuery,
  parseSearchQuery,
  resolveCommandCategoryAlias,
  resolveQueryField,
  resolveSideAlias,
} from "./query.js";
import type { ModItem, ServerCatalog } from "./schema.js";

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
    nameZh: "JEI物品管理器",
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
    name: "ISG 1.3",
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
    const serverAst = parseSearchQuery('Server:"ISG 1.3" AND Category:冒险');
    expect(serverAst).not.toBeNull();
    if (serverAst) {
      expect(extractServerTargetFromQuery(serverAst, sampleServers)?.id).toBe("isg");
    }

    const sideAliasAst = parseSearchQuery("Server：服务端");
    expect(sideAliasAst).not.toBeNull();
    if (sideAliasAst) {
      expect(extractServerTargetFromQuery(sideAliasAst, sampleServers)).toBeNull();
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
