import { afterEach, describe, expect, it, vi } from "vitest";
import { getDefaultAnimationPack } from "../../../src/ui/companion/assets/index.js";
import {
  ACTOR_H,
  ACTOR_W,
  type AnchorHandle,
  type CompanionFrameResult,
  type CompanionSimulation,
  type CompanionState,
  type CompanionStepOptions,
  createCompanionSimulation,
  getActorDimensions,
  type SurfaceSnapshot,
} from "../../../src/ui/companion/runtime.js";

const clips = getDefaultAnimationPack();

function createSurfaces(overrides: Partial<SurfaceSnapshot> = {}): SurfaceSnapshot {
  return {
    sRect: { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 },
    ledges: [],
    sidebarEdgeX: null,
    getScrollClipForElement: () => null,
    ...overrides,
  };
}

function makeAnchor(
  left: number,
  top: number,
  width: number,
  height: number,
  connected = true,
): AnchorHandle {
  return {
    isConnected: connected,
    getBoundingClientRect: () => ({
      left,
      top,
      right: left + width,
      bottom: top + height,
      width,
      height,
    }),
  };
}

function withFixedRandom<T>(values: readonly number[], fn: () => T): T {
  let idx = 0;
  const spy = vi.spyOn(Math, "random").mockImplementation(() => {
    const val = values[Math.min(idx, values.length - 1)] ?? 0;
    idx += 1;
    return val;
  });
  try {
    return fn();
  } finally {
    spy.mockRestore();
  }
}

function stepFrames(
  sim: CompanionSimulation,
  surfaces: SurfaceSnapshot,
  opts: CompanionStepOptions,
  count: number,
  dt = 0.016,
): CompanionFrameResult {
  let last: CompanionFrameResult | null = null;
  for (let i = 0; i < count; i++) {
    last = sim.step(dt, surfaces, clips, opts);
  }
  if (!last) throw new Error("stepFrames requires count >= 1");
  return last;
}

function stepUntil(
  sim: CompanionSimulation,
  surfaces: SurfaceSnapshot,
  opts: CompanionStepOptions,
  predicate: (sim: CompanionSimulation, frame: CompanionFrameResult) => boolean,
  maxSteps = 400,
  dt = 0.016,
): { matched: boolean; frame: CompanionFrameResult; steps: number } {
  let frame = sim.step(dt, surfaces, clips, opts);
  if (predicate(sim, frame)) return { matched: true, frame, steps: 1 };
  for (let i = 2; i <= maxSteps; i++) {
    frame = sim.step(dt, surfaces, clips, opts);
    if (predicate(sim, frame)) return { matched: true, frame, steps: i };
  }
  return { matched: false, frame, steps: maxSteps };
}

function spawnIdle(
  surfaces: SurfaceSnapshot,
  opts: { actorW?: number; actorH?: number } = {},
): CompanionSimulation {
  const actorW = opts.actorW ?? ACTOR_W;
  const actorH = opts.actorH ?? ACTOR_H;
  const sim = createCompanionSimulation();
  withFixedRandom([0.0], () => {
    sim.placeOnInitialSurface(surfaces, actorW, actorH, true);
  });
  return sim;
}

/**
 * Deterministically triggers a target behavior from idle via Math.random rolls
 * on the public simulation step loop (zero private state setters).
 */
function spawnInState(
  target: CompanionState,
  surfaces: SurfaceSnapshot,
  opts: {
    actorW?: number;
    actorH?: number;
    behavior?: CompanionStepOptions["behavior"];
    subRoll?: number;
    facingRoll?: number;
  } = {},
): { sim: CompanionSimulation; frame: CompanionFrameResult } {
  const actorW = opts.actorW ?? ACTOR_W;
  const actorH = opts.actorH ?? ACTOR_H;
  const behavior = opts.behavior ?? "active";
  const subRoll = opts.subRoll ?? 0.1;
  const facingRoll = opts.facingRoll ?? 0.9; // >= 0.5 -> facing = 1? wait: < 0.5 => 1, >= 0.5 => -1
  const steps = 80;

  for (let k = 0; k < steps; k++) {
    const pickRoll = (k + 0.5) / steps;
    const sim = spawnIdle(surfaces, { actorW, actorH });
    const frame = withFixedRandom([pickRoll, subRoll, facingRoll, 0.5], () =>
      sim.step(1.5, surfaces, clips, {
        reducedMotion: false,
        behavior,
        actorW,
        actorH,
        lookAtCursor: false,
      }),
    );
    if (sim.state === target) {
      return { sim, frame };
    }
  }
  throw new Error(`Could not reach state "${target}" from idle in ${steps} deterministic rolls`);
}

function dragToPosition(
  sim: CompanionSimulation,
  surfaces: SurfaceSnapshot,
  targetX: number,
  targetY: number,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): void {
  const startCenterX = sim.x + actorW / 2;
  const startCenterY = sim.y + actorH / 2;
  sim.beginDrag(startCenterX, startCenterY, actorW, actorH);
  // Pull far enough past resist threshold to enter dragged state.
  sim.updateDrag(startCenterX + 120, startCenterY);
  stepUntil(
    sim,
    surfaces,
    { reducedMotion: false, actorW, actorH },
    (s) => s.state === "dragged",
    20,
    0.016,
  );
  sim.updateDrag(targetX + actorW / 2, targetY + actorH / 2);
  stepFrames(sim, surfaces, { reducedMotion: false, actorW, actorH }, 60, 0.016);
}

describe("companion simulation", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("parks companion calmly on bottom-right floor with neutral pose under reduced motion", () => {
    const surfaces = createSurfaces();
    const sim = spawnIdle(surfaces);
    sim.setPointer(sim.x + 150, sim.y - 40);

    const frame = sim.step(0.016, surfaces, clips, {
      reducedMotion: true,
      lookAtCursor: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });

    expect(frame.tether.visible).toBe(false);
    expect(sim.state).toBe("idle");
    expect(sim.surface).toBe("floor");
    expect(sim.x).toBe(800 - ACTOR_W - 20);
    expect(sim.y).toBe(600 - ACTOR_H);
    expect(frame.pose.headRy).toBe(0);
    expect(frame.pose.headRx).toBe(0);
    expect(frame.pose.lArmRx).toBe(0);
    expect(frame.pose.rArmRx).toBe(0);
    expect(frame.pose.lLegRx).toBe(0);
    expect(frame.pose.rLegRx).toBe(0);
    expect(frame.pose.bodyRy).toBe(24 * sim.facing);
  });

  it("lands on floor and ledges across all 4 actor sizes after drag release", () => {
    expect(getActorDimensions("small")).toEqual({ scale: 0.975, actorW: 49, actorH: 74 });
    expect(getActorDimensions("medium")).toEqual({ scale: 1.3, actorW: 65, actorH: 99 });
    expect(getActorDimensions("large")).toEqual({ scale: 1.625, actorW: 81, actorH: 124 });
    expect(getActorDimensions("xlarge")).toEqual({ scale: 1.95, actorW: 98, actorH: 148 });

    for (const size of ["small", "medium", "large", "xlarge"] as const) {
      const { actorW, actorH } = getActorDimensions(size);
      const anchor = makeAnchor(100, 320, 360, 40);
      const surfaces = createSurfaces({
        ledges: [{ el: anchor, kind: "ledge", left: 100, right: 460, top: 320 }],
      });
      const sim = spawnIdle(surfaces, { actorW, actorH });
      dragToPosition(sim, surfaces, 220, 80, actorW, actorH);
      sim.endDrag();
      expect(sim.state).toBe("fall");
      expect(sim.isAirborne).toBe(true);

      const landed = stepUntil(
        sim,
        surfaces,
        { reducedMotion: false, actorW, actorH },
        (s) => s.state === "land",
        180,
        0.016,
      );
      expect(landed.matched).toBe(true);
      expect(sim.surface).toBe("ledge");
      expect(sim.anchorEl).toBe(anchor);
      expect(sim.y).toBe(320 - actorH);
    }
  });

  it("applies frame-rate independent air drag while falling", () => {
    const surfaces = createSurfaces();
    const sim60 = spawnIdle(surfaces);
    const sim120 = spawnIdle(surfaces);

    for (const s of [sim60, sim120]) {
      dragToPosition(s, surfaces, 200, 80);
      s.updateDrag(420, 80);
      s.step(0.016, surfaces, clips, { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H });
      s.endDrag();
    }

    const startVx = sim60.vx;
    expect(sim120.vx).toBeCloseTo(startVx, 5);
    expect(Math.abs(startVx)).toBeGreaterThan(20);

    stepFrames(
      sim60,
      surfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      10,
      0.016,
    );
    stepFrames(
      sim120,
      surfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      20,
      0.008,
    );

    expect(sim60.vx).toBeCloseTo(sim120.vx, 5);
  });

  it("handles resist_drag tether colors, dragged snap without teleporting, cancel, release, and spring settle", () => {
    const surfaces = createSurfaces();
    const sim = spawnIdle(surfaces);
    const startX = sim.x;
    const startY = sim.y;

    // Small pull shows themed tether in resist_drag.
    sim.beginDrag(startX + ACTOR_W / 2 + 30, startY + ACTOR_H / 2, ACTOR_W, ACTOR_H);
    const lowFrame = sim.step(0.016, surfaces, clips, {
      reducedMotion: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(sim.state).toBe("resist_drag");
    expect(lowFrame.tether.visible).toBe(true);
    expect(lowFrame.tether.color).toBe("var(--companion-tether)");

    // Sustained tension switches tether to warn token.
    sim.updateDrag(startX + ACTOR_W / 2 + 78, startY + ACTOR_H / 2);
    const warnFrame = stepFrames(
      sim,
      surfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      2,
      0.016,
    );
    expect(sim.state).toBe("resist_drag");
    expect(warnFrame.tether.visible).toBe(true);
    expect(warnFrame.tether.color).toBe("var(--companion-tether-warn)");

    // Canceling drag returns to idle and spring decays smoothly to zero.
    expect(sim.cancelDrag()).toBe(true);
    expect(sim.state).toBe("idle");
    expect(sim.drag.resistTension).toBe(0);
    expect(Math.abs(sim.drag.springX)).toBeGreaterThan(0.05);
    stepFrames(
      sim,
      surfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      120,
      0.016,
    );
    expect(sim.drag.springX).toBe(0);
    expect(sim.drag.springVx).toBe(0);

    // Big pull snaps resist_drag -> dragged without teleporting.
    const beforeBigPullX = sim.x;
    sim.beginDrag(beforeBigPullX + ACTOR_W / 2 + 120, sim.y + ACTOR_H / 2, ACTOR_W, ACTOR_H);
    sim.step(0.016, surfaces, clips, { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H });
    expect(sim.state).toBe("dragged");
    expect(sim.surface).toBe("air");
    expect(sim.drag.springX).toBe(0);
    expect(sim.x).toBeGreaterThan(beforeBigPullX);
    expect(sim.x).toBeLessThan(beforeBigPullX + 5);

    // Ending drag from dragged detaches to fall.
    expect(sim.endDrag()).toBe(false);
    expect(sim.state).toBe("fall");
  });

  it("handles anchor disconnect, scroll micro-riding, scroll detach, clip exit, resize clamp, and view change", () => {
    let rowTop = 260;
    let connected = true;
    const rowEl: AnchorHandle = {
      isConnected: true,
      getBoundingClientRect: () => ({
        left: 120,
        top: rowTop,
        right: 480,
        bottom: rowTop + 44,
        width: 360,
        height: 44,
      }),
    };
    const lowerRowEl = makeAnchor(120, 380, 360, 44);
    const surfaces = createSurfaces({
      scrollEl: rowEl,
      ledges: [
        { el: rowEl, kind: "row", left: 120, right: 480, top: rowTop },
        { el: lowerRowEl, kind: "row", left: 120, right: 480, top: 380 },
      ],
      getScrollClipForElement: () => ({ top: 100, bottom: 520 }),
    });

    // Micro scroll rides cleanly.
    const rider = spawnIdle(surfaces);
    rider.step(0.016, surfaces, clips, {
      reducedMotion: false,
      scrollReact: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    rowTop -= 4;
    surfaces.ledges[0].top = rowTop;
    rider.step(0.05, surfaces, clips, {
      reducedMotion: false,
      scrollReact: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(rider.state).toBe("idle");
    expect(rider.y).toBe(rowTop - ACTOR_H);

    // Large scroll down detaches to fall (never edge_grab) and lands on lower ledge.
    rowTop -= 20;
    surfaces.ledges[0].top = rowTop;
    rider.step(0.016, surfaces, clips, {
      reducedMotion: false,
      scrollReact: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(rider.state).toBe("fall");
    const landed = stepUntil(
      rider,
      surfaces,
      { reducedMotion: false, scrollReact: true, actorW: ACTOR_W, actorH: ACTOR_H },
      (s) => {
        expect(s.state).not.toBe("edge_grab");
        return s.state === "land";
      },
      120,
      0.016,
    );
    expect(landed.matched).toBe(true);

    // scrollReact: false rides past scroll deltas until exiting clip, then falls.
    rowTop = 260;
    surfaces.ledges[0].top = rowTop;
    const calm = spawnIdle(surfaces);
    calm.step(0.016, surfaces, clips, {
      reducedMotion: false,
      scrollReact: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    rowTop += 40;
    calm.step(0.016, surfaces, clips, {
      reducedMotion: false,
      scrollReact: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(calm.state).toBe("idle");
    expect(calm.y).toBe(rowTop - ACTOR_H);
    rowTop = 70;
    calm.step(0.016, surfaces, clips, {
      reducedMotion: false,
      scrollReact: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(calm.state).toBe("fall");

    // Anchor disconnect detaches to fall.
    rowTop = 260;
    const disconnectedAnchor: AnchorHandle = {
      get isConnected() {
        return connected;
      },
      getBoundingClientRect: () => ({
        left: 120,
        top: 260,
        right: 480,
        bottom: 304,
        width: 360,
        height: 44,
      }),
    };
    const discSurfaces = createSurfaces({ scrollEl: disconnectedAnchor });
    const discSim = spawnIdle(discSurfaces);
    connected = false;
    discSim.step(0.016, discSurfaces, clips, {
      reducedMotion: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(discSim.state).toBe("fall");
    expect(discSim.anchorEl).toBeNull();
    expect(discSim.surface).toBe("air");

    // Resize clamping keeps companion inside stage.
    const clampSim = spawnIdle(createSurfaces());
    clampSim.syncOnResize(
      { sRect: { left: 0, top: 0, right: 300, bottom: 250, width: 300, height: 250 } },
      ACTOR_W,
      ACTOR_H,
    );
    expect(clampSim.x).toBeLessThanOrEqual(300 - ACTOR_W);
    expect(clampSim.y).toBe(250 - ACTOR_H);

    // View change detaches anchored companion to fall.
    const viewSurfaces = createSurfaces({ scrollEl: makeAnchor(120, 260, 360, 44) });
    const viewSim = spawnIdle(viewSurfaces);
    expect(viewSim.anchorEl).not.toBeNull();
    viewSim.detachOnViewChange();
    expect(viewSim.anchorEl).toBeNull();
    expect(viewSim.state).toBe("fall");
  });

  it("walks, climbs walls/ledges, and executes mid_climb up (edge_grab -> mantle) and down (climb_down)", () => {
    const upperRow = makeAnchor(120, 190, 360, 44);
    const lowerRow = makeAnchor(120, 260, 360, 44);
    const surfaces = createSurfaces({
      scrollEl: lowerRow,
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 190 },
        { el: lowerRow, kind: "row", left: 120, right: 480, top: 260 },
      ],
    });

    // Mid-climb UP -> edge_grab -> mantle -> upperRow.
    const { sim: upSim } = spawnInState("edge_grab", surfaces, { subRoll: 0.1 });
    expect(upSim.anchorEl).toBe(upperRow);
    let sawMantle = false;
    const reachedUpper = stepUntil(
      upSim,
      surfaces,
      { reducedMotion: false, behavior: "still", actorW: ACTOR_W, actorH: ACTOR_H },
      (s) => {
        if (s.state === "mantle") sawMantle = true;
        return sawMantle && s.state === "idle";
      },
      160,
      0.02,
    );
    expect(sawMantle).toBe(true);
    expect(reachedUpper.matched).toBe(true);
    expect(upSim.anchorEl).toBe(upperRow);
    expect(upSim.y).toBe(190 - ACTOR_H);

    // Mid-climb DOWN from upperRow to lowerRow via climb_down.
    const downSurfaces = createSurfaces({
      scrollEl: upperRow,
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 190 },
        { el: lowerRow, kind: "row", left: 120, right: 480, top: 260 },
      ],
    });
    const { sim: downSim } = spawnInState("climb_down", downSurfaces, { subRoll: 0.1 });
    expect(downSim.state).toBe("climb_down");
    const reachedLower = stepUntil(
      downSim,
      downSurfaces,
      { reducedMotion: false, behavior: "still", actorW: ACTOR_W, actorH: ACTOR_H },
      (s) => s.state === "land",
      120,
      0.02,
    );
    expect(reachedLower.matched).toBe(true);
    expect(downSim.anchorEl).toBe(lowerRow);
    expect(downSim.y).toBe(260 - ACTOR_H);

    // Edge climb route: walk -> mount_wall -> climb.
    const singleLedge = makeAnchor(100, 260, 260, 120);
    const climbSurfaces = createSurfaces({
      scrollEl: singleLedge,
      ledges: [{ el: singleLedge, kind: "ledge", left: 100, right: 360, top: 260 }],
    });
    const { sim: climber } = spawnInState("walk", climbSurfaces, {
      facingRoll: 0.9,
      subRoll: 0.1,
    });
    const climbed = withFixedRandom([0.1, 0.1, 0.1], () =>
      stepUntil(
        climber,
        climbSurfaces,
        { reducedMotion: false, behavior: "active", actorW: ACTOR_W, actorH: ACTOR_H },
        (s) => s.state === "mount_wall" || s.state === "climb",
        300,
        0.05,
      ),
    );
    expect(climbed.matched).toBe(true);
  });

  it("reverses at ledge edge under calm behavior instead of climbing and stays idle under still", () => {
    const ledge = makeAnchor(100, 260, 220, 120);
    const surfaces = createSurfaces({
      scrollEl: ledge,
      ledges: [{ el: ledge, kind: "ledge", left: 100, right: 320, top: 260 }],
    });

    // Calm behavior walks to edge and reverses facing instead of mounting wall.
    const { sim: calmSim } = spawnInState("walk", surfaces, {
      behavior: "calm",
      facingRoll: 0.9,
    });
    let reversed = false;
    const initialFacing = calmSim.facing;
    withFixedRandom([0.99], () => {
      for (let i = 0; i < 120 && calmSim.state === "walk"; i++) {
        calmSim.step(0.05, surfaces, clips, {
          reducedMotion: false,
          behavior: "calm",
          actorW: ACTOR_W,
          actorH: ACTOR_H,
        });
        expect(calmSim.state).not.toBe("mount_wall");
        expect(calmSim.state).not.toBe("climb");
        if (calmSim.facing !== initialFacing) {
          reversed = true;
          break;
        }
      }
    });
    expect(reversed).toBe(true);

    // Still behavior stays idle and never wanders, while finishing airborne jump safely.
    const floorSurfaces = createSurfaces();
    const { sim: jumper } = spawnInState("jump", floorSurfaces);
    stepFrames(
      jumper,
      floorSurfaces,
      { reducedMotion: false, behavior: "active", actorW: ACTOR_W, actorH: ACTOR_H },
      4,
      0.016,
    );
    expect(jumper.state).toBe("jump");
    const settled = stepUntil(
      jumper,
      floorSurfaces,
      { reducedMotion: false, behavior: "still", actorW: ACTOR_W, actorH: ACTOR_H },
      (s) => s.state === "idle",
      240,
      0.016,
    );
    expect(settled.matched).toBe(true);
    expect(jumper.surface).toBe("floor");
    const parkedX = jumper.x;
    jumper.step(10, floorSurfaces, clips, {
      reducedMotion: false,
      behavior: "still",
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(jumper.state).toBe("idle");
    expect(jumper.x).toBe(parkedX);
  });

  it("handles hover pause across walk/sneak/crawl, jump, edge_grab/mantle, climb, drag, and stationary animations", () => {
    const floorSurfaces = createSurfaces();

    // Stops walk, sneak, crawl immediately on hover.
    for (const moveState of ["walk", "sneak", "crawl"] as const) {
      const { sim } = spawnInState(moveState, floorSurfaces);
      const startX = sim.x;
      sim.step(0.2, floorSurfaces, clips, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
      });
      expect(sim.state).toBe("idle");
      expect(sim.x).toBe(startX);
      expect(sim.y).toBe(600 - ACTOR_H);
    }

    // Finishes jump -> fall -> land -> idle when hovered.
    const { sim: jumper } = spawnInState("jump", floorSurfaces);
    const jumpDone = stepUntil(
      jumper,
      floorSurfaces,
      { reducedMotion: false, behavior: "active", hovered: true, actorW: ACTOR_W, actorH: ACTOR_H },
      (s) => s.state === "idle",
      220,
      0.016,
    );
    expect(jumpDone.matched).toBe(true);
    expect(jumper.surface).toBe("floor");

    // Finishes edge_grab -> mantle -> idle when hovered.
    const upperRow = makeAnchor(120, 190, 360, 44);
    const lowerRow = makeAnchor(120, 260, 360, 44);
    const stacked = createSurfaces({
      scrollEl: lowerRow,
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 190 },
        { el: lowerRow, kind: "row", left: 120, right: 480, top: 260 },
      ],
    });
    const { sim: grabber } = spawnInState("edge_grab", stacked, { subRoll: 0.1 });
    let sawMantle = false;
    const grabDone = stepUntil(
      grabber,
      stacked,
      { reducedMotion: false, behavior: "active", hovered: true, actorW: ACTOR_W, actorH: ACTOR_H },
      (s) => {
        if (s.state === "mantle") sawMantle = true;
        return s.state === "idle";
      },
      220,
      0.016,
    );
    expect(sawMantle).toBe(true);
    expect(grabDone.matched).toBe(true);
    expect(grabber.anchorEl).toBe(upperRow);

    // Freezes climb while hovered and resumes on unhover.
    const singleLedge = makeAnchor(100, 260, 260, 120);
    const climbSurfaces = createSurfaces({
      scrollEl: singleLedge,
      ledges: [{ el: singleLedge, kind: "ledge", left: 100, right: 360, top: 260 }],
    });
    const { sim: climber } = spawnInState("walk", climbSurfaces, {
      facingRoll: 0.9,
      subRoll: 0.1,
    });
    withFixedRandom([0.1, 0.1, 0.1], () => {
      stepUntil(
        climber,
        climbSurfaces,
        { reducedMotion: false, behavior: "active", actorW: ACTOR_W, actorH: ACTOR_H },
        (s) => s.state === "climb",
        300,
        0.04,
      );
    });
    expect(climber.state).toBe("climb");
    const climbStartX = climber.x;
    const climbStartY = climber.y;
    const climbStartTime = climber.stateTime;
    climber.step(0.25, climbSurfaces, clips, {
      reducedMotion: false,
      behavior: "active",
      hovered: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(climber.state).toBe("climb");
    expect(climber.x).toBe(climbStartX);
    expect(climber.y).toBe(climbStartY);
    expect(climber.stateTime).toBe(climbStartTime);
    climber.step(0.25, climbSurfaces, clips, {
      reducedMotion: false,
      behavior: "active",
      hovered: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(climber.y).not.toBe(climbStartY);
    expect(climber.stateTime).toBeGreaterThan(climbStartTime);

    // Keeps drag working while hovered.
    const dragger = spawnIdle(floorSurfaces);
    dragger.beginDrag(dragger.x + ACTOR_W / 2 + 40, dragger.y + ACTOR_H / 2, ACTOR_W, ACTOR_H);
    const dragFrame = dragger.step(0.016, floorSurfaces, clips, {
      reducedMotion: false,
      hovered: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(dragger.state).toBe("resist_drag");
    expect(dragFrame.tether.visible).toBe(true);

    // Plays stationary animations while hovered without moving or entering movement/doze states.
    const { sim: crafter } = spawnInState("craft", floorSurfaces);
    const craftX = crafter.x;
    const craftY = crafter.y;
    const forbidden = new Set<CompanionState>([
      "walk",
      "sneak",
      "crawl",
      "jump",
      "climb",
      "mount_wall",
      "mantle",
      "edge_grab",
      "climb_down",
      "doze",
      "snooze_1",
      "snooze_2",
      "sleep",
    ]);
    for (let i = 0; i < 200; i++) {
      crafter.step(0.1, floorSurfaces, clips, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
        lookAtCursor: true,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
      });
      expect(forbidden.has(crafter.state)).toBe(false);
      expect(crafter.x).toBe(craftX);
      expect(crafter.y).toBe(craftY);
    }
  });

  it("supports cursor look-at, doze/sleep wake, and keeps nod head animation independent", () => {
    const surfaces = createSurfaces();

    // Head glance responds to lookAtCursor flag.
    const noLook = spawnIdle(surfaces);
    const withLook = spawnIdle(surfaces);
    noLook.setPointer(noLook.x + 120, noLook.y - 40);
    withLook.setPointer(withLook.x + 120, withLook.y - 40);
    const frameNoLook = noLook.step(0.1, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    const frameWithLook = withLook.step(0.1, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(frameNoLook.pose.headRy).not.toBe(frameWithLook.pose.headRy);

    // Sleep does not wake when lookAtCursor is false, wakes when true.
    const { sim: sleeperNoLook } = spawnInState("sleep", surfaces);
    sleeperNoLook.setPointer(sleeperNoLook.x + ACTOR_W / 2 + 10, sleeperNoLook.y + 14);
    sleeperNoLook.step(0.016, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(sleeperNoLook.state).toBe("sleep");

    const { sim: sleeperLook } = spawnInState("sleep", surfaces);
    sleeperLook.setPointer(sleeperLook.x + ACTOR_W / 2 + 10, sleeperLook.y + 14);
    sleeperLook.step(0.016, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(sleeperLook.state).toBe("idle");

    // Doze wakes on cursor proximity when lookAtCursor is true.
    const { sim: dozer } = spawnInState("doze", surfaces);
    dozer.setPointer(dozer.x + ACTOR_W / 2 + 10, dozer.y + 14);
    dozer.step(0.016, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(dozer.state).toBe("idle");

    // Nod head animation stays independent of cursor look-at.
    const { sim: nodder } = spawnInState("nod", surfaces);
    nodder.setPointer(nodder.x + 120, nodder.y - 40);
    // Advance until nod peak (stateTime ~= 0.25s).
    const nodFrame = nodder.step(0.25, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(nodFrame.pose.headRx).toBeLessThan(-10);
    expect(Math.abs(nodFrame.pose.headRy)).toBeLessThan(15);
  });

  it("emits greet, shush, and looping 3-Z doze emotes", () => {
    const surfaces = createSurfaces();

    const { sim: greeter } = spawnInState("greet", surfaces);
    expect(
      greeter.step(0.016, surfaces, clips, {
        reducedMotion: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
        timeSec: 0,
      }).emote,
    ).toEqual({ kind: "bubble", key: "greet" });

    const { sim: shusher } = spawnInState("shush", surfaces);
    expect(
      shusher.step(0.016, surfaces, clips, {
        reducedMotion: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
        timeSec: 0,
      }).emote,
    ).toEqual({ kind: "bubble", key: "shush" });

    const { sim: dozer } = spawnInState("doze", surfaces);
    expect(
      dozer.step(0.016, surfaces, clips, {
        reducedMotion: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
        timeSec: 0.1,
      }).emote,
    ).toEqual({ kind: "doze", count: 1 });
    expect(
      dozer.step(0.016, surfaces, clips, {
        reducedMotion: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
        timeSec: 0.7,
      }).emote,
    ).toEqual({ kind: "doze", count: 2 });
    expect(
      dozer.step(0.016, surfaces, clips, {
        reducedMotion: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
        timeSec: 1.3,
      }).emote,
    ).toEqual({ kind: "doze", count: 3 });
    expect(
      dozer.step(0.016, surfaces, clips, {
        reducedMotion: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
        timeSec: 1.9,
      }).emote,
    ).toEqual({ kind: "doze", count: 1 });
  });

  it("sequences sleep bed slide-in/lying/slide-out and smoothly fades out exiting prop on interrupt", () => {
    const surfaces = createSurfaces();
    const { sim } = spawnInState("sleep", surfaces);

    // Wait for bed to slide fully in and companion to lie down.
    const lying = stepUntil(
      sim,
      surfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H, timeSec: 0.7 },
      (s, f) =>
        s.state === "sleep" && f.prop.kind === "bed" && f.prop.appear >= 0.99 && s.stateTime >= 1.2,
      100,
      0.02,
    );
    expect(lying.matched).toBe(true);
    expect(lying.frame.prop.kind).toBe("bed");
    expect(lying.frame.emote).toEqual({ kind: "doze", count: 2 });

    // Interrupt sleep via cursor hover wake -> idle, bed fades out smoothly.
    sim.setPointer(sim.x + ACTOR_W / 2 + 8, sim.y + ACTOR_H / 2);
    const interrupted = sim.step(0.016, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: true,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(sim.state).toBe("idle");
    expect(interrupted.prop.kind).toBe("bed");
    expect(interrupted.prop.appear).toBeGreaterThan(0.8);

    const midFade = sim.step(0.2, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(midFade.prop.kind).toBe("bed");
    expect(midFade.prop.appear).toBeGreaterThan(0.2);
    expect(midFade.prop.appear).toBeLessThan(0.7);

    const doneFade = sim.step(0.35, surfaces, clips, {
      reducedMotion: false,
      lookAtCursor: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(doneFade.prop.kind).toBe("none");
    expect(doneFade.prop.appear).toBe(0);
  });

  it("targets nearby badge when mining or falls back to grass block with crack stages, and animates craft/chest", () => {
    const baseFloor = spawnIdle(createSurfaces());
    const badgeSurfaces = createSurfaces({
      badges: [
        {
          left: baseFloor.x + 35,
          right: baseFloor.x + 75,
          top: baseFloor.y + 20,
          bottom: baseFloor.y + 40,
          centerX: baseFloor.x + 55,
          centerY: baseFloor.y + 30,
        },
      ],
    });
    const { sim: badgeMiner } = spawnInState("mine", badgeSurfaces);
    expect(badgeMiner.mineTarget).toBe("badge");
    const badgeHit = stepUntil(
      badgeMiner,
      badgeSurfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      (s, f) => s.state === "mine" && f.prop.particlePhase > 0,
      60,
      0.02,
    );
    expect(badgeHit.matched).toBe(true);
    expect(badgeHit.frame.prop.handheld).toBe("diamond_pickaxe");
    expect(badgeHit.frame.prop.kind).toBe("none");
    expect(badgeHit.frame.prop.particleTheme).toBe("badge");

    // Grass fallback with crack progression.
    const noBadgeSurfaces = createSurfaces({ badges: [] });
    const { sim: grassMiner } = spawnInState("mine", noBadgeSurfaces);
    expect(grassMiner.mineTarget).toBe("grass");
    const crack0 = grassMiner.step(0.3, noBadgeSurfaces, clips, {
      reducedMotion: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(crack0.prop.kind).toBe("grass");
    expect(crack0.prop.crackStage).toBe(0);
    const later = stepFrames(
      grassMiner,
      noBadgeSurfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      12,
      0.2,
    );
    expect(later.prop.kind === "grass" ? later.prop.crackStage : 3).toBeGreaterThanOrEqual(2);

    // Workbench craft prop.
    const { sim: crafter } = spawnInState("craft", noBadgeSurfaces);
    const woodBurst = stepUntil(
      crafter,
      noBadgeSurfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      (s, f) => s.state === "craft" && f.prop.particleTheme === "wood" && f.prop.particlePhase > 0,
      100,
      0.02,
    );
    expect(woodBurst.matched).toBe(true);

    // Chest lid open/rummage/close sequence.
    const { sim: chester } = spawnInState("chest", noBadgeSurfaces);
    const closed = chester.step(0.2, noBadgeSurfaces, clips, {
      reducedMotion: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(closed.prop.kind).toBe("chest");
    expect(closed.prop.chestLidDeg).toBe(0);
    const opened = stepUntil(
      chester,
      noBadgeSurfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      (s, f) => s.state === "chest" && f.prop.chestLidDeg > 80,
      100,
      0.02,
    );
    expect(opened.matched).toBe(true);
    const reclosed = stepUntil(
      chester,
      noBadgeSurfaces,
      { reducedMotion: false, actorW: ACTOR_W, actorH: ACTOR_H },
      (s, f) => s.state === "chest" && f.prop.chestLidDeg === 0,
      180,
      0.02,
    );
    expect(reclosed.matched).toBe(true);
  });

  it("distinguishes sit_1 vs sit_2, never picks sit_2/snooze_2 on floor, and avoids narrow-ledge oscillation", () => {
    const floorSurfaces = createSurfaces();
    for (let i = 0; i < 40; i++) {
      const sim = spawnIdle(floorSurfaces);
      withFixedRandom([i / 40, 0.5, 0.5], () => {
        sim.step(1.5, floorSurfaces, clips, {
          reducedMotion: false,
          behavior: "active",
          actorW: ACTOR_W,
          actorH: ACTOR_H,
        });
      });
      expect(sim.state).not.toBe("sit_2");
      expect(sim.state).not.toBe("snooze_2");
    }

    const ledge = makeAnchor(100, 260, 360, 120);
    const ledgeSurfaces = createSurfaces({
      scrollEl: ledge,
      ledges: [{ el: ledge, kind: "ledge", left: 100, right: 460, top: 260 }],
    });
    const { sim: sit1 } = spawnInState("sit_1", ledgeSurfaces);
    const sit1Frame = stepFrames(
      sit1,
      ledgeSurfaces,
      { reducedMotion: false, lookAtCursor: false, actorW: ACTOR_W, actorH: ACTOR_H },
      60,
      1 / 60,
    );
    const { sim: sit2 } = spawnInState("sit_2", ledgeSurfaces);
    const sit2Frame = stepFrames(
      sit2,
      ledgeSurfaces,
      { reducedMotion: false, lookAtCursor: false, actorW: ACTOR_W, actorH: ACTOR_H },
      60,
      1 / 60,
    );
    expect(sit1Frame.pose.lLegRx).toBeGreaterThan(70);
    expect(sit2Frame.pose.lLegRx).toBeGreaterThan(80);
    expect(Math.abs(sit1Frame.pose.lShinRx)).toBeLessThan(35);
    expect(sit2Frame.pose.lShinRx).toBeLessThan(-60);

    // Wide anchor wider than stage stays clamped inside stage bounds while walking.
    const wideAnchor = makeAnchor(100, 260, 2000, 56);
    const wideSurfaces = createSurfaces({
      scrollEl: wideAnchor,
      ledges: [{ el: wideAnchor, kind: "row", left: 100, right: 2100, top: 260 }],
    });
    const { sim: wideWalker } = spawnInState("walk", wideSurfaces, { behavior: "calm" });
    stepFrames(
      wideWalker,
      wideSurfaces,
      { reducedMotion: false, behavior: "calm", actorW: ACTOR_W, actorH: ACTOR_H },
      120,
      0.05,
    );
    expect(wideWalker.x).toBeGreaterThanOrEqual(0);
    expect(wideWalker.x).toBeLessThanOrEqual(wideSurfaces.sRect.width - ACTOR_W);

    // Narrow ledge keeps sneak/crawl stable without throwing or escaping bounds.
    const narrowAnchor = makeAnchor(100, 260, 90, 120);
    const narrowSurfaces = createSurfaces({
      scrollEl: narrowAnchor,
      ledges: [{ el: narrowAnchor, kind: "ledge", left: 100, right: 190, top: 260 }],
    });
    const { sim: sneaker } = spawnInState("sneak", narrowSurfaces);
    const initialFacing = sneaker.facing;
    sneaker.step(0.016, narrowSurfaces, clips, {
      reducedMotion: false,
      actorW: ACTOR_W,
      actorH: ACTOR_H,
    });
    expect(sneaker.facing).toBe(initialFacing);
    expect(sneaker.x).toBeGreaterThanOrEqual(100);
    expect(sneaker.x).toBeLessThanOrEqual(190 - ACTOR_W);
  });

  it("blends pose smoothly across transitions without discontinuous jumps", () => {
    const surfaces = createSurfaces();
    const { sim } = spawnInState("walk", surfaces);
    let prevPose = { ...sim.pose };
    const dt = 1 / 60;
    for (let i = 0; i < 40; i++) {
      sim.step(dt, surfaces, clips, {
        reducedMotion: false,
        lookAtCursor: false,
        actorW: ACTOR_W,
        actorH: ACTOR_H,
      });
      for (const value of Object.values(sim.pose)) {
        expect(Number.isFinite(value)).toBe(true);
      }
      expect(Math.abs(sim.pose.lArmRx - prevPose.lArmRx)).toBeLessThan(40);
      expect(Math.abs(sim.pose.rArmRx - prevPose.rArmRx)).toBeLessThan(40);
      expect(Math.abs(sim.pose.bodyRy - prevPose.bodyRy)).toBeLessThan(40);
      prevPose = { ...sim.pose };
    }
  });
});
