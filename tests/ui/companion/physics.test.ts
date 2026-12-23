import { describe, expect, it, vi } from "vitest";
import { getDefaultAnimationPack } from "../../../src/ui/companion/animation.js";
import {
  ACTOR_H,
  ACTOR_W,
  type AnchorHandle,
  computeTargetPose,
  createInitialCompanion,
  getActorDimensions,
  type SurfaceSnapshot,
  setState,
  stepCompanionPhysics,
} from "../../../src/ui/companion/physics.js";

function createSurfaces(overrides: Partial<SurfaceSnapshot> = {}): SurfaceSnapshot {
  return {
    sRect: { left: 0, top: 0, right: 800, bottom: 600, width: 800, height: 600 },
    ledges: [],
    walls: [],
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

describe("companion physics", () => {
  it("parks companion calmly on bottom-right floor under reduced motion", () => {
    const pet = createInitialCompanion(100, 100);
    setState(pet, "walk");
    const surfaces = createSurfaces();

    const tether = stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: true });

    expect(tether.visible).toBe(false);
    expect(pet.state).toBe("idle");
    expect(pet.surface).toBe("floor");
    expect(pet.x).toBe(800 - ACTOR_W - 20);
    expect(pet.y).toBe(600 - ACTOR_H);
  });

  it("lands on a ledge while falling under gravity", () => {
    const anchor = makeAnchor(100, 260, 300, 200);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 400, top: 260 }],
    });
    const pet = createInitialCompanion(200, 180);
    pet.surface = "air";
    setState(pet, "fall", { vx: 0, vy: 120 });

    for (let i = 0; i < 60 && pet.state === "fall"; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    }

    expect(pet.state).toBe("land");
    expect(pet.surface).toBe("ledge");
    expect(pet.anchorEl).toBe(anchor);
    expect(pet.y).toBe(260 - ACTOR_H);
  });

  it("snaps resist_drag into dragged without teleporting", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 300);
    pet.dragStartX = pet.x + ACTOR_W / 2;
    pet.dragStartY = pet.y + ACTOR_H / 2;
    pet.pointerX = pet.dragStartX + 120;
    pet.pointerY = pet.dragStartY;
    setState(pet, "resist_drag");

    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });

    expect(pet.state).toBe("dragged");
    expect(pet.surface).toBe("air");
    expect(pet.springX).toBe(0);
    expect(pet.springY).toBe(0);
    expect(pet.x).toBeGreaterThan(200);
    expect(pet.x).toBeLessThan(205);
  });

  it("detaches to fall when anchored row disconnects", () => {
    const anchor = makeAnchor(100, 260, 300, 40, false);
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 260 - ACTOR_H);
    pet.anchorEl = anchor;
    pet.surface = "row";
    setState(pet, "idle");

    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });

    expect(pet.state).toBe("fall");
    expect(pet.anchorEl).toBeNull();
    expect(pet.surface).toBe("air");
  });

  it("transitions walk to mount_wall when hitting edge with climb intent", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    const anchor = makeAnchor(100, 260, 300, 200);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 400, top: 260 }],
    });
    const pet = createInitialCompanion(103, 260 - ACTOR_H);
    pet.anchorEl = anchor;
    pet.surface = "ledge";
    pet.facing = -1;
    pet.wantClimbEdge = "left";
    setState(pet, "walk");

    stepCompanionPhysics(pet, 0.5, surfaces, { reducedMotion: false });

    expect(pet.state).toBe("mount_wall");
    expect(pet.surface).toBe("wall-left");
    expect(pet.anchorEl).toBeNull();
    vi.restoreAllMocks();
  });

  it("scales actor dimensions and ledge landing height for large size", () => {
    const dims = getActorDimensions("large");
    expect(dims.scale).toBe(1.25);
    expect(dims.actorW).toBe(63);
    expect(dims.actorH).toBe(95);

    const anchor = makeAnchor(100, 300, 300, 200);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 400, top: 300 }],
    });
    const pet = createInitialCompanion(200, 150);
    pet.surface = "air";
    setState(pet, "fall", { vx: 0, vy: 120 });

    for (let i = 0; i < 60 && pet.state === "fall"; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, {
        reducedMotion: false,
        actorW: dims.actorW,
        actorH: dims.actorH,
      });
    }

    expect(pet.state).toBe("land");
    expect(pet.y).toBe(300 - dims.actorH);
  });

  it("keeps companion still without wandering when behavior is still", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";
    setState(pet, "walk");

    stepCompanionPhysics(pet, 0.016, surfaces, {
      reducedMotion: false,
      behavior: "still",
    });
    expect(pet.state).toBe("idle");

    stepCompanionPhysics(pet, 10, surfaces, {
      reducedMotion: false,
      behavior: "still",
    });
    expect(pet.state).toBe("idle");
    expect(pet.x).toBe(200);
  });

  it("reverses at ledge edge instead of climbing when behavior is calm", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.99);
    const anchor = makeAnchor(100, 260, 300, 200);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 400, top: 260 }],
    });
    const pet = createInitialCompanion(103, 260 - ACTOR_H);
    pet.anchorEl = anchor;
    pet.surface = "ledge";
    pet.facing = -1;
    pet.wantClimbEdge = "left";
    setState(pet, "walk");

    stepCompanionPhysics(pet, 0.5, surfaces, {
      reducedMotion: false,
      behavior: "calm",
    });

    expect(pet.state).toBe("walk");
    expect(pet.facing).toBe(1);
    expect(pet.wantClimbEdge).toBeNull();
    vi.restoreAllMocks();
  });

  it("skips sleep wake and head glance when lookAtCursor is false", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 300);
    pet.hoverX = pet.x + ACTOR_W / 2 + 10;
    pet.hoverY = pet.y + 14;
    setState(pet, "sleep");

    stepCompanionPhysics(pet, 0.016, surfaces, {
      reducedMotion: false,
      lookAtCursor: false,
    });
    expect(pet.state).toBe("sleep");

    const clips = getDefaultAnimationPack();
    setState(pet, "idle");
    pet.hoverX = pet.x + 120;
    pet.hoverY = pet.y - 40;
    const poseWithoutLook = computeTargetPose(pet, clips, { lookAtCursor: false });
    const poseWithLook = computeTargetPose(pet, clips, { lookAtCursor: true });
    expect(poseWithoutLook.headRy).not.toBe(poseWithLook.headRy);
  });
});
