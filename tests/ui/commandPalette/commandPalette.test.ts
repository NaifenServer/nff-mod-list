import { describe, expect, it, vi } from "vitest";
import type { ModItem, ServerCatalog } from "../../../src/domain/catalogSchema.js";
import type { Locale } from "../../../src/domain/locale.js";
import { buildSearchFallbacks } from "../../../src/domain/searchFallbacks.js";
import {
  handleOperatorAutoCapOnSpace,
  handleQuoteOvertype,
} from "../../../src/ui/commandPalette/editor.js";
import { getPaletteKeyHints, serializeKeyHints } from "../../../src/ui/commandPalette/keyHints.js";
import { buildPaletteModel } from "../../../src/ui/commandPalette/model.js";
import { applyTabCompletion, runPaletteOp } from "../../../src/ui/commandPalette/operations.js";
import type { PaletteContextInput, PaletteOpHost } from "../../../src/ui/commandPalette/types.js";
import { formatQuotedValue } from "../../../src/ui/query/text.js";
import {
  isAtDeletableUnitBoundary,
  structuredUnitDelete,
} from "../../../src/ui/query/unitDelete.js";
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

function makeContext(
  inputValue: string,
  locale: Locale = "en",
  caret = inputValue.length,
): PaletteContextInput {
  const ui = locale === "zh-CN" ? ZH_UI : EN_UI;
  return {
    inputValue,
    caret,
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

describe("formatQuotedValue, quote overtype, and operator auto-cap", () => {
  it("escapes backslashes and double quotes and wraps values", () => {
    expect(formatQuotedValue("NCraft")).toBe('"NCraft"');
    expect(formatQuotedValue('Quote "A" \\ B')).toBe('"Quote \\"A\\" \\\\ B"');
    expect(formatQuotedValue("Create: Steam 'n' Rails")).toBe("\"Create: Steam 'n' Rails\"");
  });

  it("overtypes closing quotes when caret sits immediately before closing quote", () => {
    expect(handleQuoteOvertype('Filters:(Mod:"lib")', 17, 17)).toEqual({
      nextInput: 'Filters:(Mod:"lib")',
      caret: 18,
    });
    expect(handleQuoteOvertype('Filters:(Mod:"lib")', 18, 18)).toBeNull();
    expect(handleQuoteOvertype('Filters:(Mod:"lib")', 16, 17)).toBeNull();
  });

  it("auto-capitalizes lowercase boolean operators on Space", () => {
    expect(handleOperatorAutoCapOnSpace("Filters:(not", 12)).toEqual({
      nextInput: "Filters:(NOT ",
      caret: 13,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server" and', 26)).toEqual({
      nextInput: 'Filters:(Side:"Server" AND ',
      caret: 27,
    });
    expect(handleOperatorAutoCapOnSpace("not", 3)).toEqual({
      nextInput: "NOT ",
      caret: 4,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server"and', 25)).toEqual({
      nextInput: 'Filters:(Side:"Server" AND ',
      caret: 27,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server"AND', 25)).toEqual({
      nextInput: 'Filters:(Side:"Server" AND ',
      caret: 27,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server"or', 24)).toEqual({
      nextInput: 'Filters:(Side:"Server" OR ',
      caret: 26,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server"not', 25)).toEqual({
      nextInput: 'Filters:(Side:"Server" AND NOT ',
      caret: 31,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server" NOT', 26)).toEqual({
      nextInput: 'Filters:(Side:"Server" AND NOT ',
      caret: 31,
    });
    expect(handleOperatorAutoCapOnSpace("Filters:(Mod:*and", 17)).toEqual({
      nextInput: "Filters:(Mod:* AND ",
      caret: 19,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Server:"A")and', 23)).toEqual({
      nextInput: 'Filters:(Server:"A") AND ',
      caret: 25,
    });
    expect(handleOperatorAutoCapOnSpace('Filters:(Side:"Server" AND', 26)).toBeNull();
    expect(handleOperatorAutoCapOnSpace("Filters:(note", 13)).toBeNull();
  });

  it("handles operator-colon triggers, root NOT facets, spaced colons, and zh-CN multi-step chaining", () => {
    for (const [input, caret, expected] of [
      ["not:ser", 7, `Filters:(NOT ${EN_UI.palette.facetServer}:"")`],
      ["NOT :ser", 8, `Filters:(NOT ${EN_UI.palette.facetServer}:"")`],
      ["Filters:(not:ser)", 16, `Filters:(NOT ${EN_UI.palette.facetServer}:"")`],
      [
        'Filters:(Side:"Server"not:cat)',
        29,
        `Filters:(Side:"Server" AND NOT ${EN_UI.palette.facetCategory}:"")`,
      ],
      [
        'Filters:(Side:"Server"and:cat)',
        29,
        `Filters:(Side:"Server" AND ${EN_UI.palette.facetCategory}:"")`,
      ],
      [
        'Filters:(Side:"Server"or:cat)',
        28,
        `Filters:(Side:"Server" OR ${EN_UI.palette.facetCategory}:"")`,
      ],
    ] as const) {
      const m = buildPaletteModel(makeContext(input, "en", caret));
      expect(m.hasHardErrors, input).toBe(false);
      const firstFacet = m.items.find((i) => i.kind === "filter-facet");
      expect(firstFacet?.fillValue, input).toBe(expected);
    }

    // Root "NOT ", "NOT ser", "NOT (" show Filter Facets (excluding Sorts).
    const rootNot = buildPaletteModel(makeContext("NOT ", "en"));
    expect(rootNot.groups.map((g) => g.id)).toEqual(["filters"]);
    expect(rootNot.items.find((i) => i.id === "facet:server")?.fillValue).toBe(
      `Filters:(NOT ${EN_UI.palette.facetServer}:"")`,
    );
    const rootNotParen = buildPaletteModel(makeContext("NOT (", "en"));
    expect(rootNotParen.groups.map((g) => g.id)).toEqual(["filters"]);
    expect(rootNotParen.items.find((i) => i.id === "facet:server")?.fillValue).toBe(
      `Filters:(NOT (${EN_UI.palette.facetServer}:""))`,
    );

    // Space after colon opens pickers cleanly.
    expect(buildPaletteModel(makeContext('Mod: "lit', "en")).mode).toBe("filter-values");
    expect(buildPaletteModel(makeContext("Mod: lit", "en")).mode).toBe("filter-values");
    expect(buildPaletteModel(makeContext("Sorts:(Name: as)", "en", 15)).mode).toBe("sorts");

    // operatorTabFill for and/or/not right after completed clause.
    const gluedAnd = buildPaletteModel(
      makeContext('Filters:(Side:"Server"and)', "en", 'Filters:(Side:"Server"and'.length),
    );
    expect(gluedAnd.operatorTabFill).toEqual({
      nextInput: 'Filters:(Side:"Server" AND )',
      caret: 'Filters:(Side:"Server" AND '.length,
    });

    // Multi-step zh-CN chaining keeps single spaces around NOT / AND / OR.
    const step1Input = '筛选:(NOT 类别:"食物"and:端)';
    const step1 = buildPaletteModel(makeContext(step1Input, "zh-CN", step1Input.length - 1));
    expect(step1.items.find((i) => i.id === "facet:side")?.fillValue).toBe(
      `筛选:(NOT 类别:"食物" AND ${ZH_UI.sidebar.side}:"")`,
    );
    const step2Input = '筛选:(NOT 类别:"食物"AND 端侧:"客户端"or:类)';
    const step2 = buildPaletteModel(makeContext(step2Input, "zh-CN", step2Input.length - 1));
    expect(step2.items.find((i) => i.id === "facet:category")?.fillValue).toBe(
      `筛选:(NOT 类别:"食物" AND 端侧:"客户端" OR ${ZH_UI.palette.facetCategory}:"")`,
    );

    // Mid-query facet insertion before another clause inserts a separating space.
    const mid = buildPaletteModel(
      makeContext(
        'Filters:(Server:"A" :catSide:"Client")',
        "en",
        'Filters:(Server:"A" :cat'.length,
      ),
    );
    expect(mid.items.find((i) => i.id === "facet:category")?.fillValue).toBe(
      `Filters:(Server:"A" AND ${EN_UI.palette.facetCategory}:"" Side:"Client")`,
    );
  });
});

describe("buildPaletteModel root, localized wrappers, and colon triggers", () => {
  it("keeps Actions -> Sorts -> Filters order on empty root and Filters -> Sorts on explicit ':'", () => {
    const emptyEn = buildPaletteModel(makeContext("", "en"));
    expect(emptyEn.mode).toBe("root");
    expect(emptyEn.groups.map((g) => g.id)).toEqual(["actions", "sorts", "filters"]);

    const colonEn = buildPaletteModel(makeContext(":", "en"));
    expect(colonEn.mode).toBe("root");
    expect(colonEn.groups.map((g) => g.id)).toEqual(["filters", "sorts"]);

    const serverFacetEn = colonEn.items.find((i) => i.id === "facet:server");
    const expectedServerFill = `Filters:(${EN_UI.palette.facetServer}:"")`;
    expect(serverFacetEn?.fillValue).toBe(expectedServerFill);
    expect(serverFacetEn?.fillCaret).toBe(expectedServerFill.length - 2);
    expect(serverFacetEn?.execute).toEqual({
      type: "fill",
      nextInput: expectedServerFill,
      caret: expectedServerFill.length - 2,
    });

    const colonZh = buildPaletteModel(makeContext(":", "zh-CN"));
    expect(colonZh.groups.map((g) => g.id)).toEqual(["filters", "sorts"]);
    const serverFacetZh = colonZh.items.find((i) => i.id === "facet:server");
    const expectedServerFillZh = `筛选:(${ZH_UI.palette.facetServer}:"")`;
    expect(serverFacetZh?.fillValue).toBe(expectedServerFillZh);
    expect(serverFacetZh?.fillCaret).toBe(expectedServerFillZh.length - 2);

    const sortNameZh = colonZh.items.find((i) => i.id === "sort:name");
    const expectedSortFillZh = `排序:(${ZH_UI.toolbar.sortName}:)`;
    expect(sortNameZh?.fillValue).toBe(expectedSortFillZh);
    expect(sortNameZh?.fillCaret).toBe(expectedSortFillZh.length - 1);
  });

  it("omits Sorts after NOT and keeps Sorts first inside Sorts:(...)", () => {
    const afterNot = buildPaletteModel(makeContext("not:", "en"));
    expect(afterNot.groups.map((g) => g.id)).toEqual(["filters"]);
    const serverFacet = afterNot.items.find((i) => i.id === "facet:server");
    const expectedNot = `Filters:(NOT ${EN_UI.palette.facetServer}:"")`;
    expect(serverFacet?.fillValue).toBe(expectedNot);
    expect(serverFacet?.fillCaret).toBe(expectedNot.length - 2);

    const inSorts = buildPaletteModel(makeContext("Sorts:(Name:ASC:)", "en", 16));
    expect(inSorts.groups.map((g) => g.id)).toEqual(["sorts", "filters"]);

    const inSortsZh = buildPaletteModel(makeContext("排序:(名称:升序:)", "zh-CN", 10));
    expect(inSortsZh.groups.map((g) => g.id)).toEqual(["sorts", "filters"]);
  });

  it("treats ':' inside double quotes as literal and keeps Side: scoped by context", () => {
    const inQuotes = buildPaletteModel(makeContext('Mod:"Create:', "en"));
    expect(inQuotes.mode).toBe("filter-values");
    expect(inQuotes.activeFacet).toBe("mod");

    expect(buildPaletteModel(makeContext("Side:", "en")).groups.map((g) => g.id)).toEqual([
      "filter-values",
    ]);
    expect(
      buildPaletteModel(makeContext("Sorts:(Side:)", "en", "Sorts:(Side:".length)).groups.map(
        (g) => g.id,
      ),
    ).toEqual(["sort-directions"]);
  });
});

describe("cursor-local editing, auto-quotes, smart connectors, and Query Variants", () => {
  it("preserves existing section wrapper token across locale changes and never regroups earlier clauses", () => {
    const existing = 'Filters:(NOT (Server:"NCraft") AND Side:"Client")';
    const editInput = 'Filters:(NOT (Server:"NCraft" :ser) AND Side:"Client")';
    const caret = 'Filters:(NOT (Server:"NCraft" :ser'.length;
    const model = buildPaletteModel(makeContext(editInput, "zh-CN", caret));
    const srv = model.items.find((i) => i.id === "facet:server");
    expect(srv?.fillValue).toContain("Filters:(");
    expect(srv?.fillValue).not.toContain("筛选:(");
    expect(srv?.fillValue).toContain('AND Side:"Client")');
    expect(existing.length).toBeGreaterThan(0);
  });

  it("locally parenthesizes positive same-field Server: appends with OR and leaves other clauses untouched", () => {
    const input = 'Filters:(Server:"ISG 1.3" Server:"")';
    const caret = 'Filters:(Server:"ISG 1.3" Server:"'.length;
    const model = buildPaletteModel(makeContext(input, "en", caret));
    const ncraft = model.items.find((i) => i.id === "value:server:ncraft");
    expect(ncraft?.fillValue).toBe('Filters:((Server:"ISG 1.3" OR Server:"NCraft"))');
    expect(ncraft?.fillCaret).toBe('Filters:((Server:"ISG 1.3" OR Server:"NCraft"'.length);
    const afterNcraft = buildPaletteModel(
      makeContext(ncraft?.fillValue ?? "", "en", ncraft?.fillCaret ?? 0),
    );
    expect(afterNcraft.variantRing).toBeNull();
    // Enter/click applies and closes on facet values.
    expect(ncraft?.execute.type).toBe("apply-query");
  });

  it("replaces empty quotes with unquoted * wildcard for Mod:* and Plugin:*", () => {
    const input = 'Filters:(Mod:"")';
    const caret = 'Filters:(Mod:"'.length;
    const model = buildPaletteModel(makeContext(input, "en", caret));
    const allMods = model.items.find((i) => i.id === "value:mod:all");
    expect(allMods?.fillValue).toBe("Filters:(Mod:*)");
    expect(allMods?.fillCaret).toBe("Filters:(Mod:*".length);
    expect(allMods?.execute).toEqual({
      type: "apply-query",
      query: "Filters:(Mod:*)",
    });
  });

  it("activates Query Variants ring on post-NOT same-field (3), post-NOT cross-field (4), and multi-valued same-field (2)", () => {
    // Post-NOT same-field (3 variants)
    const sameNotInput = 'Filters:(NOT Server:"NCraft" Server:"")';
    const sameNotCaret = 'Filters:(NOT Server:"NCraft" Server:"'.length;
    const sameNotModel = buildPaletteModel(makeContext(sameNotInput, "en", sameNotCaret));
    const isgItem = sameNotModel.items.find((i) => i.id === "value:server:isg");
    const sameRing = buildPaletteModel(
      makeContext(isgItem?.fillValue ?? "", "en", isgItem?.fillCaret ?? 0),
    ).variantRing;
    expect(sameRing?.variants).toHaveLength(3);
    expect(sameRing?.variants.map((v) => v.formula.map((t) => t.text).join(" "))).toEqual([
      "NOT A AND B",
      "NOT ( A OR B )",
      "NOT A OR B",
    ]);

    // Post-NOT cross-field (4 variants)
    const crossNotInput = 'Filters:(NOT Server:"NCraft" Side:"")';
    const crossNotCaret = 'Filters:(NOT Server:"NCraft" Side:"'.length;
    const crossNotModel = buildPaletteModel(makeContext(crossNotInput, "en", crossNotCaret));
    const serverSideItem = crossNotModel.items.find((i) => i.id === "value:side:server");
    const crossRing = buildPaletteModel(
      makeContext(serverSideItem?.fillValue ?? "", "en", serverSideItem?.fillCaret ?? 0),
    ).variantRing;
    expect(crossRing?.variants).toHaveLength(4);
    expect(crossRing?.variants.map((v) => v.formula.map((t) => t.text).join(" "))).toEqual([
      "NOT A AND B",
      "NOT ( A AND B )",
      "NOT ( A OR B )",
      "NOT A OR B",
    ]);

    // Positive multi-valued same-field (2 variants)
    const multiInput = 'Filters:(Category:"Adventure" Category:"")';
    const multiCaret = 'Filters:(Category:"Adventure" Category:"'.length;
    const multiModel = buildPaletteModel(makeContext(multiInput, "en", multiCaret));
    const optItem = multiModel.items.find(
      (i) => i.id === `value:category:${EN_UI.category.optimization}`,
    );
    const multiRing = buildPaletteModel(
      makeContext(optItem?.fillValue ?? "", "en", optItem?.fillCaret ?? 0),
    ).variantRing;
    expect(multiRing?.variants).toHaveLength(2);
    expect(multiRing?.variants.map((v) => v.formula.map((t) => t.text).join(" "))).toEqual([
      "A AND B",
      "A OR B",
    ]);
  });

  it("re-prompts Query Variants reversibly when the caret returns inside any eligible variant block", () => {
    // 1. Cross-field NOT (...) block in zh-CN surrounded by Server:"..." AND ...
    const zhQuery = '筛选:(服务器:"NCraft" AND NOT (端侧:"客户端" OR 类别:"科技"))';
    const notIdx = zhQuery.indexOf("NOT");
    const orIdx = zhQuery.indexOf("OR");
    const openIdx = zhQuery.indexOf("(", notIdx);
    const blockEnd = zhQuery.indexOf('类别:"科技")') + '类别:"科技")'.length;

    for (const pos of [notIdx, notIdx + 1, openIdx, orIdx, orIdx + 1, blockEnd]) {
      const m = buildPaletteModel(makeContext(zhQuery, "zh-CN", pos));
      expect(m.mode).toBe("query");
      expect(m.variantRing?.variants).toHaveLength(4);
      expect(m.variantRing?.activeIdx).toBe(2);
      expect(m.variantRing?.variants[2]?.id).toBe("variant:not-or-group");
    }

    // Round-trip reversibility through all 4 variants preserves surrounding Server clause.
    const initial = buildPaletteModel(makeContext(zhQuery, "zh-CN", orIdx));
    const allVariants = initial.variantRing?.variants ?? [];
    expect(allVariants.map((v) => v.query)).toEqual([
      '筛选:(服务器:"NCraft" AND NOT 端侧:"客户端" AND 类别:"科技")',
      '筛选:(服务器:"NCraft" AND NOT (端侧:"客户端" AND 类别:"科技"))',
      '筛选:(服务器:"NCraft" AND NOT (端侧:"客户端" OR 类别:"科技"))',
      '筛选:(服务器:"NCraft" AND NOT 端侧:"客户端" OR 类别:"科技")',
    ]);
    allVariants.forEach((variant, idx) => {
      const revisited = buildPaletteModel(makeContext(variant.query, "zh-CN", variant.caret));
      expect(revisited.mode).toBe("query");
      expect(revisited.variantRing?.activeIdx).toBe(idx);
      expect(revisited.variantRing?.variants[idx]?.id).toBe(variant.id);
      expect(revisited.variantRing?.variants[2]?.query).toBe(zhQuery);
    });

    // Caret strictly inside quotes still opens value picker rather than variants.
    const insideQuotes = buildPaletteModel(
      makeContext(zhQuery, "zh-CN", zhQuery.indexOf("科技") + 1),
    );
    expect(insideQuotes.mode).toBe("filter-values");
    expect(insideQuotes.variantRing).toBeNull();

    // Caret between `:` and `"` on an already-quoted clause keeps variant ring instead of unquoted picker.
    const beforeQuote = buildPaletteModel(makeContext(zhQuery, "zh-CN", zhQuery.indexOf('"科技"')));
    expect(beforeQuote.mode).toBe("query");
    expect(beforeQuote.variantRing?.activeIdx).toBe(2);

    // Caret outside the block (before block, after trailing space, after outer ')') clears ring.
    expect(
      buildPaletteModel(makeContext(zhQuery, "zh-CN", zhQuery.indexOf("服务器"))).variantRing,
    ).toBeNull();
    expect(buildPaletteModel(makeContext(zhQuery, "zh-CN", zhQuery.length)).variantRing).toBeNull();
    const withTrailingSpace = '筛选:(服务器:"NCraft" AND NOT (端侧:"客户端" OR 类别:"科技") )';
    expect(
      buildPaletteModel(makeContext(withTrailingSpace, "zh-CN", withTrailingSpace.length - 1))
        .variantRing,
    ).toBeNull();

    // Explicit `:` trigger right after the block opens command menu instead of variants.
    const colonAfterBlock = '筛选:(服务器:"NCraft" AND NOT (端侧:"客户端" OR 类别:"科技"):)';
    const colonModel = buildPaletteModel(
      makeContext(colonAfterBlock, "zh-CN", colonAfterBlock.length - 1),
    );
    expect(colonModel.mode).toBe("root");
    expect(colonModel.groups.map((g) => g.id)).toContain("filters");
    expect(colonModel.variantRing).toBeNull();

    // 2. Same-field NOT block (flat OR and grouped OR) -> 3 variants and round-trip reversible.
    const sameNotFlat = 'Filters:(NOT Server:"NCraft" OR Server:"ISG 1.3")';
    const sameNotFlatM = buildPaletteModel(
      makeContext(sameNotFlat, "en", sameNotFlat.indexOf("OR")),
    );
    expect(sameNotFlatM.variantRing?.variants).toHaveLength(3);
    expect(sameNotFlatM.variantRing?.activeIdx).toBe(2);
    expect(sameNotFlatM.variantRing?.variants[0]?.query).toBe(
      'Filters:(NOT Server:"NCraft" AND Server:"ISG 1.3")',
    );
    const sameNotGrouped = sameNotFlatM.variantRing?.variants[1];
    expect(sameNotGrouped).toBeDefined();
    if (!sameNotGrouped) return;
    const sameNotGroupedM = buildPaletteModel(
      makeContext(sameNotGrouped.query, "en", sameNotGrouped.caret),
    );
    expect(sameNotGroupedM.variantRing?.variants).toHaveLength(3);
    expect(sameNotGroupedM.variantRing?.activeIdx).toBe(1);
    expect(sameNotGroupedM.variantRing?.variants[2]?.query).toBe(sameNotFlat);

    // 3. Positive multi-valued same-field block (non-Server) -> 2 variants and reversible.
    const posSame = 'Filters:(Category:"Adventure" OR Category:"Optimization")';
    const posSameM = buildPaletteModel(makeContext(posSame, "en", posSame.indexOf("OR")));
    expect(posSameM.variantRing?.variants).toHaveLength(2);
    expect(posSameM.variantRing?.activeIdx).toBe(1);
    const switchedToAnd = posSameM.variantRing?.variants[0];
    expect(switchedToAnd).toBeDefined();
    if (!switchedToAnd) return;
    expect(switchedToAnd.query).toBe('Filters:(Category:"Adventure" AND Category:"Optimization")');
    expect(
      buildPaletteModel(makeContext(switchedToAnd.query, "en", switchedToAnd.caret)).variantRing
        ?.activeIdx,
    ).toBe(0);

    // 4. Non-variant guards return null.
    const nonVariantCases: Array<[string, string]> = [
      ['Filters:(Side:"Client" AND Category:"Adventure")', "AND"],
      ['Filters:((Server:"ISG 1.3" OR Server:"NCraft"))', "OR"],
      ['Filters:(NOT Side:"Client" AND NOT Category:"Adventure")', "AND"],
      [
        'Filters:(NOT (Side:"Client" OR Category:"Adventure" OR Category:"Optimization"))',
        'OR Category:"Optimization"',
      ],
    ];
    for (const [q, marker] of nonVariantCases) {
      expect(buildPaletteModel(makeContext(q, "en", q.indexOf(marker))).variantRing).toBeNull();
    }

    // 5. Overlapping 3-clause same-field chain picks the pair nearest the caret's operator.
    const chain = 'Filters:(Category:"Adventure" AND Category:"Optimization" AND Category:"Magic")';
    const firstAnd = chain.indexOf("AND");
    const secondAnd = chain.indexOf("AND", firstAnd + 3);
    const firstRing = buildPaletteModel(makeContext(chain, "en", firstAnd)).variantRing;
    expect(firstRing?.variants[1]?.query).toBe(
      'Filters:(Category:"Adventure" OR Category:"Optimization" AND Category:"Magic")',
    );
    const secondRing = buildPaletteModel(makeContext(chain, "en", secondAnd)).variantRing;
    expect(secondRing?.variants[1]?.query).toBe(
      'Filters:(Category:"Adventure" AND Category:"Optimization" OR Category:"Magic")',
    );
  });

  it("re-opens value picker inside existing completed quotes and replaces only that value span", () => {
    const input = 'Filters:(Server:"NCra" AND Side:"Client")';
    const caret = 'Filters:(Server:"NCra'.length;
    const model = buildPaletteModel(makeContext(input, "en", caret));
    expect(model.mode).toBe("filter-values");
    expect(model.activeFacet).toBe("server");
    const ncraft = model.items.find((i) => i.id === "value:server:ncraft");
    expect(ncraft?.fillValue).toBe('Filters:(Server:"NCraft" AND Side:"Client")');
    expect(ncraft?.fillCaret).toBe('Filters:(Server:"NCraft"'.length);
  });

  it("replaces sort clause rather than appending AND on single-sort replacement", () => {
    const input = "Sorts:(Name:ASC)";
    const model = buildPaletteModel(
      makeContext("Sorts:(Name:ASC Side:)", "en", "Sorts:(Name:ASC Side:".length),
    );
    const desc = model.items.find((i) => i.id === "sort-dir:side:desc");
    expect(desc?.fillValue).toBe(`Sorts:(Side:${EN_UI.palette.sortDesc})`);
    expect(desc?.execute).toEqual({
      type: "apply-query",
      query: `Sorts:(Side:${EN_UI.palette.sortDesc})`,
    });
    expect(input.length).toBeGreaterThan(0);
  });

  it("handles zero-match recovery inside quotes and unquoted Facet:text without synthetic dropdown rows", () => {
    const inQuotes = buildPaletteModel(
      makeContext('Filters:(Mod:"customlib")', "en", 'Filters:(Mod:"customlib'.length),
    );
    expect(inQuotes.mode).toBe("filter-values");
    expect(inQuotes.items).toHaveLength(0);
    expect(inQuotes.zeroMatchAction).toEqual({
      kind: "exit-quotes",
      tabFill: {
        nextInput: 'Filters:(Mod:"customlib")',
        caret: 'Filters:(Mod:"customlib"'.length,
      },
      enterApply: 'Filters:(Mod:"customlib")',
    });

    const unquoted = buildPaletteModel(makeContext("Mod:customlib", "en"));
    expect(unquoted.mode).toBe("filter-values");
    expect(unquoted.items).toHaveLength(0);
    expect(unquoted.zeroMatchAction).toEqual({
      kind: "auto-quote",
      tabFill: {
        nextInput: 'Filters:(Mod:"customlib")',
        caret: 'Filters:(Mod:"customlib"'.length,
      },
      enterApply: 'Filters:(Mod:"customlib")',
    });
  });

  it("scopes Mod suggestions by subtracting negated Server clauses", () => {
    const model = buildPaletteModel(
      makeContext(
        'Filters:(NOT Server:"NCraft" AND Mod:"")',
        "en",
        'Filters:(NOT Server:"NCraft" AND Mod:"'.length,
      ),
    );
    expect(model.mode).toBe("filter-values");
    expect(model.items.some((i) => i.id === "mod:twilight")).toBe(true);

    const excludeIsg = buildPaletteModel(
      makeContext(
        'Filters:(NOT Server:"ISG 1.3" AND Mod:"")',
        "en",
        'Filters:(NOT Server:"ISG 1.3" AND Mod:"'.length,
      ),
    );
    expect(excludeIsg.items.some((i) => i.id === "mod:lithium")).toBe(true);
    expect(excludeIsg.items.some((i) => i.id === "mod:twilight")).toBe(false);
  });
});

describe("root bare-text search mode and not<Tab> disambiguation", () => {
  it("appends fallback Mod filter row at bottom and promotes it when nothing else matches", () => {
    const matched = buildPaletteModel(makeContext("lithium", "en"));
    expect(matched.mode).toBe("search");
    const last = matched.items[matched.items.length - 1];
    expect(last?.id).toBe("filter-fallback");
    expect(last?.primaryText).toBe(
      fillTemplate(EN_UI.palette.filterByModFallback, { text: "lithium" }),
    );
    expect(last?.execute).toEqual({
      type: "apply-query",
      query: `Filters:(${EN_UI.export.kindMod}:"lithium")`,
    });

    const modRow = matched.items.find((i) => i.id === "mod:lithium");
    expect(modRow?.fillRule).toBe("query");
    expect(modRow?.fillValue).toBe(`Filters:(${EN_UI.export.kindMod}:"Lithium")`);
    expect(modRow?.execute.type).toBe("open-mod");

    const unmatched = buildPaletteModel(makeContext("zzzznotfound", "zh-CN"));
    expect(unmatched.items).toHaveLength(1);
    expect(unmatched.items[0]?.id).toBe("filter-fallback");
    expect(unmatched.items[0]?.primaryText).toBe(
      fillTemplate(ZH_UI.palette.filterByModFallback, { text: "zzzznotfound" }),
    );
  });

  it('flags unmatched root `not` for NOT auto-capitalization while Enter still applies Mod:"not"', () => {
    const unmatchedNot = buildPaletteModel(makeContext("not", "en"));
    expect(unmatchedNot.operatorTabFill).toEqual({ nextInput: "NOT ", caret: 4 });
    expect(unmatchedNot.items[0]?.id).toBe("filter-fallback");
    expect(unmatchedNot.items[0]?.execute).toEqual({
      type: "apply-query",
      query: `Filters:(${EN_UI.export.kindMod}:"not")`,
    });

    const ctxWithNotMod = makeContext("not", "en");
    ctxWithNotMod.servers = [
      {
        ...sampleServers[0],
        mods: [makeMod({ id: "nei", nameEn: "Not Enough Items" })],
      },
    ];
    ctxWithNotMod.activeServer = ctxWithNotMod.servers[0];
    const matchedNot = buildPaletteModel(ctxWithNotMod);
    expect(matchedNot.operatorTabFill).toBeNull();
    expect(matchedNot.items[0]?.id).toBe("mod:nei");
  });
});

describe("structuredUnitDelete (Ctrl/Option+Backspace)", () => {
  it("deletes completed value back to empty quotes, then removes prefix, then collapses wrapper", () => {
    const step1 = structuredUnitDelete('Filters:(Server:"NCraft")', 24, 24);
    expect(step1).toEqual({
      nextInput: 'Filters:(Server:"")',
      caret: 17,
      isUnitDelete: true,
    });

    const step2 = structuredUnitDelete(step1.nextInput, step1.caret, step1.caret);
    expect(step2).toEqual({
      nextInput: "",
      caret: 0,
      isUnitDelete: true,
    });
  });

  it("preserves preceding NOT, unwraps redundant Server parens, and removes sort directions/sections", () => {
    const preserveNot = structuredUnitDelete('Filters:(NOT Server:"")', 21, 21);
    expect(preserveNot).toEqual({
      nextInput: "Filters:(NOT )",
      caret: 13,
      isUnitDelete: true,
    });

    const removeNot = structuredUnitDelete(
      preserveNot.nextInput,
      preserveNot.caret,
      preserveNot.caret,
    );
    expect(removeNot).toEqual({
      nextInput: "",
      caret: 0,
      isUnitDelete: true,
    });

    const unwrapPair = structuredUnitDelete('Filters:((Server:"A" OR Server:""))', 32, 32);
    expect(unwrapPair).toEqual({
      nextInput: 'Filters:(Server:"A")',
      caret: 19,
      isUnitDelete: true,
    });

    const sortDir = structuredUnitDelete("Sorts:(Name:ASC)", 15, 15);
    expect(sortDir).toEqual({
      nextInput: "Sorts:(Name:)",
      caret: 12,
      isUnitDelete: true,
    });

    const section = structuredUnitDelete('Filters:(Side:"Server") AND Sorts:(Name:ASC)', 44, 44);
    expect(section).toEqual({
      nextInput: 'Filters:(Side:"Server")',
      caret: 23,
      isUnitDelete: true,
    });

    const wildcard = structuredUnitDelete("Filters:(Mod:*)", 14, 14);
    expect(wildcard).toEqual({
      nextInput: 'Filters:(Mod:"")',
      caret: 14,
      isUnitDelete: true,
    });

    // Empty section remaining when other section exists focuses remaining section inner end.
    const collapseOther = structuredUnitDelete('Filters:(Server:"") AND Sorts:(Name:ASC)', 17, 17);
    expect(collapseOther).toEqual({
      nextInput: "Sorts:(Name:ASC)",
      caret: 15,
      isUnitDelete: true,
    });
  });

  it("falls back to normal word delete inside non-empty quotes and reports unit-delete boundary", () => {
    const insideQuotes = 'Filters:(Mod:"not enough")';
    expect(isAtDeletableUnitBoundary(insideQuotes, 24, 24)).toBe(false);
    const res = structuredUnitDelete(insideQuotes, 24, 24);
    expect(res.isUnitDelete).toBe(false);
    expect(res.nextInput).toBe('Filters:(Mod:"not ")');

    expect(isAtDeletableUnitBoundary('Filters:(Server:"NCraft")', 24, 24)).toBe(true);
    expect(isAtDeletableUnitBoundary('Filters:(Server:"")', 17, 17)).toBe(true);
  });
});

describe("blocked Apply and getPaletteKeyHints", () => {
  it("blocks Apply and hides match preview rows on hard syntax errors", () => {
    const broken = buildPaletteModel(
      makeContext('Filters:(Side:"Server" && Category:"A")', "en", 5),
    );
    expect(broken.hasHardErrors).toBe(true);
    expect(broken.isBlockedApply).toBe(true);
    expect(broken.matchedModsCount).toBe(0);
    expect(broken.items.some((i) => i.kind === "mod")).toBe(false);
    expect(broken.items[0]).toMatchObject({ id: "apply-query", disabled: true });
  });

  it("computes context-minimal footer hints without → or Backspace Back", () => {
    const colon = buildPaletteModel(makeContext(":", "en"));
    const facet = colon.items.find((i) => i.kind === "filter-facet") ?? null;
    const hints = getPaletteKeyHints({
      locale: "en",
      itemCount: colon.items.length,
      selectedItem: facet,
      isMac: false,
      canDeleteUnit: false,
    });
    expect(hints.map((h) => h.id)).toEqual(["navigate", "autocomplete", "execute", "close"]);
    expect(hints.find((h) => h.id === "autocomplete")?.keys).toEqual(["Tab"]);
    expect(hints.find((h) => h.id === "execute")?.label).toBe(EN_UI.palette.hintOpen);
    expect(hints.find((h) => h.id === "close")?.label).toBe(EN_UI.palette.hintExit);

    const variantHints = getPaletteKeyHints({
      locale: "zh-CN",
      itemCount: 3,
      selectedItem: null,
      isMac: true,
      hasActiveVariants: true,
      canDeleteUnit: true,
    });
    expect(variantHints.find((h) => h.id === "autocomplete")).toEqual({
      id: "autocomplete",
      keys: ["Tab", "⇧Tab"],
      label: ZH_UI.palette.hintSwitchVariant,
    });
    expect(variantHints.find((h) => h.id === "delete-unit")).toEqual({
      id: "delete-unit",
      keys: ["⌥⌫"],
      label: ZH_UI.palette.hintDeleteUnit,
    });

    const blockedHints = getPaletteKeyHints({
      locale: "en",
      itemCount: 0,
      selectedItem: null,
      isMac: false,
      isBlockedApply: true,
      canDeleteUnit: true,
    });
    expect(blockedHints.find((h) => h.id === "execute")?.label).toBe(EN_UI.palette.hintJumpToError);
    expect(blockedHints.find((h) => h.id === "delete-unit")?.keys).toEqual(["Ctrl+⌫"]);

    const exitQuoteHints = getPaletteKeyHints({
      locale: "en",
      itemCount: 0,
      selectedItem: null,
      isMac: false,
      zeroMatchActionKind: "exit-quotes",
    });
    expect(exitQuoteHints.find((h) => h.id === "autocomplete")?.label).toBe(
      EN_UI.palette.hintExitQuotes,
    );
    expect(exitQuoteHints.find((h) => h.id === "execute")?.label).toBe(EN_UI.palette.hintApply);
    expect(serializeKeyHints(exitQuoteHints)).toContain("Tab");

    const autoQuoteHints = getPaletteKeyHints({
      locale: "en",
      itemCount: 0,
      selectedItem: null,
      isMac: false,
      zeroMatchActionKind: "auto-quote",
    });
    expect(autoQuoteHints.find((h) => h.id === "autocomplete")?.label).toBe(EN_UI.palette.hintFill);
    expect(autoQuoteHints.find((h) => h.id === "execute")?.label).toBe(EN_UI.palette.hintApply);
  });

  it("preserves cross-section AND, wraps Server OR on Case 3, handles escaped exit-quotes, and blocks Apply with earlier errors", () => {
    const crossSecInput = 'Filters:(Server:"A") AND Sorts:(Name:ASC:)';
    const crossSecModel = buildPaletteModel(
      makeContext(crossSecInput, "en", crossSecInput.length - 1),
    );
    const sideFacet = crossSecModel.items.find((i) => i.id === "facet:side");
    expect(sideFacet?.fillValue).toBe(
      `Filters:(Server:"A" AND ${EN_UI.sidebar.side}:"") AND Sorts:(Name:ASC)`,
    );
    expect(sideFacet?.fillCaret).toBe(`Filters:(Server:"A" AND ${EN_UI.sidebar.side}:"`.length);

    const serverCase3 = 'Filters:(Server:"A"):';
    const serverCase3Model = buildPaletteModel(makeContext(serverCase3, "en", serverCase3.length));
    const srvFacet = serverCase3Model.items.find((i) => i.id === "facet:server");
    expect(srvFacet?.fillValue).toBe(`Filters:((Server:"A" OR ${EN_UI.palette.facetServer}:""))`);
    expect(srvFacet?.fillCaret).toBe(
      `Filters:((Server:"A" OR ${EN_UI.palette.facetServer}:"`.length,
    );

    const escaped = 'Filters:(Mod:"Quote \\"Test\\" end")';
    const escapedModel = buildPaletteModel(makeContext(escaped, "en", 22));
    expect(escapedModel.zeroMatchAction?.kind).toBe("exit-quotes");
    expect(escapedModel.zeroMatchAction?.tabFill.caret).toBe(escaped.length - 1);

    const emptyAfter = 'Filters:(Server:"")';
    const emptyAfterModel = buildPaletteModel(makeContext(emptyAfter, "en", 18));
    expect(emptyAfterModel.isBlockedApply).toBe(true);
    expect(emptyAfterModel.items[0]).toMatchObject({ id: "apply-query", disabled: true });

    const errorElsewhere = 'Filters:(Foo:"x" AND Side:"")';
    const errorElsewhereModel = buildPaletteModel(makeContext(errorElsewhere, "en", 27));
    expect(errorElsewhereModel.hasHardErrors).toBe(true);
    expect(errorElsewhereModel.isBlockedApply).toBe(true);
    expect(errorElsewhereModel.items.length).toBeGreaterThan(0);
    const errValueHints = getPaletteKeyHints({
      locale: "en",
      itemCount: errorElsewhereModel.items.length,
      selectedItem: errorElsewhereModel.items[0] ?? null,
      isMac: false,
      isBlockedApply: errorElsewhereModel.isBlockedApply,
    });
    expect(errValueHints.find((h) => h.id === "autocomplete")?.label).toBe(EN_UI.palette.hintFill);
    expect(errValueHints.find((h) => h.id === "execute")?.label).toBe(
      EN_UI.palette.hintJumpToError,
    );

    const errSort = 'Filters:(Foo:"x") AND Sorts:(Name:)';
    const errSortModel = buildPaletteModel(makeContext(errSort, "en", errSort.length - 1));
    expect(errSortModel.isBlockedApply).toBe(true);
    expect(errSortModel.items.length).toBeGreaterThan(0);

    const errHeader = buildPaletteModel(makeContext('Filters:(Foo:"x" AND :)', "en", 22));
    const errHeaderFacet = errHeader.items.find((i) => i.kind === "filter-facet") ?? null;
    expect(errHeader.isBlockedApply).toBe(true);
    const errHeaderHints = getPaletteKeyHints({
      locale: "en",
      itemCount: errHeader.items.length,
      selectedItem: errHeaderFacet,
      isMac: false,
      isBlockedApply: errHeader.isBlockedApply,
    });
    expect(errHeaderHints.find((h) => h.id === "execute")?.label).toBe(EN_UI.palette.hintOpen);
  });

  it("matches localized server names and descriptions and keeps runPaletteOp contract", () => {
    const enServerName = FIXTURE_EN_SERVERS.servers["ISG1.3"];
    const localizedServer: ServerCatalog = {
      ...sampleServers[0],
      id: "ISG1.3",
      name: "stale-server-name",
    };
    const model = buildPaletteModel({
      ...makeContext(`Filters:(Server:"${enServerName}")`, "en"),
      servers: [localizedServer],
      activeServer: localizedServer,
    });
    expect(model.mode).toBe("query");
    expect(model.matchedModsCount).toBe(localizedServer.mods.length);
    expect(model.groups.find((g) => g.id === "mods")?.heading).toBe(
      fillTemplate(EN_UI.palette.matchesHeading, {
        server: enServerName,
        count: localizedServer.mods.length,
      }),
    );

    const jei = makeMod({
      id: "jei",
      modId: "jei",
      nameEn: "Just Enough Items",
      description: null,
    });
    const zhDesc = FIXTURE_ZH_CN_MODS.modDescriptions.jei ?? "";
    const descSearch = buildPaletteModel({
      ...makeContext(zhDesc.replace(/^[^:]*:/, ""), "zh-CN"),
      activeServer: { ...sampleServers[0], mods: [jei] },
    });
    expect(descSearch.items.find((i) => i.id === "mod:jei")?.primaryText).toBe(
      FIXTURE_ZH_CN_MODS.modNames.jei,
    );

    const host: PaletteOpHost = {
      resetFilters: vi.fn(),
      copyServerPort: vi.fn(),
      exportFiltered: vi.fn(),
      cycleTheme: vi.fn(),
      applyQuery: vi.fn(),
      openSettings: vi.fn(),
      openExternal: vi.fn(),
    };
    expect(runPaletteOp({ type: "apply-query", query: 'Filters:(Side:"Server")' }, host)).toEqual({
      type: "done",
      close: true,
    });
    expect(host.applyQuery).toHaveBeenCalledWith('Filters:(Side:"Server")');
  });
});

describe("applyTabCompletion", () => {
  it("returns item fillValue for query completions and ignores disabled items", () => {
    const model = buildPaletteModel(makeContext(":", "en"));
    const facet = model.items.find((i) => i.id === "facet:side");
    if (!facet) throw new Error("missing side facet");
    expect(applyTabCompletion(facet)).toBe(facet.fillValue);
    expect(applyTabCompletion({ ...facet, disabled: true })).toBeNull();
  });

  it("omits cycle-theme action when allowThemeToggle is false", () => {
    const withToggle = buildPaletteModel(makeContext("", "en"));
    expect(withToggle.items.some((i) => i.id === "action:cycle-theme")).toBe(true);

    const withoutToggleRoot = buildPaletteModel({
      ...makeContext("", "en"),
      allowThemeToggle: false,
    });
    expect(withoutToggleRoot.items.some((i) => i.id === "action:cycle-theme")).toBe(false);

    const withoutToggleActions = buildPaletteModel({
      ...makeContext("Actions:", "en"),
      allowThemeToggle: false,
    });
    expect(withoutToggleActions.items.some((i) => i.id === "action:cycle-theme")).toBe(false);
  });
});
