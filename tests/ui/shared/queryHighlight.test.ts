import { describe, expect, it } from "vitest";
import {
  type QuerySegment,
  queryActiveSegmentIndexes,
  querySegmentIndexAt,
  tokenizeQueryHighlight,
} from "../../../src/ui/shared/queryHighlight.js";

function nonPlainColors(segments: QuerySegment[]): Array<number | undefined> {
  return segments
    .filter((segment) => segment.kind !== "plain")
    .map((segment) => segment.colorIndex);
}

describe("tokenizeQueryHighlight", () => {
  it("marks field specifiers and boolean operators", () => {
    expect(tokenizeQueryHighlight("端侧:服务端 AND 分类:冒险")).toEqual([
      { kind: "specifier", text: "端侧:", colorIndex: 1 },
      { kind: "plain", text: "服务端 " },
      { kind: "operator", text: "AND", colorIndex: 2 },
      { kind: "plain", text: " " },
      { kind: "specifier", text: "分类:", colorIndex: 1 },
      { kind: "plain", text: "冒险" },
    ]);
  });

  it("supports full-width colons and English aliases", () => {
    expect(tokenizeQueryHighlight("Server：服务端")).toEqual([
      { kind: "specifier", text: "Server：", colorIndex: 1 },
      { kind: "plain", text: "服务端" },
    ]);
  });

  it("marks Filters/Sorts sections plus their fields and parens", () => {
    expect(tokenizeQueryHighlight("Filters:(Side:server) AND Sorts:(Name:asc)")).toEqual([
      { kind: "section", text: "Filters:", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "Side:", colorIndex: 1 },
      { kind: "plain", text: "server" },
      { kind: "paren", text: ")", colorIndex: 3 },
      { kind: "plain", text: " " },
      { kind: "operator", text: "AND", colorIndex: 2 },
      { kind: "plain", text: " " },
      { kind: "section", text: "Sorts:", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "Name:", colorIndex: 1 },
      { kind: "plain", text: "asc" },
      { kind: "paren", text: ")", colorIndex: 3 },
    ]);
  });

  it("recognizes localized section aliases and full-width colons", () => {
    expect(tokenizeQueryHighlight("排序：(名称：升序)")).toEqual([
      { kind: "section", text: "排序：", colorIndex: 0 },
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "specifier", text: "名称：", colorIndex: 1 },
      { kind: "plain", text: "升序" },
      { kind: "paren", text: ")", colorIndex: 3 },
    ]);
  });

  it("marks unquoted parens and NOT-style operators", () => {
    expect(tokenizeQueryHighlight("(server OR client) NOT 端侧:server")).toEqual([
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "plain", text: "server " },
      { kind: "operator", text: "OR", colorIndex: 2 },
      { kind: "plain", text: " client" },
      { kind: "paren", text: ")", colorIndex: 3 },
      { kind: "plain", text: " " },
      { kind: "operator", text: "NOT", colorIndex: 2 },
      { kind: "plain", text: " " },
      { kind: "specifier", text: "端侧:", colorIndex: 1 },
      { kind: "plain", text: "server" },
    ]);
  });

  it("marks &&, ||, and lowercase boolean operators while keeping Mod:not, a&&b, and Actions: plain", () => {
    expect(tokenizeQueryHighlight("a && b || c and d or not e")).toEqual([
      { kind: "plain", text: "a " },
      { kind: "operator", text: "&&", colorIndex: 2 },
      { kind: "plain", text: " b " },
      { kind: "operator", text: "||", colorIndex: 3 },
      { kind: "plain", text: " c " },
      { kind: "operator", text: "and", colorIndex: 2 },
      { kind: "plain", text: " d " },
      { kind: "operator", text: "or", colorIndex: 3 },
      { kind: "plain", text: " " },
      { kind: "operator", text: "not", colorIndex: 2 },
      { kind: "plain", text: " e" },
    ]);

    expect(tokenizeQueryHighlight("Mod:not")).toEqual([
      { kind: "specifier", text: "Mod:", colorIndex: 1 },
      { kind: "plain", text: "not" },
    ]);
    expect(tokenizeQueryHighlight("a&&b")).toEqual([{ kind: "plain", text: "a&&b" }]);
    expect(tokenizeQueryHighlight("order")).toEqual([{ kind: "plain", text: "order" }]);
    expect(tokenizeQueryHighlight("Actions:reset")).toEqual([
      { kind: "plain", text: "Actions:reset" },
    ]);
    expect(tokenizeQueryHighlight("快捷操作:重置")).toEqual([
      { kind: "plain", text: "快捷操作:重置" },
    ]);
  });

  it("leaves unknown keys and quoted operators as plain text", () => {
    expect(tokenizeQueryHighlight('设计:文案 分类:"AND 冒险"')).toEqual([
      { kind: "plain", text: "设计:文案 " },
      { kind: "specifier", text: "分类:", colorIndex: 1 },
      { kind: "plain", text: '"AND 冒险"' },
    ]);
  });

  it("keeps values and plain search text untouched", () => {
    expect(tokenizeQueryHighlight("Name:ASC")).toEqual([
      { kind: "specifier", text: "Name:", colorIndex: 1 },
      { kind: "plain", text: "ASC" },
    ]);
    expect(tokenizeQueryHighlight("应用能源")).toEqual([{ kind: "plain", text: "应用能源" }]);
    expect(tokenizeQueryHighlight("")).toEqual([]);
  });

  it("keeps adjacent parentheses as separate tokens for pair matching", () => {
    expect(tokenizeQueryHighlight("((")).toEqual([
      { kind: "paren", text: "(", colorIndex: 3 },
      { kind: "paren", text: "(", colorIndex: 0 },
    ]);
  });

  it("always gives adjacent non-plain tokens different color indexes", () => {
    const colors = nonPlainColors(
      tokenizeQueryHighlight(
        "Filters:(Side:server OR Category:adventure) AND Sorts:(Name:desc) NOT (Mod:x)",
      ),
    );
    expect(colors.length).toBeGreaterThan(4);
    for (let index = 1; index < colors.length; index += 1) {
      expect(colors[index]).not.toBe(colors[index - 1]);
    }
  });
});

describe("querySegmentIndexAt", () => {
  const segments = tokenizeQueryHighlight("Filters:(Side:server)");

  it("returns the token whose right edge or interior contains the caret", () => {
    expect(querySegmentIndexAt(segments, 0)).toBe(-1);
    expect(querySegmentIndexAt(segments, 3)).toBe(0);
    expect(querySegmentIndexAt(segments, 8)).toBe(0);
    expect(querySegmentIndexAt(segments, 9)).toBe(1);
    expect(querySegmentIndexAt(segments, 12)).toBe(2);
  });

  it("leaves values and the trailing edge of plain text inactive", () => {
    expect(querySegmentIndexAt(segments, 16)).toBe(-1);
    expect(
      querySegmentIndexAt(
        segments,
        segments.reduce((n, s) => n + s.text.length, 0),
      ),
    ).toBe(4);
  });
});

describe("queryActiveSegmentIndexes", () => {
  const segments = tokenizeQueryHighlight("(a)");

  it("highlights a parenthesis and its pair from either side of the caret", () => {
    expect(queryActiveSegmentIndexes(segments, 0)).toEqual([0, 2]);
    expect(queryActiveSegmentIndexes(segments, 2)).toEqual([2, 0]);
    expect(queryActiveSegmentIndexes(segments, 3)).toEqual([2, 0]);
  });

  it("matches nested pairs", () => {
    const nested = tokenizeQueryHighlight("((a))");
    expect(queryActiveSegmentIndexes(nested, 0)).toEqual([0, 4]);
    expect(queryActiveSegmentIndexes(nested, 1)).toEqual([0, 4]);
    expect(queryActiveSegmentIndexes(nested, 2)).toEqual([1, 3]);
    expect(queryActiveSegmentIndexes(nested, 3)).toEqual([3, 1]);
  });
});
