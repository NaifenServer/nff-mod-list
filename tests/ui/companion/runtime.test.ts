import { describe, expect, it, vi } from "vitest";
import { getDefaultAnimationPack } from "../../../src/ui/companion/assets/index.js";
import {
  type CompanionElementLike,
  type CompanionRuntimeConfig,
  type CompanionRuntimeDomListenerHandlers,
  type CompanionRuntimeEnv,
  computeRigTransforms,
  createCompanionRuntime,
  createZeroPose,
  getActorDimensions,
  getRigKinematicsSpec,
  type PropRigHandles,
  type RectLike,
  RIG_PIXEL_UNIT,
  RIG_TORSO_HEIGHT_MC,
  type RigTransformTarget,
  scanCompanionSurfaces,
} from "../../../src/ui/companion/runtime.js";

function makeRect(left: number, top: number, width: number, height: number): RectLike {
  return {
    left,
    top,
    right: left + width,
    bottom: top + height,
    width,
    height,
  };
}

interface MockNode extends CompanionElementLike {
  selectorMatches: ReadonlySet<string>;
  childrenBySelector: Record<string, MockNode[]>;
  parentElement: MockNode | null;
}

function makeNode(
  rect: RectLike,
  options: {
    matches?: string[];
    parent?: MockNode | null;
    connected?: boolean;
  } = {},
): MockNode {
  const matchSet = new Set(options.matches ?? []);
  const childrenBySelector: Record<string, MockNode[]> = {};
  const node: MockNode = {
    isConnected: options.connected ?? true,
    parentElement: options.parent ?? null,
    selectorMatches: matchSet,
    childrenBySelector,
    getBoundingClientRect: () => rect,
    closest(selector: string) {
      let cur: MockNode | null = node;
      while (cur) {
        if (
          selector
            .split(",")
            .map((s) => s.trim())
            .some((s) => cur?.selectorMatches.has(s))
        ) {
          return cur;
        }
        cur = cur.parentElement;
      }
      return null;
    },
    querySelector(selector: string) {
      const list = node.querySelectorAll(selector);
      return list.length > 0 ? list[0] : null;
    },
    querySelectorAll(selector: string) {
      const exact = childrenBySelector[selector];
      if (exact) return exact;
      const tokens = selector.split(",").map((s) => s.trim());
      const out: MockNode[] = [];
      for (const token of tokens) {
        for (const item of childrenBySelector[token] ?? []) {
          if (!out.includes(item)) out.push(item);
        }
      }
      return out;
    },
  };
  return node;
}

function createFakeRig(): RigTransformTarget {
  return {
    head: { style: { transform: "" } },
    torso: { style: { transform: "" } },
    lArm: { style: { transform: "" } },
    rArm: { style: { transform: "" } },
    lLeg: { style: { transform: "" } },
    rLeg: { style: { transform: "" } },
    lShin: { style: { transform: "" } },
    rShin: { style: { transform: "" } },
  };
}

function createFakeEnv(overrides: Partial<CompanionRuntimeEnv> = {}) {
  let clockMs = 100;
  let nextRafId = 1;
  const pendingFrames = new Map<number, (now: number) => void>();
  const cancelledIds: number[] = [];
  let hidden = false;
  let domHandlers: CompanionRuntimeDomListenerHandlers | null = null;
  let resizeCallback: (() => void) | null = null;
  let resizeDisconnected = false;
  let listenersUnbound = false;
  const rig = createFakeRig();
  const buildRigSpy = vi.fn(() => rig);

  const env: CompanionRuntimeEnv = {
    now: () => clockMs,
    requestFrame: (cb) => {
      const id = nextRafId++;
      pendingFrames.set(id, cb);
      return id;
    },
    cancelFrame: (id) => {
      cancelledIds.push(id);
      pendingFrames.delete(id);
    },
    isDocumentHidden: () => hidden,
    observeResize: (_target, onResize) => {
      resizeCallback = onResize;
      return () => {
        resizeDisconnected = true;
      };
    },
    bindDomListeners: (handlers) => {
      domHandlers = handlers;
      return () => {
        listenersUnbound = true;
      };
    },
    loadSkin: async () => ({ canvas: {} as HTMLCanvasElement }),
    buildRig: buildRigSpy,
    createProps: () => ({}) as PropRigHandles,
    createBadgeParticles: () => [],
    ...overrides,
  };

  function flushNextFrame(advanceMs = 16): boolean {
    const first = pendingFrames.entries().next();
    if (first.done) return false;
    const [id, cb] = first.value;
    pendingFrames.delete(id);
    clockMs += advanceMs;
    cb(clockMs);
    return true;
  }

  return {
    env,
    rig,
    buildRigSpy,
    pendingFrames,
    cancelledIds,
    flushNextFrame,
    setHidden: (val: boolean) => {
      hidden = val;
    },
    setClock: (ms: number) => {
      clockMs = ms;
    },
    triggerScroll: () => domHandlers?.onGlobalScroll(),
    triggerResize: () => resizeCallback?.(),
    isResizeDisconnected: () => resizeDisconnected,
    isListenersUnbound: () => listenersUnbound,
  };
}

function createBaseConfig(overrides: Partial<CompanionRuntimeConfig> = {}): CompanionRuntimeConfig {
  return {
    size: "medium",
    behavior: "active",
    draggable: true,
    lookAtCursor: true,
    scrollReact: true,
    showShadow: true,
    showEmotes: true,
    reducedMotion: false,
    coarsePointer: false,
    skinPreset: "alex",
    customSkinDataUrl: null,
    slimArms: true,
    activeClips: getDefaultAnimationPack(),
    viewKey: "list:all:",
    emoteLabels: { greet: "Hi", shush: "Shh" },
    ...overrides,
  };
}

function createMockElements(stageEl: MockNode) {
  const tetherAttrs = new Map<string, string>();
  const capturedPointers: number[] = [];
  const releasedPointers: number[] = [];
  const actorEl = {
    style: { transform: "" },
    matches: () => false,
    setPointerCapture: (id: number) => capturedPointers.push(id),
    releasePointerCapture: (id: number) => releasedPointers.push(id),
  };
  const rigEl = { style: { transform: "" } };
  const shadowEl = { style: { opacity: "", transform: "" } };
  const sceneEl = { style: { perspectiveOrigin: "" } };
  const emoteEl = {
    style: { transform: "" },
    classList: {
      toggle: vi.fn(() => false),
      remove: vi.fn(),
    },
  };
  const emoteBubbleEl = { style: { display: "" }, textContent: "" };
  const dozeBubbleEl = {
    style: { display: "" },
    dataset: {} as Record<string, string | undefined>,
  };
  const tetherLineEl = {
    setAttribute: (name: string, value: string) => {
      tetherAttrs.set(name, value);
    },
  };

  return {
    elements: {
      stageEl,
      actorEl,
      sceneEl,
      rigEl,
      propStageEl: null,
      badgeParticleHostEl: null,
      shadowEl,
      emoteEl,
      emoteBubbleEl,
      dozeBubbleEl,
      tetherLineEl,
    },
    tetherAttrs,
    capturedPointers,
    releasedPointers,
  };
}

function parseTranslate3d(transform: string): [number, number, number] {
  const match = transform.match(/translate3d\(([-\d.]+)px,\s*([-\d.]+)px,\s*([-\d.]+)px\)/);
  if (!match) throw new Error(`No translate3d in "${transform}"`);
  return [Number(match[1]), Number(match[2]), Number(match[3])];
}

describe("scanCompanionSurfaces", () => {
  it("clips ledges, rows, and badges behind sticky headers or below scroll bottom and computes wall edge", () => {
    const stage = makeNode(makeRect(0, 0, 1000, 700));
    const scrollContainer = makeNode(makeRect(200, 100, 760, 400), {
      parent: stage,
      matches: ["[data-companion-scroll]"],
    });
    const stickyHeader = makeNode(makeRect(200, 100, 760, 40), {
      parent: scrollContainer,
      matches: ["thead", "[data-companion-sticky]"],
    });
    scrollContainer.childrenBySelector["thead, [data-companion-sticky]"] = [stickyHeader];

    // Sticky clip is top: max(100+8, 140+4) = 144, bottom: 500-16 = 484.
    const clippedLedge = makeNode(makeRect(220, 130, 200, 30), { parent: scrollContainer });
    const belowScrollLedge = makeNode(makeRect(220, 490, 200, 30), { parent: scrollContainer });
    const visibleLedge = makeNode(makeRect(220, 200, 200, 30), { parent: scrollContainer });
    const tooHighLedge = makeNode(makeRect(220, 60, 200, 30), { parent: stage });
    const standaloneLedge = makeNode(makeRect(500, 240, 240, 36), { parent: stage });

    const clippedRow = makeNode(makeRect(220, 140, 400, 36), { parent: scrollContainer });
    const visibleRow = makeNode(makeRect(220, 260, 400, 36), { parent: scrollContainer });
    const outsideScrollRow = makeNode(makeRect(220, 320, 400, 36), { parent: stage });

    const wall = makeNode(makeRect(0, 0, 220, 650), { parent: stage });

    const clippedBadge = makeNode(makeRect(260, 110, 60, 20), { parent: scrollContainer });
    const belowBadge = makeNode(makeRect(260, 490, 60, 20), { parent: scrollContainer });
    const offscreenBadge = makeNode(makeRect(1020, 200, 60, 20), { parent: stage });
    const visibleBadge = makeNode(makeRect(300, 300, 80, 24), { parent: scrollContainer });

    stage.childrenBySelector['[data-companion-surface="ledge"]'] = [
      clippedLedge,
      belowScrollLedge,
      visibleLedge,
      tooHighLedge,
      standaloneLedge,
    ];
    stage.childrenBySelector['[data-companion-surface="row"]'] = [
      clippedRow,
      visibleRow,
      outsideScrollRow,
    ];
    stage.childrenBySelector['[data-companion-surface="wall"]'] = [wall];
    stage.childrenBySelector['[data-slot="badge"], [data-companion-target="badge"]'] = [
      clippedBadge,
      belowBadge,
      offscreenBadge,
      visibleBadge,
    ];

    const snapshot = scanCompanionSurfaces(stage, 99);

    expect(snapshot.ledges).toHaveLength(3);
    expect(snapshot.ledges.map((l) => l.el)).toEqual([visibleLedge, standaloneLedge, visibleRow]);
    expect(snapshot.ledges[2]?.kind).toBe("row");

    expect(snapshot.sidebarEdgeX).toBe(220);

    expect(snapshot.badges).toEqual([
      { left: 300, right: 380, top: 300, bottom: 324, centerX: 340, centerY: 312 },
    ]);

    expect(snapshot.getScrollClipForElement(visibleRow)).toEqual({ top: 144, bottom: 484 });
    expect(snapshot.getScrollClipForElement(standaloneLedge)).toBeNull();
  });
});

describe("rig kinematics derivation", () => {
  it("derives shoulder height and slim/classic arm-twist radius from MC bone dimensions", () => {
    const slim = getRigKinematicsSpec(true);
    const classic = getRigKinematicsSpec(false);

    expect(slim.pixelUnit).toBe(RIG_PIXEL_UNIT);
    expect(slim.shoulderHeightPx).toBe(RIG_TORSO_HEIGHT_MC * RIG_PIXEL_UNIT);
    expect(slim.shoulderHeightPx).toBe(48);
    expect(slim.armTwistRadiusPx).toBe(22);

    expect(classic.shoulderHeightPx).toBe(48);
    expect(classic.armTwistRadiusPx).toBe(24);
  });

  it("shifts head and arms by shoulderHeightPx under torso Rx/Rz and armTwistRadiusPx under torso Ry", () => {
    const pitchPose = { ...createZeroPose(), scaleY: 1, torsoRx: 90 };
    const pitchTf = computeRigTransforms(pitchPose, 1.3, true);
    expect(parseTranslate3d(pitchTf.head)).toEqual([0, 48, -48]);
    expect(parseTranslate3d(pitchTf.lArm)).toEqual([0, 48, -48]);
    expect(parseTranslate3d(pitchTf.rArm)).toEqual([0, 48, -48]);

    const rollPose = { ...createZeroPose(), scaleY: 1, torsoRz: 90 };
    const rollTf = computeRigTransforms(rollPose, 1.3, true);
    expect(parseTranslate3d(rollTf.head)).toEqual([48, 48, 0]);
    expect(parseTranslate3d(rollTf.lArm)).toEqual([48, 48, 0]);
    expect(parseTranslate3d(rollTf.rArm)).toEqual([48, 48, 0]);

    const twistPose = { ...createZeroPose(), scaleY: 1, torsoRy: 90 };
    const slimTwist = computeRigTransforms(twistPose, 1.3, true);
    expect(parseTranslate3d(slimTwist.lArm)).toEqual([-22, 0, -22]);
    expect(parseTranslate3d(slimTwist.rArm)).toEqual([22, 0, 22]);

    const classicTwist = computeRigTransforms(twistPose, 1.3, false);
    expect(parseTranslate3d(classicTwist.lArm)).toEqual([-24, 0, -24]);
    expect(parseTranslate3d(classicTwist.rArm)).toEqual([24, 0, 24]);
  });

  it("projects computed transforms to rig DOM targets after skin load", async () => {
    const stage = makeNode(makeRect(0, 0, 800, 600));
    const { elements } = createMockElements(stage);
    const fake = createFakeEnv();
    const runtime = createCompanionRuntime({ env: fake.env });

    runtime.setElements(elements);
    runtime.updateConfig(createBaseConfig({ reducedMotion: true, slimArms: false }));
    runtime.mount();
    await Promise.resolve();

    expect(fake.buildRigSpy).toHaveBeenCalledTimes(1);
    expect(elements.rigEl.style.transform).toContain("scale3d(");
    expect(fake.rig.head.style.transform).toContain("translate3d(");
    expect(fake.rig.torso.style.transform).toContain("rotateX(");
    expect(fake.rig.lArm.style.transform).toContain("translate3d(");
    expect(fake.rig.rArm.style.transform).toContain("translate3d(");
    runtime.destroy();
  });
});

describe("createCompanionRuntime scheduling and interaction", () => {
  it("schedules frames in standard mode and cancels/parks calmly on reducedMotion", () => {
    const stage = makeNode(makeRect(0, 0, 800, 600));
    const { elements, tetherAttrs } = createMockElements(stage);
    const fake = createFakeEnv();
    const runtime = createCompanionRuntime({ env: fake.env });

    runtime.setElements(elements);
    runtime.updateConfig(createBaseConfig({ reducedMotion: false }));
    runtime.mount();

    expect(fake.pendingFrames.size).toBe(1);
    const pendingId = [...fake.pendingFrames.keys()][0];
    expect(fake.flushNextFrame(16)).toBe(true);
    expect(elements.actorEl.style.transform).toContain("translate3d(");
    expect(elements.rigEl.style.transform).toContain("scale3d(");
    expect(fake.pendingFrames.size).toBe(1);

    const nextPendingId = [...fake.pendingFrames.keys()][0];
    expect(nextPendingId).not.toBe(pendingId);

    runtime.updateConfig(createBaseConfig({ reducedMotion: true }));
    expect(fake.cancelledIds).toContain(nextPendingId);
    expect(fake.pendingFrames.size).toBe(0);
    expect(tetherAttrs.get("opacity")).toBe("0");

    const dims = getActorDimensions("medium");
    const expectedX = (800 - dims.actorW - 20).toFixed(1);
    const expectedY = (600 - dims.actorH).toFixed(1);
    expect(elements.actorEl.style.transform).toBe(`translate3d(${expectedX}px, ${expectedY}px, 0)`);

    // Zero additional frames should be queued under reduced motion.
    expect(fake.flushNextFrame(16)).toBe(false);

    runtime.destroy();
    expect(fake.isResizeDisconnected()).toBe(true);
    expect(fake.isListenersUnbound()).toBe(true);
  });

  it("throttles scroll surface rescans at 120ms and rescans immediately on invalidateSurfaces", () => {
    const stage = makeNode(makeRect(0, 0, 800, 600));
    const scanSpy = vi.spyOn(stage, "querySelectorAll");
    const { elements } = createMockElements(stage);
    const fake = createFakeEnv();
    const runtime = createCompanionRuntime({ env: fake.env });

    runtime.setElements(elements);
    runtime.updateConfig(createBaseConfig({ behavior: "still", reducedMotion: false }));
    runtime.mount();

    // Initial frame scans surfaces (3 querySelectorAll calls inside scanCompanionSurfaces).
    fake.flushNextFrame(16);
    const callsAfterFirst = scanSpy.mock.calls.length;
    expect(callsAfterFirst).toBeGreaterThan(0);

    // Scroll dirty within 120ms should NOT trigger rescan.
    fake.triggerScroll();
    fake.flushNextFrame(50);
    expect(scanSpy.mock.calls.length).toBe(callsAfterFirst);

    // After >=120ms since last scan, scroll dirty DOES trigger rescan.
    fake.flushNextFrame(80);
    const callsAfterThrottledScroll = scanSpy.mock.calls.length;
    expect(callsAfterThrottledScroll).toBeGreaterThan(callsAfterFirst);

    // Explicit invalidation bypasses throttle and rescans on the very next frame.
    runtime.invalidateSurfaces();
    fake.flushNextFrame(16);
    expect(scanSpy.mock.calls.length).toBeGreaterThan(callsAfterThrottledScroll);

    runtime.destroy();
  });

  it("respects draggable and reducedMotion in pointer handlers and cancels active drag", () => {
    const stage = makeNode(makeRect(0, 0, 800, 600));
    const { elements, capturedPointers, releasedPointers, tetherAttrs } = createMockElements(stage);
    const fake = createFakeEnv();
    const runtime = createCompanionRuntime({ env: fake.env });

    runtime.setElements(elements);
    runtime.updateConfig(createBaseConfig({ draggable: false, reducedMotion: false }));
    runtime.mount();
    fake.flushNextFrame(16);

    runtime.handlePointerDown({ button: 0, pointerId: 1, clientX: 730, clientY: 540 });
    expect(capturedPointers).toHaveLength(0);

    runtime.updateConfig(createBaseConfig({ draggable: true, reducedMotion: true }));
    runtime.handlePointerDown({ button: 0, pointerId: 2, clientX: 730, clientY: 540 });
    expect(capturedPointers).toHaveLength(0);

    runtime.updateConfig(createBaseConfig({ draggable: true, reducedMotion: false }));
    fake.flushNextFrame(16);
    const preventDefault = vi.fn();
    runtime.handlePointerDown({
      button: 0,
      pointerId: 3,
      clientX: 730,
      clientY: 540,
      preventDefault,
    });
    expect(preventDefault).toHaveBeenCalledTimes(1);
    expect(capturedPointers).toEqual([3]);

    runtime.handlePointerMove({ pointerId: 3, clientX: 745, clientY: 530 });
    fake.flushNextFrame(16);
    expect(tetherAttrs.get("opacity")).not.toBe("0");

    // Turning draggable off mid-drag cancels drag and hides tether.
    runtime.updateConfig(createBaseConfig({ draggable: false, reducedMotion: false }));
    expect(tetherAttrs.get("opacity")).toBe("0");

    runtime.handlePointerEnd({ pointerId: 3 });
    expect(releasedPointers).toEqual([3]);

    runtime.destroy();
  });

  it("ignores stale skin loads after destroy or newer skin config updates", async () => {
    const stage = makeNode(makeRect(0, 0, 800, 600));
    const { elements } = createMockElements(stage);
    const resolvers: Array<(value: { canvas: HTMLCanvasElement } | null) => void> = [];
    const fake = createFakeEnv({
      loadSkin: () =>
        new Promise((resolve) => {
          resolvers.push(resolve);
        }),
    });
    const runtime = createCompanionRuntime({ env: fake.env });

    runtime.setElements(elements);
    runtime.updateConfig(createBaseConfig({ skinPreset: "alex", slimArms: true }));
    runtime.mount();
    expect(resolvers).toHaveLength(1);

    runtime.updateConfig(createBaseConfig({ skinPreset: "steve", slimArms: false }));
    expect(resolvers).toHaveLength(2);

    // Resolve first (stale) skin load -> ignored.
    resolvers[0]({ canvas: {} as HTMLCanvasElement });
    await Promise.resolve();
    expect(fake.buildRigSpy).toHaveBeenCalledTimes(0);

    // Resolve second (current) skin load -> applied.
    resolvers[1]({ canvas: {} as HTMLCanvasElement });
    await Promise.resolve();
    expect(fake.buildRigSpy).toHaveBeenCalledTimes(1);

    // Destroy invalidates subsequent in-flight loads.
    runtime.updateConfig(createBaseConfig({ skinPreset: "naifen", slimArms: false }));
    expect(resolvers).toHaveLength(3);
    runtime.destroy();
    resolvers[2]({ canvas: {} as HTMLCanvasElement });
    await Promise.resolve();
    expect(fake.buildRigSpy).toHaveBeenCalledTimes(1);
  });
});
