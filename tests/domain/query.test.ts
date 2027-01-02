import { describe, expect, it } from "vitest";
import type { ModItem, ServerCatalog } from "../../src/domain/shared/catalogSchema.js";
import { filterAndSortMods, sortMods } from "../../src/domain/modFilter.js";
import {
  resolveCommandCategoryAlias,
  resolveQueryField,
  resolveSideAlias,
  resolveSortDirection,
  resolveSortField,
} from "../../src/domain/query/aliases.js";
import { analyzeQuery, parseQueryPlan } from "../../src/domain/query/analyze.js";
import { autoCloseTrailingQuery, canonicalizeQueryForApply } from "../../src/domain/query/apply.js";
import { formatQueryDiagnostic } from "../../src/domain/query/diagnostics.js";
import { matchesModQuery } from "../../src/domain/query/match.js";
import { findQuerySections } from "../../src/domain/query/sections.js";
import { applyServerFilterToQuery } from "../../src/domain/query/serverScope.js";
import {
  extractServerTargetsFromQuery,
  resolveEffectiveServerPool,
  resolvePinnedServerId,
} from "../../src/domain/query/serverTargets.js";
import { buildSearchFallbacks } from "../../src/domain/shared/searchFallbacks.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_EN_UI,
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
  it("resolves canonical English and ui.json localized field keys and rejects dropped typos/shorthands", () => {
    expect(resolveQueryField("端侧")).toBe("side");
    expect(resolveQueryField("Side")).toBe("side");
    expect(resolveQueryField("Category")).toBe("category");
    expect(resolveQueryField("类别")).toBe("category");
    expect(resolveQueryField("Server")).toBe("server");
    expect(resolveQueryField("服务器")).toBe("server");
    expect(resolveQueryField("Mod")).toBe("mod");
    expect(resolveQueryField("模组")).toBe("mod");
    expect(resolveQueryField("Plugin")).toBe("plugin");
    expect(resolveQueryField("插件")).toBe("plugin");
    expect(resolveQueryField("minecraft")).toBeNull();
    expect(resolveQueryField("端测")).toBeNull();
    expect(resolveQueryField("分类")).toBeNull();
    expect(resolveQueryField("cat")).toBeNull();
    expect(resolveQueryField("srv")).toBeNull();
  });

  it("resolves side and command category aliases from ui.json and rejects dropped synonyms", () => {
    expect(resolveSideAlias("服务端")).toBe("server");
    expect(resolveSideAlias("Server")).toBe("server");
    expect(resolveSideAlias("客户端")).toBe("client");
    expect(resolveSideAlias("Client")).toBe("client");
    expect(resolveSideAlias("未知端侧")).toBe("unknown");
    expect(resolveSideAlias("Unknown")).toBe("unknown");
    expect(resolveSideAlias("Server-side")).toBeNull();
    expect(resolveSideAlias("未知")).toBeNull();
    expect(resolveCommandCategoryAlias("快捷操作")).toBe("actions");
    expect(resolveCommandCategoryAlias("Actions")).toBe("actions");
    expect(resolveCommandCategoryAlias("Sorts")).toBe("sorts");
    expect(resolveCommandCategoryAlias("排序器")).toBe("sorts");
    expect(resolveCommandCategoryAlias("排序")).toBe("sorts");
    expect(resolveCommandCategoryAlias("Filters")).toBe("filters");
    expect(resolveCommandCategoryAlias("筛选器")).toBe("filters");
    expect(resolveCommandCategoryAlias("筛选")).toBe("filters");
    expect(resolveCommandCategoryAlias("过滤器")).toBeNull();
  });
});

describe("strict query grammar parsing and matching", () => {
  it("filters mods with double-quoted server-side aliases", () => {
    for (const q of ['端侧:"服务端"', 'Side:"Server"', 'Server："服务端"']) {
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

  it("evaluates boolean precedence () > NOT > AND > OR and recursive NOT", () => {
    const ast = parseQueryPlan('端侧："服务端" AND Category:"冒险"').filter;
    expect(ast).not.toBeNull();
    const matched = sampleMods.filter((mod) =>
      ast ? matchesModQuery(mod, ast, { server: sampleServers[0] }) : false,
    );
    expect(matched.map((m) => m.id)).toEqual(["twilightforest"]);

    const prec = parseQueryPlan('(Category:"性能优化" OR Plugin:*) AND NOT Side:"Client"').filter;
    expect(prec).not.toBeNull();
    expect(
      sampleMods
        .filter((mod) => (prec ? matchesModQuery(mod, prec) : false))
        .map((m) => m.id)
        .sort(),
    ).toEqual(["essentialsx", "lithium"]);

    const doubleNot = parseQueryPlan('NOT NOT Side:"Server"').filter;
    expect(doubleNot).not.toBeNull();
    expect(
      sampleMods
        .filter((mod) => (doubleNot ? matchesModQuery(mod, doubleNot) : false))
        .map((m) => m.id)
        .sort(),
    ).toEqual(["essentialsx", "lithium", "twilightforest"]);
  });

  it("supports escaped double quotes, literal colons and apostrophes inside quotes, and unquoted wildcards", () => {
    const colonMod = makeMod({
      id: "steamrails",
      nameEn: "Create: Steam 'n' Rails",
      side: "both_required",
    });
    const quoteMod = makeMod({
      id: "quoted",
      nameEn: 'Quote "Test" Mod',
      side: "both_required",
    });
    const ast1 = parseQueryPlan("Mod:\"Create: Steam 'n' Rails\"").filter;
    expect(ast1).not.toBeNull();
    expect(ast1 && matchesModQuery(colonMod, ast1)).toBe(true);

    const ast2 = parseQueryPlan('Mod:"Quote \\"Test\\" Mod"').filter;
    expect(ast2).not.toBeNull();
    expect(ast2 && matchesModQuery(quoteMod, ast2)).toBe(true);

    expect(parseQueryPlan("Mod:*").filter).toMatchObject({
      type: "field",
      field: "mod",
      wildcard: true,
    });
    expect(parseQueryPlan("Plugin:*").filter).toMatchObject({
      type: "field",
      field: "plugin",
      wildcard: true,
    });
    expect(parseQueryPlan("模组:*").filter).toMatchObject({
      type: "field",
      field: "mod",
      wildcard: true,
    });
    expect(parseQueryPlan("插件:*").filter).toMatchObject({
      type: "field",
      field: "plugin",
      wildcard: true,
    });

    const catSpace = parseQueryPlan('Category: "adventure"').filter;
    expect(catSpace).not.toBeNull();
    expect(
      sampleMods.filter((m) => (catSpace ? matchesModQuery(m, catSpace) : false)).map((m) => m.id),
    ).toEqual(["twilightforest"]);

    const modSpace = parseQueryPlan('Mod: "Lithium"').filter;
    expect(modSpace).toMatchObject({ type: "field", field: "mod", value: "Lithium" });
    expect(analyzeQuery("Mod: ", 5).hasHardErrors).toBe(false);
    expect(
      analyzeQuery("Mod: ", 5, { forApply: true }).hardDiagnostics.map((d) => d.code),
    ).toContain("emptyValue");
  });

  it("treats operator-colon triggers as deferred triggers and rejects glued operators/clauses", () => {
    for (const [input, caret] of [
      ["not:ser", 7],
      ["NOT :ser", 8],
      ["Filters:(not:ser)", 16],
      ['Filters:(Side:"Server" and:cat)', 30],
      ['Filters:(Side:"Server"not:cat)', 29],
    ] as const) {
      const analysis = analyzeQuery(input, caret);
      expect(analysis.hasHardErrors, input).toBe(false);
      expect(
        analysis.diagnostics.some((d) => d.code === "unknownFacet"),
        `${input} -> ${JSON.stringify(analysis.diagnostics)}`,
      ).toBe(false);
    }

    const glued = '筛选:(NOT 类别:"食物"AND 端侧:"客户端"OR 类别:"管理")';
    const gluedApplied = analyzeQuery(glued, glued.length, { forApply: true });
    expect(gluedApplied.hasHardErrors).toBe(true);
    expect(gluedApplied.hardDiagnostics.some((d) => d.code === "incompleteExpression")).toBe(true);
    expect(analyzeQuery(glued, 2).hasHardErrors).toBe(true);

    const gluedTyping = '筛选:(NOT 类别:"食物"and)';
    expect(analyzeQuery(gluedTyping, gluedTyping.length - 1).hasHardErrors).toBe(false);

    const gluedClauses = 'Filters:(Server:"A"Side:"B")';
    expect(analyzeQuery(gluedClauses, 2).hasHardErrors).toBe(true);
    expect(analyzeQuery(gluedClauses, gluedClauses.length, { forApply: true }).hasHardErrors).toBe(
      true,
    );

    const gluedMod = 'Filters:(Mod:*AND Side:"Client")';
    expect(analyzeQuery(gluedMod, 2).hasHardErrors).toBe(true);

    const gluedAfterSection = 'Filters:(Server:"A")AND Sorts:(Name:ASC)';
    expect(analyzeQuery(gluedAfterSection, 2).hasHardErrors).toBe(true);

    const gluedNotQuote = 'Filters:(NOT"foo")';
    expect(analyzeQuery(gluedNotQuote, 2).hasHardErrors).toBe(true);
  });

  it("rejects dropped legacy operators, prefix negation, single quotes, unquoted values, and bare text nodes", () => {
    expect(parseQueryPlan("Side:Server").filter).toBeNull();
    expect(parseQueryPlan('-Side:"Client"').filter).toBeNull();
    expect(parseQueryPlan('!Side:"Client"').filter).toBeNull();
    expect(parseQueryPlan("Side:'Server'").filter).toBeNull();
    expect(parseQueryPlan('Category:"冒险" && Side:"Server"').filter).not.toBeNull();
    expect(
      analyzeQuery('Category:"冒险" && Side:"Server"').diagnostics.map((d) => d.code),
    ).toContain("droppedBinaryOperator");
    expect(
      analyzeQuery('Category:"冒险" || Side:"Server"').diagnostics.map((d) => d.code),
    ).toContain("droppedBinaryOperator");
    expect(parseQueryPlan("lithium").filter).toBeNull();
    expect(parseQueryPlan("Filters:(lithium)").filter).toBeNull();
    expect(analyzeQuery("Filters:(lithium)").hardDiagnostics.map((d) => d.code)).toEqual([
      "bareWordInFilter",
    ]);
  });

  it("handles server pool subtraction for negated and mixed Server clauses", () => {
    const negatedOnly = parseQueryPlan('NOT Server:"NCraft"').filter;
    expect(negatedOnly).not.toBeNull();
    if (negatedOnly) {
      expect(resolveEffectiveServerPool(negatedOnly, sampleServers)?.map((s) => s.id)).toEqual([
        "isg",
      ]);
      expect(extractServerTargetsFromQuery(negatedOnly, sampleServers).map((s) => s.id)).toEqual([
        "isg",
      ]);
    }

    const mixed = parseQueryPlan('Server:"Fallback ISG" AND NOT Server:"NCraft"').filter;
    expect(mixed).not.toBeNull();
    if (mixed) {
      expect(extractServerTargetsFromQuery(mixed, sampleServers).map((s) => s.id)).toEqual(["isg"]);
    }

    const union = parseQueryPlan('Server:"Fallback ISG" OR Server:"NCraft"').filter;
    expect(union).not.toBeNull();
    if (union) {
      expect(extractServerTargetsFromQuery(union, sampleServers).map((s) => s.id)).toEqual([
        "isg",
        "ncraft",
      ]);
    }

    const negGroup = parseQueryPlan('NOT (Server:"Fallback ISG" OR Server:"NCraft")').filter;
    expect(negGroup).not.toBeNull();
    if (negGroup) {
      expect(resolveEffectiveServerPool(negGroup, sampleServers)).toEqual([]);
    }

    const sideAliasAst = parseQueryPlan('Server："服务端"').filter;
    expect(sideAliasAst).not.toBeNull();
    if (sideAliasAst) {
      expect(resolveEffectiveServerPool(sideAliasAst, sampleServers)).toBeNull();
      expect(extractServerTargetsFromQuery(sideAliasAst, sampleServers)).toEqual([]);
    }

    const unmatchedAst = parseQueryPlan('Server:"DoesNotExist"').filter;
    expect(unmatchedAst).not.toBeNull();
    if (unmatchedAst) {
      expect(resolveEffectiveServerPool(unmatchedAst, sampleServers)).toEqual([]);
    }

    const partialServers: ServerCatalog[] = [
      { ...sampleServers[0], id: "atm", name: "ATM" },
      { ...sampleServers[1], id: "atm9", name: "ATM 9" },
      {
        ...sampleServers[0],
        id: "other",
        name: "Other",
      },
    ];
    const partialAst = parseQueryPlan('Server:"ATM"').filter;
    expect(partialAst).not.toBeNull();
    if (partialAst) {
      // Exact match takes precedence over partial match.
      expect(resolveEffectiveServerPool(partialAst, partialServers)?.map((s) => s.id)).toEqual([
        "atm",
      ]);
      expect(resolvePinnedServerId(partialAst, partialServers)).toBe("atm");
    }
    const multiPartialAst = parseQueryPlan('Server:"AT"').filter;
    expect(multiPartialAst).not.toBeNull();
    if (multiPartialAst) {
      expect(resolveEffectiveServerPool(multiPartialAst, partialServers)?.map((s) => s.id)).toEqual(
        ["atm", "atm9"],
      );
      expect(resolvePinnedServerId(multiPartialAst, partialServers)).toBeNull();
    }
  });

  it("enforces exact server match priority when allServers is provided to matchesModQuery", () => {
    const srvAtm: ServerCatalog = {
      id: "atm",
      name: "ATM",
      loader: "NeoForge",
      mcVersion: "1.21.1",
      port: null,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [],
    };
    const srvAtm9: ServerCatalog = {
      ...srvAtm,
      id: "atm9",
      name: "ATM 9",
    };
    const mod = makeMod({ id: "jei", nameEn: "JEI" });
    const ast = parseQueryPlan('Server:"ATM"').filter;
    expect(ast).not.toBeNull();
    if (ast) {
      expect(
        matchesModQuery(mod, ast, { server: srvAtm, allServers: [srvAtm, srvAtm9], locale: "en" }),
      ).toBe(true);
      expect(
        matchesModQuery(mod, ast, { server: srvAtm9, allServers: [srvAtm, srvAtm9], locale: "en" }),
      ).toBe(false);
    }
  });

  it("composes server filter clauses with AND and proper parenthesization", () => {
    const isg = sampleServers[0];
    const ncraft = sampleServers[1];
    const quotedServer: ServerCatalog = {
      id: "srv-q",
      name: 'Alpha "One"',
      loader: "Fabric",
      mcVersion: "1.21.1",
      port: null,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [],
    };
    const dupA: ServerCatalog = { ...isg, id: "dup-a", name: "Fallback ISG" };
    const dupB: ServerCatalog = { ...ncraft, id: "dup-b", name: "Fallback ISG" };

    expect(applyServerFilterToQuery("", isg, "en", sampleServers)).toBe(
      'Filters:(Server:"Fallback ISG")',
    );
    expect(applyServerFilterToQuery('Filters:(Mod:"JEI")', ncraft, "en", sampleServers)).toBe(
      'Filters:(Mod:"JEI" AND Server:"NCraft")',
    );
    expect(
      applyServerFilterToQuery(
        'Filters:(Server:"Fallback ISG" OR Server:"NCraft")',
        isg,
        "en",
        sampleServers,
      ),
    ).toBe('Filters:((Server:"Fallback ISG" OR Server:"NCraft") AND Server:"Fallback ISG")');
    expect(
      applyServerFilterToQuery(
        'Filters:((Server:"Fallback ISG" OR Server:"NCraft"))',
        isg,
        "en",
        sampleServers,
      ),
    ).toBe('Filters:((Server:"Fallback ISG" OR Server:"NCraft") AND Server:"Fallback ISG")');
    expect(
      applyServerFilterToQuery('Filters:(NOT Server:"NCraft")', isg, "en", sampleServers),
    ).toBe('Filters:(NOT Server:"NCraft" AND Server:"Fallback ISG")');
    expect(applyServerFilterToQuery("Sorts:(Name:ASC)", isg, "en", sampleServers)).toBe(
      'Filters:(Server:"Fallback ISG") AND Sorts:(Name:ASC)',
    );
    expect(
      applyServerFilterToQuery(
        'Filters:(Mod:"JEI") AND Sorts:(Name:ASC)',
        ncraft,
        "en",
        sampleServers,
      ),
    ).toBe('Filters:(Mod:"JEI" AND Server:"NCraft") AND Sorts:(Name:ASC)');
    expect(
      applyServerFilterToQuery(
        'Server:"Fallback ISG" OR Server:"NCraft"',
        isg,
        "en",
        sampleServers,
      ),
    ).toBe('Filters:((Server:"Fallback ISG" OR Server:"NCraft") AND Server:"Fallback ISG")');
    expect(
      applyServerFilterToQuery('筛选:(模组:"JEI")', { ...isg, id: "ISG1.3" }, "zh-CN", [
        { ...isg, id: "ISG1.3" },
        ncraft,
      ]),
    ).toBe(`筛选:(模组:"JEI" AND 服务器:"${FIXTURE_ZH_CN_SERVERS.servers["ISG1.3"]}")`);
    expect(applyServerFilterToQuery('Filters:(Server:"NCraft")', ncraft, "en", sampleServers)).toBe(
      'Filters:(Server:"NCraft")',
    );
    expect(applyServerFilterToQuery("", quotedServer, "en", [quotedServer])).toBe(
      'Filters:(Server:"Alpha \\"One\\"")',
    );
    expect(applyServerFilterToQuery("", dupA, "en", [dupA, dupB])).toBe('Filters:(Server:"dup-a")');
  });
});

describe("structured diagnostics and tiers", () => {
  it("reports immediate errors even while caret is inside or adjacent", () => {
    const cases: Array<[string, number, string]> = [
      ['-Mod:"Lithium"', 2, "droppedNegationPrefix"],
      ['!Side:"Client"', 1, "droppedNegationPrefix"],
      ['Side:"Server" && Mod:"Lithium"', 15, "droppedBinaryOperator"],
      ['Side:"Server" || Mod:"Lithium"', 15, "droppedBinaryOperator"],
      ["Mod:'Lithium'", 6, "singleQuotedValue"],
      ['Filters:(Foo:"bar")', 10, "unknownFacet"],
      ["Sorts:(Foo:ASC)", 8, "unknownSortField"],
      ["Sorts:(Name:Sideways)", 14, "invalidSortDirection"],
      ['Filters:(Side:"Server"))', 23, "unmatchedCloseParen"],
      ['Filters:(Side:"Server" AND OR Mod:"Lithium")', 28, "incompleteExpression"],
      ['Filters:(AND Side:"Server")', 10, "incompleteExpression"],
      ['Filters:(Mod:"Lithium AND Side:"Client")', 18, "unclosedQuote"],
      ['Filters:(Mod:"Lithium AND Side:Client)', 18, "unclosedQuote"],
      ['Sorts:("foo")', 9, "invalidSortDirection"],
      ["Sorts:((", 7, "invalidSortDirection"],
      ["Sorts:(Name:'ASC')", 14, "singleQuotedValue"],
    ];

    for (const [input, caret, expectedCode] of cases) {
      const analysis = analyzeQuery(input, caret);
      expect(analysis.hasHardErrors, input).toBe(true);
      expect(
        analysis.hardDiagnostics.some((d) => d.code === expectedCode),
        `${input} -> ${JSON.stringify(analysis.hardDiagnostics)}`,
      ).toBe(true);
    }
  });

  it("defers active-at-caret diagnostics and promotes them when caret leaves or on apply", () => {
    const unquoted = "Filters:(Mod:foo)";
    expect(analyzeQuery(unquoted, 14).hasHardErrors).toBe(false);
    expect(analyzeQuery(unquoted, 2).hardDiagnostics.map((d) => d.code)).toContain("unquotedValue");
    expect(
      analyzeQuery(unquoted, 14, { forApply: true }).hardDiagnostics.map((d) => d.code),
    ).toContain("unquotedValue");

    const danglingNot = "Filters:(NOT )";
    expect(analyzeQuery(danglingNot, 13).hasHardErrors).toBe(false);
    expect(
      analyzeQuery(danglingNot, 13, { forApply: true }).hardDiagnostics.map((d) => d.code),
    ).toContain("incompleteExpression");

    const emptyQuoted = 'Filters:(Server:"")';
    expect(analyzeQuery(emptyQuoted, 17).hasHardErrors).toBe(false);
    expect(analyzeQuery(emptyQuoted, 18).hardDiagnostics.map((d) => d.code)).toContain(
      "emptyValue",
    );
    expect(analyzeQuery('Filters:(Server:"" )', 19).hardDiagnostics.map((d) => d.code)).toContain(
      "emptyValue",
    );
    expect(analyzeQuery(emptyQuoted, 3).hardDiagnostics.map((d) => d.code)).toContain("emptyValue");
    expect(
      analyzeQuery(emptyQuoted, 17, { forApply: true }).hardDiagnostics.map((d) => d.code),
    ).toContain("emptyValue");

    const bareWord = "Filters:(lith)";
    expect(analyzeQuery(bareWord, 12).hasHardErrors).toBe(false);
    expect(analyzeQuery(bareWord, 3).hardDiagnostics.map((d) => d.code)).toContain(
      "bareWordInFilter",
    );

    const sortDirPrefix = "Sorts:(Name:as)";
    expect(analyzeQuery(sortDirPrefix, 14).hasHardErrors).toBe(false);
    expect(analyzeQuery(sortDirPrefix, 3).hardDiagnostics.map((d) => d.code)).toContain(
      "invalidSortDirection",
    );
  });

  it("keeps root bare text clean for search mode and formats localized diagnostic messages", () => {
    for (const q of ["create", "not", "theme", "Filters:()", "Sorts:()", "筛选:()", "排序:()"]) {
      expect(analyzeQuery(q, q.length).hasHardErrors, q).toBe(false);
    }

    const analysis = analyzeQuery("Filters:(Foo:\"bar\" && Mod:'x')", 12);
    expect(analysis.primaryError?.code).toBe("unknownFacet");
    expect(analysis.extraErrorCount).toBe(2);
    if (analysis.primaryError) {
      expect(formatQueryDiagnostic(analysis.primaryError, "en")).toBe(
        FIXTURE_EN_UI.palette.errUnknownFacet.replace("{key}", "Foo"),
      );
    }
    expect(analyzeQuery("Filters:(Foo:\"bar\" && Mod:'x')").primaryError?.code).toBe(
      "unknownFacet",
    );
    expect(analyzeQuery("Filters:(Foo:\"bar\" && Mod:'x')", 27).primaryError?.code).toBe(
      "singleQuotedValue",
    );
  });

  it("returns an immutable QueryAnalysis snapshot with single-pass tokens, section refs, and applyQuery", () => {
    const input = 'Filters:(Side:"Server") AND Sorts:(Name:ASC)';
    const analysis = analyzeQuery(input, 0);
    expect(analysis.input).toBe(input);
    expect(analysis.filterSection).toBe(analysis.sections[0]);
    expect(analysis.sortSection).toBe(analysis.sections[1]);
    expect(analysis.applyQuery).toBe(input);
    expect(analysis.tokens.length).toBeGreaterThan(0);
    for (let i = 1; i < analysis.tokens.length; i += 1) {
      expect(analysis.tokens[i].start).toBeGreaterThanOrEqual(analysis.tokens[i - 1].end);
    }
    expect(Object.isFrozen(analysis)).toBe(true);
    expect(Object.isFrozen(analysis.tokens)).toBe(true);
    expect(Object.isFrozen(analysis.sections)).toBe(true);
    expect(Object.isFrozen(analysis.diagnostics)).toBe(true);
    expect(Object.isFrozen(analysis.hardDiagnostics)).toBe(true);
    expect(Object.isFrozen(analysis.plan)).toBe(true);
    expect(Object.isFrozen(analysis.tokens[0])).toBe(true);
    expect(Object.isFrozen(analysis.sections[0])).toBe(true);

    const emptyWrapper = analyzeQuery("筛选:() AND 排序:()");
    expect(emptyWrapper.filterSection?.kind).toBe("filters");
    expect(emptyWrapper.sortSection?.kind).toBe("sorts");
    expect(emptyWrapper.applyQuery).toBe("");

    const unclosed = analyzeQuery('Filters:(Server:"NCraft"', 10);
    expect(unclosed.filterSection?.closed).toBe(false);
    expect(unclosed.sortSection).toBeNull();
    expect(unclosed.applyQuery).toBe('Filters:(Server:"NCraft")');
    expect(unclosed.primaryError).toBeNull();
  });

  it("auto-closes safe trailing quotes and parens and clears empty wrappers on apply", () => {
    expect(autoCloseTrailingQuery('Filters:(Server:"NCraft')).toBe('Filters:(Server:"NCraft")');
    expect(autoCloseTrailingQuery('Filters:(Side:"Server"')).toBe('Filters:(Side:"Server")');
    expect(canonicalizeQueryForApply("Filters:()")).toBe("");
    expect(canonicalizeQueryForApply("筛选:() AND 排序:()")).toBe("");
    expect(canonicalizeQueryForApply('Filters:(Server:"NCraft"')).toBe('Filters:(Server:"NCraft")');
    // Trailing unclosed quotes with literal colons or English words remain auto-closable.
    expect(analyzeQuery('Mod:"Create: Steam', 18).hasHardErrors).toBe(false);
    expect(analyzeQuery('Mod:"Dungeons and Taverns', 25).hasHardErrors).toBe(false);
    expect(analyzeQuery('Filters:(Mod:"Create: Steam', 27).hasHardErrors).toBe(false);
    expect(autoCloseTrailingQuery('Mod:"Create: Steam')).toBe('Mod:"Create: Steam"');
    expect(autoCloseTrailingQuery('Mod:"Dungeons and Taverns')).toBe('Mod:"Dungeons and Taverns"');
  });
});

describe("structured query sections", () => {
  it("reports spans for closed filter and sort sections and ignores single quotes as delimiters", () => {
    const input = 'Filters:(类别:"冒险") Sorts:(名称:升序)';
    const sections = findQuerySections(input);
    expect(sections.map((s) => s.kind)).toEqual(["filters", "sorts"]);
    expect(input.slice(sections[0].contentStart, sections[0].contentEnd)).toBe('类别:"冒险"');
    expect(input.slice(sections[1].contentStart, sections[1].contentEnd)).toBe("名称:升序");

    const apostrophe = "Filters:(Mod:\"Steam 'n' Rails\")";
    expect(findQuerySections(apostrophe)).toHaveLength(1);
    expect(findQuerySections('Mod:"Filters:(x)"')).toEqual([]);
    expect(findQuerySections("(Filters:(x))")).toEqual([]);
  });

  it("accepts full-width colons, spaced headers, and unclosed sections", () => {
    const input = '筛选 ： (类别:"冒险")';
    const sections = findQuerySections(input);
    expect(sections).toHaveLength(1);
    expect(sections[0].kind).toBe("filters");
    expect(input.slice(sections[0].contentStart, sections[0].contentEnd)).toBe('类别:"冒险"');

    const unclosed = 'Filters:(端侧:"服务端"';
    const unclosedSections = findQuerySections(unclosed);
    expect(unclosedSections).toHaveLength(1);
    expect(unclosedSections[0].closed).toBe(false);
    expect(unclosedSections[0].end).toBe(unclosed.length);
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

  it("parses filter and sort sections together with DESC and ui.json localized labels", () => {
    const plan = parseQueryPlan('Filters:(端侧:"服务端") AND Sorts:(名称:升序)');
    expect(plan.sort).toEqual({ field: "name", dir: "asc" });
    expect(matchedIds(plan)).toEqual(["lithium", "twilightforest", "essentialsx"]);

    expect(parseQueryPlan("Sorts:(名称：降序)")).toEqual({
      filter: null,
      sort: { field: "name", dir: "desc" },
    });
    expect(parseQueryPlan("排序:(端侧:升序)").sort).toEqual({ field: "side", dir: "asc" });
    expect(parseQueryPlan("Sorts:(Side:DESC)").sort).toEqual({ field: "side", dir: "desc" });
    expect(parseQueryPlan("排序:(端侧:升)").sort).toBeNull();
  });

  it("treats empty sections as no-op predicates and safely auto-closes trailing omissions", () => {
    expect(parseQueryPlan("Filters:()")).toEqual({ filter: null, sort: null });
    expect(parseQueryPlan("筛选:() AND 排序:()")).toEqual({ filter: null, sort: null });
    expect(matchedIds(parseQueryPlan('Filters:(端侧:"服务端"'))).toEqual([
      "lithium",
      "twilightforest",
      "essentialsx",
    ]);
    expect(parseQueryPlan("Sorts:(名称:升序").sort).toEqual({ field: "name", dir: "asc" });
  });

  it("keeps sort direction lookup strict and applies query sort over toolbar sort", () => {
    expect(resolveSortField("名称")).toBe("name");
    expect(resolveSortField("端侧")).toBe("side");
    expect(resolveSortField("端测")).toBeNull();
    expect(resolveSortField("版本")).toBeNull();
    expect(resolveSortDirection("升序")).toBe("asc");
    expect(resolveSortDirection("降序")).toBe("desc");
    expect(resolveSortDirection("ASC")).toBe("asc");
    expect(resolveSortDirection("DESC")).toBe("desc");
    expect(resolveSortDirection("升")).toBeNull();
    expect(resolveSortDirection("DSC")).toBeNull();
    expect(resolveSortDirection("side")).toBeNull();

    const sideAsc = sortMods(sampleMods, "side", "asc").map((mod) => mod.id);
    const sideDesc = sortMods(sampleMods, "side", "desc").map((mod) => mod.id);
    expect(sideAsc.indexOf("twilightforest")).toBe(0);
    expect(sideDesc.indexOf("twilightforest")).toBe(sideDesc.length - 1);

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
  });
});

describe("localized display name matching", () => {
  it("matches localized mod and server names without matching stale fallbacks", () => {
    const jei = makeMod({
      id: "jei",
      modId: "jei",
      nameZh: "旧JEI名",
      nameEn: "Just Enough Items",
      description: "Stale English description",
      translatedDescription: "不应匹配的机翻",
    });
    const jeiZhName = FIXTURE_ZH_CN_MODS.modNames.jei;
    const staleFacet = parseQueryPlan('Mod:"旧JEI名"').filter;
    const resolvedFacet = parseQueryPlan(`Mod:"${jeiZhName}"`).filter;
    const secondaryFacet = parseQueryPlan('Mod:"Just Enough Items"').filter;
    const crowdinDesc = parseQueryPlan(
      `Mod:"${plainFixtureText(FIXTURE_ZH_CN_MODS.modDescriptions.jei)}"`,
    ).filter;
    const staleDesc = parseQueryPlan('Mod:"Stale English description"').filter;
    expect(staleFacet && matchesModQuery(jei, staleFacet, { locale: "zh-CN" })).toBe(false);
    expect(resolvedFacet && matchesModQuery(jei, resolvedFacet, { locale: "zh-CN" })).toBe(true);
    expect(secondaryFacet && matchesModQuery(jei, secondaryFacet, { locale: "zh-CN" })).toBe(true);
    expect(crowdinDesc && matchesModQuery(jei, crowdinDesc, { locale: "zh-CN" })).toBe(true);
    expect(staleDesc && matchesModQuery(jei, staleDesc, { locale: "zh-CN" })).toBe(false);

    const rlcServer: ServerCatalog = {
      id: "RLC",
      name: "Raw RLC",
      loader: "Forge",
      mcVersion: "1.20.1",
      port: null,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [jei],
    };
    const staleServer = parseQueryPlan('Server:"Raw RLC"').filter;
    const resolvedServer = parseQueryPlan(`Server:"${FIXTURE_EN_SERVERS.servers.RLC}"`).filter;
    const zhServer = parseQueryPlan(`Server:"${FIXTURE_ZH_CN_SERVERS.servers["ISG1.3"]}"`).filter;
    expect(
      staleServer && matchesModQuery(jei, staleServer, { server: rlcServer, locale: "en" }),
    ).toBe(false);
    expect(
      resolvedServer && matchesModQuery(jei, resolvedServer, { server: rlcServer, locale: "en" }),
    ).toBe(true);
    expect(
      zhServer &&
        extractServerTargetsFromQuery(zhServer, [{ ...rlcServer, id: "ISG1.3" }], "zh-CN").map(
          (s) => s.id,
        ),
    ).toEqual(["ISG1.3"]);
  });

  it("matches MCIM translation and English fallback only when Crowdin lacks zh-CN text", () => {
    const unlocalized = makeMod({
      id: "unlocalized",
      modId: "unlocalized-desc-mod",
      nameEn: "Unlocalized Desc Mod",
      description: "English fallback summary",
      translatedDescription: "机翻中文摘要",
    });
    const mcimAst = parseQueryPlan('Mod:"机翻中文摘要"').filter;
    const enAst = parseQueryPlan('Mod:"English fallback summary"').filter;
    expect(mcimAst && matchesModQuery(unlocalized, mcimAst, { locale: "zh-CN" })).toBe(true);
    expect(enAst && matchesModQuery(unlocalized, enAst, { locale: "zh-CN" })).toBe(true);
    expect(mcimAst && matchesModQuery(unlocalized, mcimAst, { locale: "en" })).toBe(false);
  });
});
