import { describe, expect, it } from "vitest";
import { analyzeQuery } from "../../../src/domain/query/analyze.js";
import {
  highlightAnalyzedQuery,
  type QuerySegment,
  queryActiveSegmentIndexes,
  querySegmentClass,
  tokenizeQueryHighlight,
} from "../../../src/ui/shared/queryHighlight.js";

function structuralColors(segments: QuerySegment[]): Array<number | undefined> {
  return segments
    .filter(
      (segment) =>
        segment.kind === "section" ||
        segment.kind === "specifier" ||
        segment.kind === "operator" ||
        segment.kind === "paren",
    )
    .map((segment) => segment.colorIndex);
}

describe("tokenizeQueryHighlight", () => {
  it("marks field specifiers, boolean operators, and keeps quoted values plain", () => {
    expect(tokenizeQueryHighlight('端侧:"服务端" AND 类别:"冒险"')).toEqual([
      { kind: "specifier", text: "端侧:", colorIndex: 1 },
      { kind: "plain", text: '"服务端"' },
      { kind: "plain", text: " " },
      { kind: "operator", text: "AND", colorIndex: 2 },
      { kind: "plain", text: " " },
      { kind: "specifier", text: "类别:", colorIndex: 1 },
      { kind: "plain", text: '"冒险"' },
    ]);
  });

  it("supports full-width colons, localized sections, literal apostrophes/colons, and escaped quotes", () => {
    expect(tokenizeQueryHighlight("Server：\"Create: Steam 'n' Rails\"")).toEqual([
      { kind: "specifier", text: "Server：", colorIndex: 1 },
      { kind: "plain", text: "\"Create: Steam 'n' Rails\"" },
    ]);

    expect(tokenizeQueryHighlight('Mod:"Quote \\"Test\\" Mod"')).toEqual([
      { kind: "specifier", text: "Mod:", colorIndex: 1 },
      { kind: "plain", text: '"Quote \\"Test\\" Mod"' },
    ]);

    expect(tokenizeQueryHighlight("排序：(名称：升序)")).toEqual([
      { kind: "section", text: "排序：", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "名称：", colorIndex: 1 },
      { kind: "valueKeyword", text: "升序" },
      { kind: "paren", text: ")", colorIndex: 3 },
    ]);
  });

  it("highlights wildcards and valid sort directions as valueKeyword without shifting 4-bucket rotation", () => {
    expect(tokenizeQueryHighlight("Filters:(Mod:*) AND Sorts:(Name:ASC)")).toEqual([
      { kind: "section", text: "Filters:", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "Mod:", colorIndex: 1 },
      { kind: "valueKeyword", text: "*" },
      { kind: "paren", text: ")", colorIndex: 3 },
      { kind: "plain", text: " " },
      { kind: "operator", text: "AND", colorIndex: 2 },
      { kind: "plain", text: " " },
      { kind: "section", text: "Sorts:", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "Name:", colorIndex: 1 },
      { kind: "valueKeyword", text: "ASC" },
      { kind: "paren", text: ")", colorIndex: 3 },
    ]);

    expect(tokenizeQueryHighlight("Plugin:*")).toEqual([
      { kind: "specifier", text: "Plugin:", colorIndex: 1 },
      { kind: "valueKeyword", text: "*" },
    ]);
    expect(tokenizeQueryHighlight("模组:*")).toEqual([
      { kind: "specifier", text: "模组:", colorIndex: 1 },
      { kind: "valueKeyword", text: "*" },
    ]);
    expect(tokenizeQueryHighlight("插件:*")).toEqual([
      { kind: "specifier", text: "插件:", colorIndex: 1 },
      { kind: "valueKeyword", text: "*" },
    ]);
    expect(tokenizeQueryHighlight("排序:(名称:降序)")).toEqual([
      { kind: "section", text: "排序:", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "名称:", colorIndex: 1 },
      { kind: "valueKeyword", text: "降序" },
      { kind: "paren", text: ")", colorIndex: 3 },
    ]);
    // Side:"Server" inside Filters is a filter value, never a sort direction valueKeyword.
    expect(
      tokenizeQueryHighlight('Filters:(Side:"Server")').some((s) => s.kind === "valueKeyword"),
    ).toBe(false);
  });

  it("overlays dropped operators, single quotes, and deferred-left-caret errors as error segments", () => {
    const legacyOps = tokenizeQueryHighlight('Side:"Server" && Mod:\'x\' || Category:"A"');
    expect(legacyOps.filter((s) => s.kind === "error").map((s) => s.text)).toEqual([
      "&&",
      "'x'",
      "||",
    ]);
    expect(legacyOps.map((s) => s.text).join("")).toBe(
      'Side:"Server" && Mod:\'x\' || Category:"A"',
    );

    const unquoted = "Filters:(Mod:foo)";
    expect(tokenizeQueryHighlight(unquoted, 14).some((s) => s.kind === "error")).toBe(false);
    const unquotedErr = tokenizeQueryHighlight(unquoted, 2);
    expect(unquotedErr.filter((s) => s.kind === "error").map((s) => s.text)).toEqual(["foo"]);
    expect(unquotedErr.map((s) => s.text).join("")).toBe(unquoted);

    // Operator-colon triggers highlight operator cleanly with no error while caret is on trigger.
    const notColon = tokenizeQueryHighlight("not:ser", 7);
    expect(notColon.some((s) => s.kind === "error")).toBe(false);
    expect(notColon[0]).toMatchObject({ kind: "operator", text: "not" });
    expect(notColon.map((s) => s.text).join("")).toBe("not:ser");

    const filtersNotColon = tokenizeQueryHighlight("Filters:(not:ser)", 16);
    expect(filtersNotColon.some((s) => s.kind === "error")).toBe(false);
    expect(filtersNotColon.find((s) => s.text === "not")?.kind).toBe("operator");

    // Glued operators without surrounding spaces paint as error segments.
    const glued = '筛选:(NOT 类别:"食物"AND 端侧:"客户端"OR 类别:"管理")';
    const gluedSegs = tokenizeQueryHighlight(glued, 2);
    expect(gluedSegs.filter((s) => s.kind === "error").map((s) => s.text)).toEqual(["AND", "OR"]);
    expect(gluedSegs.map((s) => s.text).join("")).toBe(glued);
  });

  it("marks only NOT/AND/OR operators and leaves lowercase bare text/unknown keys clean at root", () => {
    expect(tokenizeQueryHighlight("and or not")).toEqual([
      { kind: "operator", text: "and", colorIndex: 2 },
      { kind: "plain", text: " " },
      { kind: "operator", text: "or", colorIndex: 3 },
      { kind: "plain", text: " " },
      { kind: "operator", text: "not", colorIndex: 2 },
    ]);
    expect(tokenizeQueryHighlight("order")).toEqual([{ kind: "plain", text: "order" }]);
    expect(tokenizeQueryHighlight("Actions:reset")).toEqual([
      { kind: "plain", text: "Actions:reset" },
    ]);
    expect(tokenizeQueryHighlight('类别:"AND 冒险"')).toEqual([
      { kind: "specifier", text: "类别:", colorIndex: 1 },
      { kind: "plain", text: '"AND 冒险"' },
    ]);
    expect(tokenizeQueryHighlight("")).toEqual([]);
  });

  it("always gives adjacent structural tokens different color indexes and separates parens", () => {
    expect(tokenizeQueryHighlight("((")).toEqual([
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "paren", text: "(", colorIndex: 0 },
    ]);
    const colors = structuralColors(
      tokenizeQueryHighlight(
        'Filters:(Side:"server" OR Category:"adventure") AND Sorts:(Name:DESC) NOT (Mod:*)',
      ),
    );
    expect(colors.length).toBeGreaterThan(4);
    for (let index = 1; index < colors.length; index += 1) {
      expect(colors[index]).not.toBe(colors[index - 1]);
    }
  });
  it("highlights a precomputed QueryAnalysis snapshot directly", () => {
    const input = 'Filters:(Mod:* AND Side:"Server") AND Sorts:(Name:ASC)';
    const analysis = analyzeQuery(input, 0);
    expect(highlightAnalyzedQuery(analysis)).toEqual(tokenizeQueryHighlight(input, 0));

    const emptyAnalysis = analyzeQuery("");
    expect(highlightAnalyzedQuery(emptyAnalysis)).toEqual([]);

    const zhAnalysis = analyzeQuery("排序：(名称：升序)");
    expect(highlightAnalyzedQuery(zhAnalysis)).toEqual([
      { kind: "section", text: "排序：", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "名称：", colorIndex: 1 },
      { kind: "valueKeyword", text: "升序" },
      { kind: "paren", text: ")", colorIndex: 3 },
    ]);

    const spacedAnalysis = analyzeQuery('筛选 ： (类别:"冒险")');
    expect(
      highlightAnalyzedQuery(spacedAnalysis)
        .map((s) => s.text)
        .join(""),
    ).toBe('筛选 ： (类别:"冒险")');

    // Proves highlightAnalyzedQuery reads snapshot fields directly instead of re-analyzing input.
    const snapshotWithCustomError = Object.freeze({
      ...zhAnalysis,
      hardDiagnostics: Object.freeze([
        Object.freeze({
          code: "unknownFacet" as const,
          tier: "immediate" as const,
          start: 4,
          end: 7,
        }),
      ]),
    });
    expect(
      highlightAnalyzedQuery(snapshotWithCustomError).filter((s) => s.kind === "error"),
    ).toEqual([{ kind: "error", text: "名称：" }]);
  });
});

describe("querySegmentClass", () => {
  it("maps segment kinds to paint-only CSS classes", () => {
    expect(querySegmentClass({ kind: "plain", text: "x" })).toBeUndefined();
    expect(querySegmentClass({ kind: "specifier", text: "Mod:", colorIndex: 1 }, true)).toBe(
      "queryToken queryToken1 queryTokenActive",
    );
    expect(querySegmentClass({ kind: "valueKeyword", text: "*" }, false)).toBe(
      "queryToken queryTokenValueKeyword",
    );
    expect(querySegmentClass({ kind: "error", text: "&&" }, true)).toBe(
      "queryToken queryTokenError queryTokenActive",
    );
  });
});

describe("queryActiveSegmentIndexes", () => {
  it("returns the token touched by the caret and matches paren pairs", () => {
    const segments = tokenizeQueryHighlight('Filters:(Side:"server")');
    expect(queryActiveSegmentIndexes(segments, 0)).toEqual([]);
    expect(queryActiveSegmentIndexes(segments, 3)).toEqual([0]);
    expect(queryActiveSegmentIndexes(segments, 8)).toEqual([1, 4]);
    expect(queryActiveSegmentIndexes(segments, 9)).toEqual([1, 4]);
    expect(queryActiveSegmentIndexes(segments, 12)).toEqual([2]);

    const nested = tokenizeQueryHighlight("((a))");
    expect(queryActiveSegmentIndexes(nested, 0)).toEqual([0, 4]);
    expect(queryActiveSegmentIndexes(nested, 1)).toEqual([0, 4]);
    expect(queryActiveSegmentIndexes(nested, 2)).toEqual([1, 3]);
    expect(queryActiveSegmentIndexes(nested, 3)).toEqual([3, 1]);
  });

  it("brightens the owning Facet specifier while caret is inside quoted values", () => {
    const empty = 'Filters:(Server:"")';
    const emptySegs = tokenizeQueryHighlight(empty, 17);
    expect(queryActiveSegmentIndexes(emptySegs, 17)).toEqual([2]);
    expect(emptySegs[2]?.text).toBe("Server:");
    // Exiting empty quotes marks `""` as an error span.
    const emptyExited = tokenizeQueryHighlight(empty, 18);
    expect(emptyExited.filter((s) => s.kind === "error").map((s) => s.text)).toEqual(['""']);

    const filled = 'Filters:(Server:"NCraft")';
    const filledSegs = tokenizeQueryHighlight(filled, 20);
    expect(queryActiveSegmentIndexes(filledSegs, 20)).toEqual([2]);
    // At closing `)` edge, matching paren pair highlights (NOT the owning specifier).
    expect(queryActiveSegmentIndexes(filledSegs, 24)).toEqual([4, 1]);
    // Between closing quote and space (not touching paren) brightens nothing.
    const withSpace = 'Filters:(Server:"NCraft" )';
    const withSpaceSegs = tokenizeQueryHighlight(withSpace, 24);
    expect(queryActiveSegmentIndexes(withSpaceSegs, 24)).toEqual([]);
  });
});
