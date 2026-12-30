import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { splitRollingCharacters } from "../../../src/ui/defaults/figures.js";
import {
  type AnimationLike,
  type ElementWithAnimations,
  hasRunningAncestorAnimation,
  isFiniteActiveAnimation,
} from "../../../src/ui/defaults/motion.js";
import { balanceLatinWords, segmentBilingualParts } from "../../../src/ui/defaults/rag.js";
import {
  classifyScript,
  hasCjk,
  resolvePartLang,
  splitScriptRuns,
} from "../../../src/ui/defaults/script.js";
import {
  buildSelectionPolygonPath,
  clipRectToBounds,
  computeOverlayBounds,
  intersectClipBoxes,
  isNonSelectableElement,
  normalizeSelectionLines,
  translateLinesToOrigin,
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

  it("intersects clip boxes and clips rects to container bounds", () => {
    const inner = { left: 10, right: 110, top: 20, bottom: 120 };
    const outer = { left: 0, right: 100, top: 40, bottom: 200 };

    expect(intersectClipBoxes(null, null)).toBeNull();
    expect(intersectClipBoxes(inner, null)).toEqual(inner);
    expect(intersectClipBoxes(null, outer)).toEqual(outer);

    const clipped = intersectClipBoxes(inner, outer);
    expect(clipped).toEqual({ left: 10, right: 100, top: 40, bottom: 120 });
    if (!clipped) throw new Error("expected intersected clip box");

    expect(
      clipRectToBounds(
        { left: 20, right: 80, top: 50, bottom: 70, width: 60, height: 20 },
        clipped,
      ),
    ).toEqual({ left: 20, right: 80, top: 50, bottom: 70, width: 60, height: 20 });

    expect(
      clipRectToBounds(
        { left: 0, right: 120, top: 30, bottom: 140, width: 120, height: 110 },
        clipped,
      ),
    ).toEqual({ left: 10, right: 100, top: 40, bottom: 120, width: 90, height: 80 });

    expect(
      clipRectToBounds(
        { left: 105, right: 150, top: 50, bottom: 70, width: 45, height: 20 },
        clipped,
      ),
    ).toBeNull();

    expect(
      clipRectToBounds(
        { left: 10, right: 10.4, top: 50, bottom: 70, width: 0.4, height: 20 },
        clipped,
      ),
    ).toBeNull();
  });

  it("translates lines to host origin and clamps hosted overlay bounds", () => {
    const shifted = translateLinesToOrigin(
      [{ left: 120, right: 240, top: 90, bottom: 110 }],
      100,
      50,
    );
    expect(shifted).toEqual([{ left: 20, right: 140, top: 40, bottom: 60 }]);

    expect(computeOverlayBounds([{ left: 1, right: 99, top: 1, bottom: 49 }], 2)).toEqual({
      left: -1,
      top: -1,
      width: 102,
      height: 52,
    });

    expect(
      computeOverlayBounds([{ left: 1, right: 99, top: 1, bottom: 49 }], 2, {
        width: 100,
        height: 50,
      }),
    ).toEqual({
      left: 0,
      top: 0,
      width: 100,
      height: 50,
    });

    expect(
      computeOverlayBounds([{ left: 120, right: 140, top: 60, bottom: 80 }], 2, {
        width: 100,
        height: 50,
      }),
    ).toEqual({
      left: 118,
      top: 58,
      width: 0,
      height: 0,
    });
  });

  it("keeps [data-selection-overlay] normal-blended so sticky backdrop-blur headers keep working", () => {
    const css = readFileSync(join(process.cwd(), "src", "style.css"), "utf-8");
    const blocks: string[] = [];
    const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
    for (const match of css.matchAll(rulePattern)) {
      const selector = match[1] ?? "";
      const body = match[2] ?? "";
      if (selector.includes("[data-selection-overlay]")) {
        blocks.push(body);
      }
    }
    expect(blocks.length).toBeGreaterThan(0);
    for (const body of blocks) {
      expect(body).not.toMatch(/\bmix-blend-mode\s*:/);
    }
  });
});

describe("ancestor animation detection", () => {
  it("recognizes finite running or pending animations only", () => {
    const runningFinite: AnimationLike = {
      playState: "running",
      effect: { getComputedTiming: () => ({ iterations: 1 }) },
    };
    const pendingFinite: AnimationLike = {
      playState: "pending",
      effect: { getComputedTiming: () => ({ iterations: 1 }) },
    };
    const finished: AnimationLike = {
      playState: "finished",
      effect: { getComputedTiming: () => ({ iterations: 1 }) },
    };
    const paused: AnimationLike = {
      playState: "paused",
      effect: { getComputedTiming: () => ({ iterations: 1 }) },
    };
    const idle: AnimationLike = {
      playState: "idle",
      effect: { getComputedTiming: () => ({ iterations: 1 }) },
    };
    const infinite: AnimationLike = {
      playState: "running",
      effect: { getComputedTiming: () => ({ iterations: Infinity }) },
    };

    expect(isFiniteActiveAnimation(runningFinite)).toBe(true);
    expect(isFiniteActiveAnimation(pendingFinite)).toBe(true);
    expect(isFiniteActiveAnimation(finished)).toBe(false);
    expect(isFiniteActiveAnimation(paused)).toBe(false);
    expect(isFiniteActiveAnimation(idle)).toBe(false);
    expect(isFiniteActiveAnimation(infinite)).toBe(false);
  });

  it("walks ancestor elements and ignores missing getAnimations", () => {
    const root: ElementWithAnimations = {
      parentElement: null,
      getAnimations: () => [
        { playState: "running", effect: { getComputedTiming: () => ({ iterations: 1 }) } },
      ],
    };
    const mid: ElementWithAnimations = { parentElement: root };
    const leaf: ElementWithAnimations = { parentElement: mid, getAnimations: () => [] };
    const staticRoot: ElementWithAnimations = { parentElement: null, getAnimations: () => [] };
    const staticLeaf: ElementWithAnimations = { parentElement: staticRoot };

    expect(hasRunningAncestorAnimation(leaf)).toBe(true);
    expect(hasRunningAncestorAnimation(staticLeaf)).toBe(false);
    expect(hasRunningAncestorAnimation(null)).toBe(false);
  });
});
