import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { splitRollingCharacters } from "../../../src/ui/enhancements/figures.js";
import {
  type AnimationLike,
  type ElementWithAnimations,
  hasRunningAncestorAnimation,
  installAncestorMotionListeners,
  isFiniteActiveAnimation,
} from "../../../src/ui/enhancements/motion.js";
import { segmentBilingualParts } from "../../../src/ui/enhancements/rag.js";
import {
  classifyScript,
  hasCjk,
  resolvePartLang,
  splitScriptRuns,
} from "../../../src/ui/enhancements/script.js";
import {
  buildSelectionPolygonPath,
  clipRectToBounds,
  computeOverlayBounds,
  intersectClipBoxes,
  isNonSelectableElement,
  normalizeSelectionLines,
  translateLinesToOrigin,
  type UserSelectStyleLike,
} from "../../../src/ui/enhancements/selectionGeometry.js";
import {
  createSpring,
  createSpringScheduler,
  snapSpring,
  stepSpring,
} from "../../../src/ui/enhancements/spring.js";
import {
  around,
  buildSolidUnderlinePath,
  buildWavyUnderlinePath,
  shouldDropUnder,
  subtractBlockedIntervals,
} from "../../../src/ui/enhancements/underlineMath.js";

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

describe("bilingual rag segmentation", () => {
  it("segments CJK and mixed text while keeping closing punctuation attached", () => {
    const parts = segmentBilingualParts("自动化仓储与合成系统。", "body");
    expect(parts.join("")).toBe("自动化仓储与合成系统。");
    for (const part of parts) {
      expect(part.startsWith("。")).toBe(false);
    }

    const mixed = segmentBilingualParts("支持 Applied Energistics 2 模组。", "heading");
    expect(mixed.join("")).toBe("支持 Applied Energistics 2 模组。");
    expect(mixed.some((p) => p.includes("Applied"))).toBe(true);
    expect(mixed.some((p) => p.includes("Energistics"))).toBe(true);
  });

  it("prevents single-word orphans in Latin body text with non-breaking space", () => {
    const [out] = segmentBilingualParts("Adds compact wireless storage terminals", "body");
    expect(out).toBe("Adds compact wireless storage\u00A0terminals");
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

  it("registers and removes all 6 capture ancestor motion listeners", () => {
    const prevNode = globalThis.Node;
    class FakeNode {}
    globalThis.Node = FakeNode as unknown as typeof Node;

    try {
      const listeners = new Map<string, Array<{ handler: (e: Event) => void; capture: boolean }>>();
      const fakeDoc = {
        addEventListener(type: string, handler: (e: Event) => void, capture: boolean) {
          const list = listeners.get(type) ?? [];
          list.push({ handler, capture });
          listeners.set(type, list);
        },
        removeEventListener(type: string, handler: (e: Event) => void, capture: boolean) {
          const list = listeners.get(type) ?? [];
          listeners.set(
            type,
            list.filter((entry) => entry.handler !== handler || entry.capture !== capture),
          );
        },
      } as unknown as Document;

      const starts: Node[] = [];
      const ends: Node[] = [];
      const cleanup = installAncestorMotionListeners(
        fakeDoc,
        (target) => starts.push(target),
        (target) => ends.push(target),
      );

      const expectedEvents = [
        "animationstart",
        "transitionstart",
        "animationend",
        "animationcancel",
        "transitionend",
        "transitioncancel",
      ];
      for (const type of expectedEvents) {
        const list = listeners.get(type) ?? [];
        expect(list).toHaveLength(1);
        expect(list[0]?.capture).toBe(true);
      }

      const nodeTarget = new FakeNode() as unknown as Node;
      listeners.get("animationstart")?.[0]?.handler({ target: nodeTarget } as unknown as Event);
      listeners.get("transitionstart")?.[0]?.handler({ target: {} } as unknown as Event);
      listeners.get("animationend")?.[0]?.handler({ target: nodeTarget } as unknown as Event);
      listeners.get("transitioncancel")?.[0]?.handler({ target: nodeTarget } as unknown as Event);

      expect(starts).toEqual([nodeTarget]);
      expect(ends).toEqual([nodeTarget, nodeTarget]);

      cleanup();
      for (const type of expectedEvents) {
        expect(listeners.get(type) ?? []).toHaveLength(0);
      }
    } finally {
      globalThis.Node = prevNode;
    }
  });

  it("snaps spring scheduler tickers immediately when doc dataset.motion is reduce", () => {
    const fakeDoc = {
      documentElement: { dataset: { motion: "reduce" } },
    } as unknown as Document;
    const scheduler = createSpringScheduler(fakeDoc, null);

    let receivedDt = -1;
    scheduler.add((dt) => {
      receivedDt = dt;
      return true;
    });

    expect(receivedDt).toBe(1);
    scheduler.destroy();
  });
});

function extractMediaBlocks(
  css: string,
  headerSubstring: string,
): {
  inside: string[];
  outside: string;
} {
  const inside: string[] = [];
  let outside = "";
  let i = 0;

  while (i < css.length) {
    const idx = css.indexOf(headerSubstring, i);
    if (idx === -1) {
      outside += css.slice(i);
      break;
    }
    outside += css.slice(i, idx);
    const openBrace = css.indexOf("{", idx);
    if (openBrace === -1) break;
    let depth = 1;
    let cursor = openBrace + 1;
    while (cursor < css.length && depth > 0) {
      if (css[cursor] === "{") depth += 1;
      else if (css[cursor] === "}") depth -= 1;
      cursor += 1;
    }
    inside.push(css.slice(openBrace + 1, cursor - 1));
    i = cursor;
  }

  return { inside, outside };
}

describe("bilingual defaults CSS contracts", () => {
  const styleCss = readFileSync(join(process.cwd(), "src", "style.css"), "utf-8");
  const mcCss = readFileSync(
    join(process.cwd(), "src", "ui", "components", "minecraft", "minecraft.css"),
    "utf-8",
  );

  it("guards custom overlays and transparent caret strictly inside forced-colors: none", () => {
    const { inside, outside } = extractMediaBlocks(
      styleCss,
      "@media screen and (forced-colors: none)",
    );
    const insideText = inside.join("\n");

    const guardedTokens = [
      "caret-color: transparent",
      "[data-focus-ring][data-active]",
      "[data-selection-overlay][data-active]",
      "[data-spring-caret-bar][data-active]",
    ];
    for (const token of guardedTokens) {
      expect(insideText).toContain(token);
      expect(outside).not.toContain(token);
    }
  });

  it("keeps baseline prose underline rules zero-specificity and .bilingual-body block-level", () => {
    expect(styleCss).toContain(":where(.bilingual-body) {\n  display: block;\n}");
    expect(styleCss).toContain(
      ':where(article, main, .prose) :where(a:any-link:not([class*="inline-flex"]):not(.mc-btn))',
    );
    expect(styleCss).toContain(
      ':where(article, main, .prose)\n  :where(a:any-link[data-script="cjk"]:not([class*="inline-flex"]):not(.mc-btn))',
    );
    expect(styleCss).toMatch(/\[data-underlined\]\s*\{\s*text-decoration-line:\s*none;\s*\}/);
  });

  it("applies font-size-adjust: none and mono OpenType features to Minecraft mono surfaces", () => {
    const rules: Array<{ selector: string; body: string }> = [];
    const rulePattern = /([^{}]+)\{([^{}]*)\}/g;
    for (const match of mcCss.matchAll(rulePattern)) {
      rules.push({ selector: match[1] ?? "", body: match[2] ?? "" });
    }

    const targets = [".mc-export-pre", ".mc-overview-filename", ".mc-spec-file"];
    for (const target of targets) {
      const baseRule = rules.find(
        (r) =>
          r.selector.includes(target) &&
          r.body.includes("font-size-adjust: none") &&
          r.body.includes('"cv05" 1') &&
          r.body.includes('"cv08" 1') &&
          r.body.includes('"zero" 1'),
      );
      expect(baseRule, `missing base mono OpenType rule for ${target}`).toBeDefined();

      const cjkRule = rules.find(
        (r) =>
          r.selector.includes(target) &&
          r.selector.includes('[data-script="cjk"]') &&
          r.body.includes('"chws" 1'),
      );
      expect(cjkRule, `missing CJK chws mono rule for ${target}`).toBeDefined();
    }
  });
});
