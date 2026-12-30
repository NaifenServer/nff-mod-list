import { describe, expect, it } from "vitest";
import { splitRollingCharacters } from "../../../src/ui/defaults/figures.js";
import { balanceLatinWords, segmentBilingualParts } from "../../../src/ui/defaults/rag.js";
import {
  classifyScript,
  hasCjk,
  resolvePartLang,
  splitScriptRuns,
} from "../../../src/ui/defaults/script.js";
import {
  buildSelectionPolygonPath,
  isNonSelectableElement,
  normalizeSelectionLines,
  type UserSelectStyleLike,
} from "../../../src/ui/defaults/selectionGeometry.js";
import { createSpring, snapSpring, stepSpring } from "../../../src/ui/defaults/spring.js";
import {
  around,
  buildSolidUnderlinePath,
  buildWavyUnderlinePath,
  shouldDropUnder,
  subtractBlockedIntervals,
} from "../../../src/ui/defaults/underlineMath.js";

describe("script classification and splitting", () => {
  it("detects CJK, Latin, and mixed scripts accurately", () => {
    expect(hasCjk("Applied Energistics 2")).toBe(false);
    expect(hasCjk("应用能源2")).toBe(true);
    expect(classifyScript("Applied Energistics 2")).toBe("latin");
    expect(classifyScript("应用能源 2")).toBe("cjk");
    expect(classifyScript("应用能源2 Applied Energistics")).toBe("mixed");
  });

  it("resolves WCAG Language of Parts only when script differs from UI locale", () => {
    expect(resolvePartLang("Applied Energistics", "zh-CN")).toBe("en");
    expect(resolvePartLang("Applied Energistics", "en")).toBeUndefined();
    expect(resolvePartLang("应用能源", "en")).toBe("zh-CN");
    expect(resolvePartLang("应用能源", "zh-CN")).toBeUndefined();
    expect(resolvePartLang("应用能源 Applied", "en")).toBeUndefined();
  });

  it("splits mixed strings into contiguous Latin and CJK runs", () => {
    const runs = splitScriptRuns("应用能源2 Applied Energistics 模组");
    expect(runs.map((r) => r.script)).toEqual(["cjk", "latin", "cjk"]);
    expect(runs.map((r) => r.text).join("")).toBe("应用能源2 Applied Energistics 模组");
    expect(runs[1]?.text.trim()).toBe("Applied Energistics");
  });
});

describe("spring solver", () => {
  it("converges smoothly, clamps large dt, and settles cleanly", () => {
    const s = createSpring(0, 0.2, 0.85);
    s.target = 100;

    expect(stepSpring(s, 0.5)).toBe(true);
    expect(s.value).toBeGreaterThan(0);
    expect(s.value).toBeLessThan(100);

    let active = true;
    for (let i = 0; i < 120 && active; i += 1) {
      active = stepSpring(s, 1 / 60);
    }
    expect(active).toBe(false);
    expect(s.value).toBe(100);
    expect(s.velocity).toBe(0);
  });

  it("snaps immediately to target", () => {
    const s = createSpring(10, 0.2, 0.85);
    snapSpring(s, 42);
    expect(s.value).toBe(42);
    expect(s.target).toBe(42);
    expect(s.velocity).toBe(0);
  });
});

describe("rolling figure decomposition", () => {
  it("keeps digit keys right-aligned across digit-count transitions", () => {
    const r9 = splitRollingCharacters(9);
    const r10 = splitRollingCharacters(10);
    const r100 = splitRollingCharacters(100);

    expect(r9).toEqual([{ kind: "digit", digit: 9, key: "d-0" }]);
    expect(r10).toEqual([
      { kind: "digit", digit: 1, key: "d-1" },
      { kind: "digit", digit: 0, key: "d-0" },
    ]);
    expect(r100.map((c) => c.key)).toEqual(["d-2", "d-1", "d-0"]);
  });

  it("preserves non-digit literal separators", () => {
    const chars = splitRollingCharacters("1,234");
    expect(chars.map((c) => c.kind)).toEqual(["digit", "literal", "digit", "digit", "digit"]);
    expect(chars[1]).toEqual({ kind: "literal", char: ",", key: "l-0" });
  });
});

describe("bilingual rag segmentation and Latin balancing", () => {
  it("segments CJK and mixed text while keeping closing punctuation attached", () => {
    const parts = segmentBilingualParts("自动化仓储与合成系统。", "zh-CN", "body");
    expect(parts.join("")).toBe("自动化仓储与合成系统。");
    for (const part of parts) {
      expect(part.startsWith("。")).toBe(false);
    }

    const mixed = segmentBilingualParts("支持 Applied Energistics 2 模组。", "zh-CN", "heading");
    expect(mixed.join("")).toBe("支持 Applied Energistics 2 模组。");
    expect(mixed.some((p) => p.includes("Applied"))).toBe(true);
    expect(mixed.some((p) => p.includes("Energistics"))).toBe(true);
  });

  it("prevents single-word orphans in Latin body text with non-breaking space", () => {
    const [out] = segmentBilingualParts("Adds compact wireless storage terminals", "en", "body");
    expect(out).toBe("Adds compact wireless storage\u00A0terminals");
  });

  it("balances Latin word breaks and avoids single-word orphan final lines", () => {
    const words = ["one", "two", "three", "four", "five", "six"];
    const widths = [30, 30, 45, 35, 35, 30];
    const lines = balanceLatinWords(words, widths, 10, 120);
    expect(lines.flat()).toEqual([0, 1, 2, 3, 4, 5]);
    expect(lines.length).toBe(3);
    expect(lines[lines.length - 1]?.length).toBeGreaterThan(1);
  });
});

describe("underline ink-carving geometry", () => {
  it("computes blocked intervals via Euclidean reach and subtracts crumbs", () => {
    const [from, to] = around(
      [
        [20, -1, 2],
        [22, 0, 1],
      ],
      4,
    );
    expect(from).toBeCloseTo(16, 4);
    expect(to).toBeCloseTo(26, 4);

    const pieces = subtractBlockedIntervals(0, 50, [[from, to]], 6);
    expect(pieces).toEqual([
      [0, from],
      [to, 50],
    ]);

    const withoutCrumb = subtractBlockedIntervals(0, 50, [[2, 10]], 6);
    expect(withoutCrumb).toEqual([[10, 50]]);
  });

  it("detects when remaining drawable length drops below threshold", () => {
    expect(shouldDropUnder([[0, 10]], 100)).toBe(true);
    expect(shouldDropUnder([[0, 60]], 100)).toBe(false);
  });

  it("builds valid closed solid and wavy SVG paths", () => {
    const solid = buildSolidUnderlinePath([[0, 40]], 10, 2);
    expect(solid.startsWith("M")).toBe(true);
    expect(solid.endsWith("Z")).toBe(true);
    expect(solid).toContain("A");

    const wavy = buildWavyUnderlinePath([[0, 40]], 10, 2, 2);
    expect(wavy.startsWith("M")).toBe(true);
    expect(wavy.endsWith("Z")).toBe(true);
    expect(wavy).toContain("Q");
  });
});

describe("mixed-script selection geometry", () => {
  it("normalizes mismatched Latin and CJK rects on the same line into one flat LineBox", () => {
    const lines = normalizeSelectionLines([
      { left: 10, right: 60, top: 10, bottom: 26, width: 50, height: 16 },
      { left: 60, right: 120, top: 12, bottom: 29, width: 60, height: 17 },
      { left: 10, right: 80, top: 34, bottom: 50, width: 70, height: 16 },
    ]);

    expect(lines).toEqual([
      { left: 10, right: 120, top: 10, bottom: 29 },
      { left: 10, right: 80, top: 34, bottom: 50 },
    ]);
  });

  it("builds closed rounded SVG paths for single-line, multi-line, and split selections", () => {
    const single = buildSelectionPolygonPath([{ left: 10, right: 100, top: 10, bottom: 28 }], 4);
    expect(single.startsWith("M")).toBe(true);
    expect(single.endsWith("Z")).toBe(true);

    const multi = buildSelectionPolygonPath(
      [
        { left: 10, right: 160, top: 10, bottom: 28 },
        { left: 10, right: 90, top: 30, bottom: 48 },
      ],
      4,
    );
    expect((multi.match(/Z/g) ?? []).length).toBe(1);

    const split = buildSelectionPolygonPath(
      [
        { left: 10, right: 100, top: 10, bottom: 28 },
        { left: 10, right: 100, top: 120, bottom: 138 },
      ],
      4,
    );
    expect((split.match(/Z/g) ?? []).length).toBe(2);
  });

  it("detects non-selectable subtrees and honors nested selectable overrides", () => {
    interface MockEl {
      parentElement: MockEl | null;
      style: UserSelectStyleLike;
    }
    const readStyle = (el: MockEl) => el.style;

    const root: MockEl = { parentElement: null, style: { userSelect: "auto" } };
    const chrome: MockEl = { parentElement: root, style: { userSelect: "none" } };
    const chromeChild: MockEl = { parentElement: chrome, style: { userSelect: "" } };
    const contentInsideChrome: MockEl = { parentElement: chrome, style: { userSelect: "text" } };
    const contentChild: MockEl = { parentElement: contentInsideChrome, style: { userSelect: "" } };
    const webkitChrome: MockEl = { parentElement: root, style: { webkitUserSelect: "none" } };
    const plainChild: MockEl = { parentElement: root, style: { userSelect: "" } };

    expect(isNonSelectableElement(chrome, readStyle)).toBe(true);
    expect(isNonSelectableElement(chromeChild, readStyle)).toBe(true);
    expect(isNonSelectableElement(contentInsideChrome, readStyle)).toBe(false);
    expect(isNonSelectableElement(contentChild, readStyle)).toBe(false);
    expect(isNonSelectableElement(webkitChrome, readStyle)).toBe(true);
    expect(isNonSelectableElement(plainChild, readStyle)).toBe(false);
  });
});
