import { describe, expect, it, vi } from "vitest";
import { getDefaultAnimationPack } from "../../../src/ui/companion/animation.js";
import {
  ACTOR_H,
  ACTOR_W,
  type AnchorHandle,
  blendPose,
  computePropRenderState,
  computeTargetPose,
  createInitialCompanion,
  getActorDimensions,
  getEmoteDescriptor,
  getEmoteText,
  pickMineTarget,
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

  it("distinguishes sit_1 (legs held forward) from sit_2 (legs hanging down)", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);

    setState(pet, "sit_1");
    const sit1 = computeTargetPose(pet, clips, { lookAtCursor: false });
    setState(pet, "sit_2");
    const sit2 = computeTargetPose(pet, clips, { lookAtCursor: false });

    expect(sit1.lLegRx).toBeGreaterThan(70);
    expect(sit2.lLegRx).toBeGreaterThan(80);
    expect(Math.abs(sit1.lShinRx)).toBeLessThan(35);
    expect(sit2.lShinRx).toBeLessThan(-60);
  });

  it("keeps nod head animation independent from cursor look-at", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    pet.hoverX = pet.x + 120;
    pet.hoverY = pet.y - 40;
    setState(pet, "nod");
    pet.stateTime = 0.25;

    const pose = computeTargetPose(pet, clips, { lookAtCursor: true });
    expect(pose.headRx).toBeLessThan(-20);
    expect(pose.headRy).toBe(0);
  });

  it("jumps upward under gravity, falls, and lands back on floor", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";
    pet.facing = 1;
    setState(pet, "jump");

    expect(pet.surface).toBe("air");
    expect(pet.vy).toBeLessThan(0);

    stepCompanionPhysics(pet, 0.08, surfaces, { reducedMotion: false });
    expect(pet.y).toBeLessThan(600 - ACTOR_H);

    for (let i = 0; i < 80 && pet.state === "jump"; i++) {
      stepCompanionPhysics(pet, 0.02, surfaces, { reducedMotion: false });
    }
    expect(pet.state).toBe("fall");

    for (let i = 0; i < 80 && pet.state === "fall"; i++) {
      stepCompanionPhysics(pet, 0.02, surfaces, { reducedMotion: false });
    }
    expect(pet.state).toBe("land");
    expect(pet.surface).toBe("floor");
  });

  it("emits hi! bubble for greet, shush! bubble for shush, and looping 3-Z doze count", () => {
    const pet = createInitialCompanion(200, 300);

    setState(pet, "greet");
    expect(getEmoteDescriptor(pet, 0)).toEqual({ kind: "bubble", text: "hi!" });
    expect(getEmoteText(pet, 0)).toBe("hi!");

    setState(pet, "shush");
    expect(getEmoteDescriptor(pet, 0)).toEqual({ kind: "bubble", text: "shush!" });

    setState(pet, "doze");
    expect(getEmoteDescriptor(pet, 0.1)).toEqual({ kind: "doze", count: 1 });
    expect(getEmoteDescriptor(pet, 0.7)).toEqual({ kind: "doze", count: 2 });
    expect(getEmoteDescriptor(pet, 1.3)).toEqual({ kind: "doze", count: 3 });
    expect(getEmoteDescriptor(pet, 1.9)).toEqual({ kind: "doze", count: 1 });

    setState(pet, "snooze_1");
    expect(getEmoteDescriptor(pet, 0.7)).toEqual({ kind: "doze", count: 2 });
    setState(pet, "snooze_2");
    expect(getEmoteDescriptor(pet, 1.3)).toEqual({ kind: "doze", count: 3 });
  });

  it("wakes from doze when cursor hovers nearby", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.hoverX = pet.x + ACTOR_W / 2 + 10;
    pet.hoverY = pet.y + 14;
    setState(pet, "doze");

    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false, lookAtCursor: true });
    expect(pet.state).toBe("idle");
  });

  it("sneaks and crawls slowly while reversing at surface edges without falling", () => {
    const anchor = makeAnchor(100, 260, 200, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 300, top: 260 }],
    });
    const pet = createInitialCompanion(103, 260 - ACTOR_H);
    pet.anchorEl = anchor;
    pet.surface = "ledge";
    pet.facing = -1;
    setState(pet, "sneak");

    stepCompanionPhysics(pet, 0.3, surfaces, { reducedMotion: false });
    expect(pet.state).toBe("sneak");
    expect(pet.facing).toBe(1);
    expect(pet.anchorEl).toBe(anchor);

    pet.x = 103;
    pet.facing = -1;
    setState(pet, "crawl");
    stepCompanionPhysics(pet, 0.3, surfaces, { reducedMotion: false });
    expect(pet.state).toBe("crawl");
    expect(pet.facing).toBe(1);
    expect(pet.anchorEl).toBe(anchor);
  });

  it("uses snappy blend for t_bag and stand/crouch poses match expectations", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);

    setState(pet, "stand");
    const standPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(standPose.torsoRx).toBe(0);

    setState(pet, "crouch");
    const crouchPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(crouchPose.torsoRx).toBeLessThan(-20);
    expect(crouchPose.bobY).toBeGreaterThan(3);

    setState(pet, "t_bag");
    pet.stateTime = 0.18;
    const tbagDown = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(tbagDown.torsoRx).toBeLessThan(-20);
    blendPose(pet, tbagDown, 0.05);
    expect(pet.pose.torsoRx).toBeLessThan(-15);
  });

  it("sequences sleep bed slide-in, lying with doze, and wake slide-out", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    setState(pet, "sleep", { nextDecision: 6.0 });

    pet.stateTime = 0.2;
    const slideInProp = computePropRenderState(pet, 0.2);
    const slideInPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(slideInProp.kind).toBe("bed");
    expect(slideInProp.appear).toBeGreaterThan(0);
    expect(slideInProp.appear).toBeLessThan(1);
    expect(slideInPose.bodyRx).toBe(0);
    expect(getEmoteDescriptor(pet, 0.2)).toEqual({ kind: "none" });

    pet.stateTime = 2.0;
    const sleepingProp = computePropRenderState(pet, 2.0);
    const sleepingPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(sleepingProp.kind).toBe("bed");
    expect(sleepingProp.appear).toBe(1);
    expect(sleepingPose.bodyRx).toBeCloseTo(84);
    expect(getEmoteDescriptor(pet, 0.7)).toEqual({ kind: "doze", count: 2 });

    pet.stateTime = 5.9;
    const wakeProp = computePropRenderState(pet, 5.9);
    expect(wakeProp.kind).toBe("bed");
    expect(wakeProp.appear).toBeLessThan(0.5);
  });

  it("targets nearby badge when mining or falls back to grass block with crack stages", () => {
    const pet = createInitialCompanion(200, 300);
    const surfacesWithBadge = createSurfaces({
      badges: [{ left: 280, right: 320, top: 320, bottom: 340, centerX: 300, centerY: 330 }],
    });
    expect(pickMineTarget(pet, surfacesWithBadge)).toBe("badge");
    expect(pet.facing).toBe(1);

    setState(pet, "mine");
    pet.stateTime = 0.3;
    const badgeProp = computePropRenderState(pet, 0.3);
    expect(badgeProp.handheld).toBe("diamond_pickaxe");
    expect(badgeProp.kind).toBe("none");
    expect(badgeProp.particleTheme).toBe("badge");

    const surfacesNoBadge = createSurfaces({ badges: [] });
    expect(pickMineTarget(pet, surfacesNoBadge)).toBe("grass");
    setState(pet, "mine");
    pet.nextDecision = 4.0;
    pet.stateTime = 0.5;
    expect(computePropRenderState(pet, 0.5).kind).toBe("grass");
    expect(computePropRenderState(pet, 0.5).crackStage).toBe(0);
    pet.stateTime = 3.5;
    expect(computePropRenderState(pet, 3.5).crackStage).toBe(3);
  });

  it("animates workbench craft prop and chest lid open/dive/close sequence", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);

    setState(pet, "craft");
    pet.stateTime = 1.0;
    const craftProp = computePropRenderState(pet, 1.0);
    expect(craftProp.kind).toBe("workbench");
    expect(craftProp.particleTheme).toBe("wood");

    setState(pet, "chest");
    pet.stateTime = 0.2;
    expect(computePropRenderState(pet, 0.2).chestLidDeg).toBe(0);

    pet.stateTime = 2.0;
    expect(computePropRenderState(pet, 2.0).chestLidDeg).toBeCloseTo(-102);
    const divePose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(divePose.torsoRx).toBeLessThan(-60);

    pet.stateTime = 4.0;
    expect(computePropRenderState(pet, 4.0).chestLidDeg).toBe(0);
  });
});
