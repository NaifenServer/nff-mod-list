import { afterEach, describe, expect, it, vi } from "vitest";
import { getDefaultAnimationPack } from "../../../src/ui/companion/animation/compiler.js";
import {
  findMidClimbDownTarget,
  findMidClimbUpTarget,
  getNextBehaviorCandidates,
  pickMineTarget,
} from "../../../src/ui/companion/behavior/context.js";
import {
  ACTOR_H,
  ACTOR_W,
  getActorDimensions,
  getGrabHandOffsetY,
  getHorizontalBounds,
  isAirborneState,
  isMovingState,
} from "../../../src/ui/companion/constants.js";
import {
  beginPointerDrag,
  cancelPointerDrag,
  endPointerDrag,
} from "../../../src/ui/companion/physics/drag.js";
import { createInitialCompanion, setState } from "../../../src/ui/companion/physics/state.js";
import { stepCompanionPhysics } from "../../../src/ui/companion/physics/step.js";
import {
  startClimbFromCurrentEdge,
  startDirectionalJump,
  startMidClimbDown,
  startMidClimbUp,
  walkToEdgeAndClimb,
} from "../../../src/ui/companion/physics/transitions.js";
import { blendPose } from "../../../src/ui/companion/pose/blend.js";
import { getEmoteDescriptor } from "../../../src/ui/companion/pose/emote.js";
import { computePropRenderState } from "../../../src/ui/companion/pose/prop.js";
import { computeTargetPose } from "../../../src/ui/companion/pose/target.js";
import type {
  AnchorHandle,
  BehaviorCandidate,
  CompanionPose,
  CompanionState,
  SurfaceSnapshot,
} from "../../../src/ui/companion/types.js";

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

describe("companion physics", () => {
  afterEach(() => {
    vi.restoreAllMocks();
  });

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
    beginPointerDrag(pet, pet.x + ACTOR_W / 2 + 120, pet.y + ACTOR_H / 2, ACTOR_W, ACTOR_H);

    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });

    expect(pet.state).toBe("dragged");
    expect(pet.surface).toBe("air");
    expect(pet.drag.springX).toBe(0);
    expect(pet.drag.springY).toBe(0);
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
    expect(getActorDimensions("small")).toEqual({ scale: 0.975, actorW: 49, actorH: 74 });
    expect(getActorDimensions("medium")).toEqual({ scale: 1.3, actorW: 65, actorH: 99 });
    expect(getActorDimensions("large")).toEqual({ scale: 1.625, actorW: 81, actorH: 124 });
    expect(getActorDimensions("xlarge")).toEqual({ scale: 1.95, actorW: 98, actorH: 148 });

    const dims = getActorDimensions("large");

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

  it("emits greet key for greet, shush key for shush, and looping 3-Z doze count", () => {
    const pet = createInitialCompanion(200, 300);

    setState(pet, "greet");
    expect(getEmoteDescriptor(pet, 0)).toEqual({ kind: "bubble", key: "greet" });

    setState(pet, "shush");
    expect(getEmoteDescriptor(pet, 0)).toEqual({ kind: "bubble", key: "shush" });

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

  it("blends t_bag smoothly instead of snapping and stand/crouch poses match expectations", () => {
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
    expect(pet.pose.torsoRx).toBeLessThan(0);
    expect(pet.pose.torsoRx).toBeGreaterThan(tbagDown.torsoRx);

    const tbagDuration = pet.poseBlend.duration;
    for (let i = 0; i < 20; i++) {
      blendPose(pet, tbagDown, 1 / 60);
    }
    expect(pet.poseBlend.fromPose).toBeNull();
    expect(pet.pose.torsoRx).toBeCloseTo(tbagDown.torsoRx, 4);

    // Compare against a heavier posture shift (crawl -> sit_2).
    setState(pet, "crawl");
    pet.pose = computeTargetPose(pet, clips, { lookAtCursor: false });
    setState(pet, "sit_2");
    blendPose(pet, computeTargetPose(pet, clips, { lookAtCursor: false }), 1 / 60);
    expect(tbagDuration).toBeLessThan(pet.poseBlend.duration);
  });

  it("sequences sleep bed slide-in, lying with doze, and wake slide-out", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    setState(pet, "sleep", { nextDecision: 6.0 });

    pet.stateTime = 0.2;
    const slideInProp = computePropRenderState(pet);
    const slideInPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(slideInProp.kind).toBe("bed");
    expect(slideInProp.appear).toBeGreaterThan(0);
    expect(slideInProp.appear).toBeLessThan(1);
    expect(slideInPose.bodyRx).toBe(0);
    expect(getEmoteDescriptor(pet, 0.2)).toEqual({ kind: "none" });

    pet.stateTime = 2.0;
    const sleepingProp = computePropRenderState(pet);
    const sleepingPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(sleepingProp.kind).toBe("bed");
    expect(sleepingProp.appear).toBe(1);
    expect(sleepingPose.bodyRx).toBeCloseTo(84);
    expect(sleepingPose.bodyRy).toBeCloseTo(104);
    expect(sleepingPose.bobY).toBeLessThan(-14);
    expect(getEmoteDescriptor(pet, 0.7)).toEqual({ kind: "doze", count: 2 });

    pet.stateTime = 5.9;
    const wakeProp = computePropRenderState(pet);
    expect(wakeProp.kind).toBe("bed");
    expect(wakeProp.appear).toBeLessThan(0.5);
  });

  it("targets nearby badge when mining or falls back to grass block with crack stages", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    const surfacesWithBadge = createSurfaces({
      badges: [{ left: 260, right: 300, top: 320, bottom: 340, centerX: 280, centerY: 330 }],
    });
    expect(pickMineTarget(pet, surfacesWithBadge)).toBe("badge");
    expect(pet.facing).toBe(1);

    setState(pet, "mine");
    pet.stateTime = 0.15;
    expect(computePropRenderState(pet).particlePhase).toBe(0);
    const windupPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(windupPose.rArmRx).toBeGreaterThan(140);

    pet.stateTime = 0.36;
    const badgeProp = computePropRenderState(pet);
    expect(badgeProp.handheld).toBe("diamond_pickaxe");
    expect(badgeProp.kind).toBe("none");
    expect(badgeProp.particleTheme).toBe("badge");
    expect(badgeProp.particlePhase).toBeGreaterThan(0);
    const impactPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(impactPose.torsoRx).toBeLessThan(-15);
    expect(impactPose.rArmRx).toBeLessThan(45);
    expect(impactPose.lShinRx).toBeLessThan(-20);

    const surfacesFarBadge = createSurfaces({
      badges: [{ left: 320, right: 360, top: 320, bottom: 340, centerX: 340, centerY: 330 }],
    });
    expect(pickMineTarget(pet, surfacesFarBadge)).toBe("grass");

    const surfacesNoBadge = createSurfaces({ badges: [] });
    expect(pickMineTarget(pet, surfacesNoBadge)).toBe("grass");
    setState(pet, "mine");
    pet.nextDecision = 4.0;
    pet.stateTime = 0.5;
    expect(computePropRenderState(pet).kind).toBe("grass");
    expect(computePropRenderState(pet).crackStage).toBe(0);
    pet.stateTime = 3.5;
    expect(computePropRenderState(pet).crackStage).toBe(3);
  });

  it("animates workbench craft prop and chest lid open/rummage/close sequence", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);

    setState(pet, "craft");
    pet.stateTime = 0.5;
    const idleCraftProp = computePropRenderState(pet);
    expect(idleCraftProp.kind).toBe("workbench");
    expect(idleCraftProp.particleTheme).toBe("wood");
    expect(idleCraftProp.particlePhase).toBe(0);

    pet.stateTime = 1.28;
    const tapCraftProp = computePropRenderState(pet);
    expect(tapCraftProp.kind).toBe("workbench");
    expect(tapCraftProp.particleTheme).toBe("wood");
    expect(tapCraftProp.particlePhase).toBeGreaterThan(0);

    setState(pet, "chest");
    pet.stateTime = 0.2;
    expect(computePropRenderState(pet).chestLidDeg).toBe(0);

    pet.stateTime = 2.0;
    expect(computePropRenderState(pet).chestLidDeg).toBeCloseTo(86);
    const rummagePose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(rummagePose.torsoRx).toBeLessThan(-18);
    expect(rummagePose.torsoRx).toBeGreaterThan(-36);
    expect(rummagePose.headY).toBe(0);
    expect(rummagePose.headZ).toBe(0);
    expect(rummagePose.headRx).toBeLessThan(-20);

    pet.stateTime = 3.8;
    expect(computePropRenderState(pet).chestLidDeg).toBe(0);
  });

  it("lifts sit_1 thighs off floor and never picks sit_2/snooze_2 on floor", () => {
    const clips = getDefaultAnimationPack();
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";

    setState(pet, "sit_1");
    expect(computeTargetPose(pet, clips, { lookAtCursor: false }).bobY).toBeCloseTo(17.5);

    for (let i = 0; i < 40; i++) {
      const roll = i / 40;
      vi.spyOn(Math, "random").mockReturnValue(roll);
      pet.surface = "floor";
      setState(pet, "idle", { nextDecision: 0.1 });
      stepCompanionPhysics(pet, 0.2, surfaces, { reducedMotion: false, behavior: "active" });
      expect(pet.state).not.toBe("sit_2");
      expect(pet.state).not.toBe("snooze_2");
      vi.restoreAllMocks();
    }
  });

  it("converges blendPose to full walk amplitude after crossfade duration", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    setState(pet, "walk");
    pet.stateTime = 0.0;
    const walkStart = computeTargetPose(pet, clips, { lookAtCursor: false });

    // Initialize transition to resolve adaptive duration, then advance past it.
    blendPose(pet, walkStart, 1 / 60);
    expect(pet.poseBlend.fromPose).not.toBeNull();
    blendPose(pet, walkStart, pet.poseBlend.duration);
    expect(pet.poseBlend.fromPose).toBeNull();
    expect(pet.pose.lArmRx).toBeCloseTo(walkStart.lArmRx);
    expect(pet.pose.rLegRx).toBeCloseTo(walkStart.rLegRx);
  });

  it("returns static neutral pose under reducedMotion ignoring cursor and clips", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    pet.hoverX = pet.x + 150;
    pet.hoverY = pet.y - 40;
    setState(pet, "walk");
    pet.stateTime = 0.2;

    const pose = computeTargetPose(pet, clips, { reducedMotion: true, lookAtCursor: true });
    expect(pose.headRy).toBe(0);
    expect(pose.headRx).toBe(0);
    expect(pose.lArmRx).toBe(0);
    expect(pose.rArmRx).toBe(0);
    expect(pose.lLegRx).toBe(0);
    expect(pose.rLegRx).toBe(0);
    expect(pose.bodyRy).toBe(24 * pet.facing);
  });

  it("applies frame-rate independent air drag while falling", () => {
    const surfaces = createSurfaces();
    const pet60 = createInitialCompanion(200, 100);
    const pet120 = createInitialCompanion(200, 100);
    pet60.surface = "air";
    pet120.surface = "air";
    setState(pet60, "fall", { vx: 200, vy: 0 });
    setState(pet120, "fall", { vx: 200, vy: 0 });

    for (let i = 0; i < 10; i++) {
      stepCompanionPhysics(pet60, 0.016, surfaces, { reducedMotion: false });
    }
    for (let i = 0; i < 20; i++) {
      stepCompanionPhysics(pet120, 0.008, surfaces, { reducedMotion: false });
    }

    expect(pet60.vx).toBeCloseTo(pet120.vx, 5);
  });

  it("does not oscillate facing on narrow ledges in sneak or crawl", () => {
    const narrowAnchor = makeAnchor(100, 260, 40, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: narrowAnchor, kind: "ledge", left: 100, right: 140, top: 260 }],
    });
    const pet = createInitialCompanion(95, 260 - ACTOR_H);
    pet.anchorEl = narrowAnchor;
    pet.surface = "ledge";
    pet.facing = 1;

    setState(pet, "sneak");
    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    expect(pet.facing).toBe(1);

    setState(pet, "crawl");
    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    expect(pet.facing).toBe(1);
  });

  it("keeps spring active while velocity is high and zero-snaps once settled", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";
    pet.drag.springX = 0.02;
    pet.drag.springVx = 120;
    setState(pet, "idle");

    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    expect(pet.drag.springX).toBeGreaterThan(0.5);

    pet.drag.springX = 0.01;
    pet.drag.springY = 0;
    pet.drag.springVx = 0.1;
    pet.drag.springVy = 0;
    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
    expect(pet.drag.springX).toBe(0);
    expect(pet.drag.springVx).toBe(0);
  });

  it("switches directly between animations without forcing return to idle", () => {
    const anchor = makeAnchor(100, 260, 400, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
    });
    const sourceStates: CompanionState[] = [
      "sit_1",
      "greet",
      "walk",
      "sneak",
      "crawl",
      "mine",
      "craft",
      "sleep",
      "mantle",
      "land",
    ];

    for (const from of sourceStates) {
      const seenNext = new Set<CompanionState>();
      for (let i = 0; i < 20; i++) {
        vi.spyOn(Math, "random").mockReturnValue(i / 20);
        const pet = createInitialCompanion(260, 260 - ACTOR_H);
        pet.anchorEl = anchor;
        pet.surface = "ledge";
        if (from === "mantle") {
          setState(pet, "mantle", {
            moveTransition: {
              ...pet.moveTransition,
              fromX: 240,
              fromY: 260 - ACTOR_H,
              toX: 260,
              toY: 260 - ACTOR_H,
              duration: 0.1,
              nextAnchor: anchor,
              nextSurface: "ledge",
              nextFacing: 1,
            },
          });
        } else {
          setState(pet, from);
          pet.nextDecision = 0.1;
        }
        pet.stateTime = 0.2;
        stepCompanionPhysics(pet, 0.05, surfaces, { reducedMotion: false, behavior: "active" });

        const isClimbRoute = pet.state === "walk" && pet.wantClimbEdge !== null;
        if (isClimbRoute) {
          expect(pet.lastMotion).toBe("climb_route");
        } else {
          expect(pet.state).not.toBe(from);
        }
        seenNext.add(pet.state);
        vi.restoreAllMocks();
      }
      const nonIdle = [...seenNext].filter((s) => s !== "idle");
      expect(nonIdle.length).toBeGreaterThanOrEqual(3);
      // Idle remains a normal selectable option in the pool.
      expect(seenNext.has("idle")).toBe(true);
    }
  });

  it("scales adaptive transition duration by pose distance and reactivity", () => {
    const clips = getDefaultAnimationPack();
    const measureDuration = (from: CompanionState, to: CompanionState): number => {
      const pet = createInitialCompanion(200, 300);
      setState(pet, from);
      pet.pose = computeTargetPose(pet, clips, { lookAtCursor: false });
      pet.poseBlend.fromPose = null;
      setState(pet, to);
      blendPose(pet, computeTargetPose(pet, clips, { lookAtCursor: false }), 1 / 60);
      return pet.poseBlend.duration;
    };

    const idleToStand = measureDuration("idle", "stand");
    const idleToSit2 = measureDuration("idle", "sit_2");
    const crawlToSit2 = measureDuration("crawl", "sit_2");
    const walkToFall = measureDuration("walk", "fall");
    const walkToDragged = measureDuration("walk", "dragged");
    const fallToLand = measureDuration("fall", "land");

    expect(idleToStand).toBeLessThan(idleToSit2);
    expect(idleToSit2).toBeLessThanOrEqual(crawlToSit2);
    expect(walkToFall).toBeLessThan(idleToSit2);
    expect(walkToDragged).toBeLessThan(idleToSit2);
    expect(fallToLand).toBeLessThan(walkToFall);
  });

  it("keeps velocity continuous across inertialized transitions and mid-transition interrupts", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);

    // Build real velocity during walk.
    setState(pet, "walk");
    pet.poseBlend.fromPose = null;
    pet.stateTime = 0;
    const dt = 1 / 60;
    for (let i = 0; i < 12; i++) {
      pet.stateTime += dt;
      blendPose(pet, computeTargetPose(pet, clips, { lookAtCursor: false }), dt);
    }
    const poseBeforeGreet = { ...pet.pose };

    // Transition walk -> greet.
    setState(pet, "greet");
    const greetTarget = computeTargetPose(pet, clips, { lookAtCursor: false });
    blendPose(pet, greetTarget, dt);
    expect(Math.abs(pet.pose.rArmRx - poseBeforeGreet.rArmRx)).toBeLessThan(15);
    expect(Math.abs(pet.pose.lArmRx - poseBeforeGreet.lArmRx)).toBeLessThan(15);

    // Advance partway into greet, then interrupt directly to sit_1.
    for (let i = 0; i < 6; i++) {
      pet.stateTime += dt;
      blendPose(pet, computeTargetPose(pet, clips, { lookAtCursor: false }), dt);
    }
    const poseBeforeInterrupt = { ...pet.pose };

    setState(pet, "sit_1");
    const sit1Target = computeTargetPose(pet, clips, { lookAtCursor: false });
    blendPose(pet, sit1Target, dt);
    expect(Math.abs(pet.pose.rArmRx - poseBeforeInterrupt.rArmRx)).toBeLessThan(15);
    expect(Math.abs(pet.pose.bobY - poseBeforeInterrupt.bobY)).toBeLessThan(3);

    // Converge cleanly to sit_1 target without overshoot.
    for (let i = 0; i < 60 && pet.poseBlend.fromPose !== null; i++) {
      blendPose(pet, sit1Target, dt);
    }
    expect(pet.poseBlend.fromPose).toBeNull();
    expect(pet.pose.bobY).toBeCloseTo(sit1Target.bobY, 4);
    expect(pet.pose.lLegRx).toBeCloseTo(sit1Target.lLegRx, 4);
  });

  it("smoothly transitions all representative state pairs at 60fps and stages prone/sit poses", () => {
    const clips = getDefaultAnimationPack();
    const states: CompanionState[] = [
      "idle",
      "walk",
      "sit_1",
      "sit_2",
      "crouch",
      "sneak",
      "crawl",
      "greet",
      "mine",
      "craft",
      "chest",
      "sleep",
      "jump",
      "fall",
      "climb",
    ];
    const dt = 1 / 60;
    const poseKeys = Object.keys(createInitialCompanion().pose) as Array<keyof CompanionPose>;

    for (const from of states) {
      for (const to of states) {
        if (from === to) continue;
        const pet = createInitialCompanion(200, 300);
        pet.surface = from === "climb" || to === "climb" ? "wall-left" : "ledge";
        setState(pet, from);
        pet.stateTime = from === "sleep" ? 2.0 : 0.2;
        pet.nextDecision = 6.0;
        const startPose = computeTargetPose(pet, clips, { lookAtCursor: false });
        pet.pose = { ...startPose };
        pet.poseBlend.fromPose = null;

        setState(pet, to);
        pet.stateTime = to === "sleep" ? 2.0 : 0.2;
        pet.nextDecision = 6.0;
        const targetPose = computeTargetPose(pet, clips, { lookAtCursor: false });

        let prev = { ...pet.pose };
        for (let frame = 0; frame < 60 && pet.poseBlend.fromPose !== null; frame++) {
          blendPose(pet, targetPose, dt);
          for (const k of poseKeys) {
            expect(Number.isFinite(pet.pose[k])).toBe(true);
            const stepDelta = Math.abs(pet.pose[k] - prev[k]);
            if (k === "bodyRx" || k === "bodyRy" || k === "lArmRx" || k === "rArmRx") {
              expect(stepDelta).toBeLessThan(40);
            } else if (k === "bobY") {
              expect(stepDelta).toBeLessThan(6);
            }
          }
          if (
            (from === "crawl" && (to === "sit_1" || to === "sit_2")) ||
            ((from === "sit_1" || from === "sit_2") && to === "crawl")
          ) {
            expect(Math.abs(pet.pose.bodyRx) > 40 && pet.pose.bobY > 8).toBe(false);
          }
          prev = { ...pet.pose };
        }
        expect(pet.poseBlend.fromPose).toBeNull();
        expect(pet.pose.bodyRx).toBeCloseTo(targetPose.bodyRx, 3);
        expect(pet.pose.bobY).toBeCloseTo(targetPose.bobY, 3);
      }
    }
  });

  it("smooths both bodyRy and bodyX during crawl edge turnaround", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 300);
    pet.facing = 1;
    setState(pet, "crawl");
    pet.pose = computeTargetPose(pet, clips, { lookAtCursor: false });
    pet.poseBlend.fromPose = null;

    const initialBodyX = pet.pose.bodyX;
    const initialBodyRy = pet.pose.bodyRy;
    pet.facing = -1;
    const flippedTarget = computeTargetPose(pet, clips, { lookAtCursor: false });

    blendPose(pet, flippedTarget, 1 / 60);
    // Should move partially toward flipped target instead of teleporting 52px/156deg in one frame.
    expect(Math.abs(pet.pose.bodyX - initialBodyX)).toBeLessThan(15);
    expect(Math.abs(pet.pose.bodyX - flippedTarget.bodyX)).toBeGreaterThan(20);
    expect(Math.abs(pet.pose.bodyRy - initialBodyRy)).toBeLessThan(35);
    expect(Math.abs(pet.pose.bodyRy - flippedTarget.bodyRy)).toBeGreaterThan(50);
  });

  it("smoothly fades out active props when state is interrupted", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";
    pet.hoverX = pet.x + ACTOR_W / 2 + 8;
    pet.hoverY = pet.y + ACTOR_H / 2;
    setState(pet, "sleep", { nextDecision: 6.0 });
    pet.stateTime = 2.0;

    expect(computePropRenderState(pet).kind).toBe("bed");
    expect(computePropRenderState(pet).appear).toBeCloseTo(1);

    // Interrupt sleep via cursor hover wake -> idle.
    stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false, lookAtCursor: true });
    expect(pet.state).toBe("idle");

    const rightAfter = computePropRenderState(pet);
    expect(rightAfter.kind).toBe("bed");
    expect(rightAfter.appear).toBeGreaterThan(0.8);

    // Fade out gradually over ~0.45s.
    stepCompanionPhysics(pet, 0.2, surfaces, { reducedMotion: false, lookAtCursor: false });
    const midFade = computePropRenderState(pet);
    expect(midFade.kind).toBe("bed");
    expect(midFade.appear).toBeGreaterThan(0.2);
    expect(midFade.appear).toBeLessThan(0.7);

    stepCompanionPhysics(pet, 0.35, surfaces, { reducedMotion: false, lookAtCursor: false });
    const doneFade = computePropRenderState(pet);
    expect(doneFade.kind).toBe("none");
    expect(doneFade.appear).toBe(0);
  });

  it("blocks awkward immediate animation pairings", () => {
    const anchor = makeAnchor(100, 260, 400, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
    });
    const avoided: Partial<Record<CompanionState, string[]>> = {
      sleep: [
        "doze",
        "snooze_1",
        "snooze_2",
        "t_bag",
        "jump",
        "crawl",
        "climb_route",
        "sneak",
        "shush",
      ],
      crawl: [
        "sleep",
        "doze",
        "snooze_1",
        "snooze_2",
        "sit_2",
        "mine",
        "craft",
        "chest",
        "jump",
        "climb_route",
        "greet",
        "t_bag",
      ],
      sit_1: ["sit_2", "snooze_2", "crawl", "jump", "t_bag", "climb_route", "sneak"],
      sit_2: [
        "sit_1",
        "snooze_1",
        "crawl",
        "jump",
        "t_bag",
        "sneak",
        "shush",
        "mine",
        "craft",
        "chest",
        "sleep",
      ],
      snooze_1: [
        "sit_2",
        "snooze_2",
        "doze",
        "jump",
        "t_bag",
        "crawl",
        "climb_route",
        "mine",
        "craft",
        "chest",
        "sneak",
        "shush",
      ],
      snooze_2: [
        "sit_1",
        "snooze_1",
        "doze",
        "sleep",
        "jump",
        "t_bag",
        "crawl",
        "climb_route",
        "mine",
        "craft",
        "chest",
        "sneak",
        "shush",
        "crouch",
      ],
      t_bag: ["sleep", "doze", "snooze_1", "snooze_2", "crawl"],
      walk: ["snooze_1", "snooze_2", "sleep", "doze"],
      mine: ["sleep", "snooze_1", "snooze_2", "doze", "crawl", "shush"],
      craft: ["sleep", "snooze_1", "snooze_2", "doze", "crawl", "shush"],
    };

    for (const [source, blocked] of Object.entries(avoided) as Array<[CompanionState, string[]]>) {
      const pet = createInitialCompanion(260, 260 - ACTOR_H);
      pet.anchorEl = anchor;
      pet.surface = "ledge";
      setState(pet, source);
      const ids = getNextBehaviorCandidates(pet, surfaces, "active").map((c) => c.id);
      for (const bad of blocked) {
        expect(ids).not.toContain(bad);
      }
    }
  });

  it("favors natural follow-up chains over awkward alternatives", () => {
    const anchor = makeAnchor(100, 260, 400, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
    });
    const weightOf = (candidates: BehaviorCandidate[], id: string): number =>
      candidates.find((c) => c.id === id)?.weight ?? 0;

    const from = (state: CompanionState): BehaviorCandidate[] => {
      const pet = createInitialCompanion(260, 260 - ACTOR_H);
      pet.anchorEl = anchor;
      pet.surface = "ledge";
      setState(pet, state);
      return getNextBehaviorCandidates(pet, surfaces, "active");
    };

    const afterSit1 = from("sit_1");
    expect(weightOf(afterSit1, "snooze_1")).toBeGreaterThan(weightOf(afterSit1, "mine"));
    expect(weightOf(afterSit1, "snooze_1")).toBeGreaterThan(weightOf(afterSit1, "shush"));

    const afterSit2 = from("sit_2");
    expect(weightOf(afterSit2, "snooze_2")).toBeGreaterThan(weightOf(afterSit2, "crouch"));
    expect(weightOf(afterSit2, "snooze_2")).toBeGreaterThan(weightOf(afterSit2, "climb_route"));

    const afterCrouch = from("crouch");
    expect(weightOf(afterCrouch, "sneak")).toBeGreaterThan(weightOf(afterCrouch, "greet"));
    expect(weightOf(afterCrouch, "shush")).toBeGreaterThan(weightOf(afterCrouch, "craft"));

    const afterCrawl = from("crawl");
    expect(weightOf(afterCrawl, "crouch")).toBeGreaterThan(weightOf(afterCrawl, "walk"));
    expect(weightOf(afterCrawl, "sneak")).toBeGreaterThan(weightOf(afterCrawl, "nod"));

    const afterDoze = from("doze");
    expect(weightOf(afterDoze, "sleep")).toBeGreaterThan(weightOf(afterDoze, "walk"));
    expect(weightOf(afterDoze, "sleep")).toBeGreaterThan(weightOf(afterDoze, "craft"));

    const afterMine = from("mine");
    expect(weightOf(afterMine, "craft")).toBeGreaterThan(weightOf(afterMine, "t_bag"));
    expect(weightOf(afterMine, "chest")).toBeGreaterThan(weightOf(afterMine, "crouch"));

    const afterSleep = from("sleep");
    expect(weightOf(afterSleep, "stand")).toBeGreaterThan(weightOf(afterSleep, "crouch"));
    expect(weightOf(afterSleep, "idle")).toBeGreaterThan(weightOf(afterSleep, "mine"));
    expect(weightOf(afterSleep, "greet")).toBeGreaterThan(weightOf(afterSleep, "crouch"));
  });

  it("applies history anti-ping-pong, sleep fatigue, work streak cooldown, and stationary boost", () => {
    const anchor = makeAnchor(100, 260, 400, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
    });
    const weightOf = (candidates: BehaviorCandidate[], id: string): number =>
      candidates.find((c) => c.id === id)?.weight ?? 0;

    // Anti-ping-pong damping after repeating sit_1 -> snooze_1 -> sit_1.
    const freshSit1 = createInitialCompanion(260, 260 - ACTOR_H);
    freshSit1.anchorEl = anchor;
    freshSit1.surface = "ledge";
    setState(freshSit1, "sit_1");
    const repeatSit1 = createInitialCompanion(260, 260 - ACTOR_H);
    repeatSit1.anchorEl = anchor;
    repeatSit1.surface = "ledge";
    repeatSit1.recentBehaviors = ["sit_1", "snooze_1", "sit_1"];
    setState(repeatSit1, "sit_1");
    expect(
      weightOf(getNextBehaviorCandidates(repeatSit1, surfaces, "active"), "snooze_1"),
    ).toBeLessThan(weightOf(getNextBehaviorCandidates(freshSit1, surfaces, "active"), "snooze_1"));

    // Sleep fatigue after recent full sleep.
    const freshStand = createInitialCompanion(260, 260 - ACTOR_H);
    freshStand.anchorEl = anchor;
    freshStand.surface = "ledge";
    setState(freshStand, "stand");
    const restedStand = createInitialCompanion(260, 260 - ACTOR_H);
    restedStand.anchorEl = anchor;
    restedStand.surface = "ledge";
    restedStand.recentBehaviors = ["sleep", "stand"];
    setState(restedStand, "stand");
    expect(
      weightOf(getNextBehaviorCandidates(restedStand, surfaces, "active"), "sleep"),
    ).toBeLessThan(weightOf(getNextBehaviorCandidates(freshStand, surfaces, "active"), "sleep"));

    // Work-streak damping inside craft after mine.
    const freshCraft = createInitialCompanion(260, 260 - ACTOR_H);
    freshCraft.anchorEl = anchor;
    freshCraft.surface = "ledge";
    setState(freshCraft, "craft");
    const streakCraft = createInitialCompanion(260, 260 - ACTOR_H);
    streakCraft.anchorEl = anchor;
    streakCraft.surface = "ledge";
    streakCraft.recentBehaviors = ["mine"];
    setState(streakCraft, "craft");
    const freshCraftCandidates = getNextBehaviorCandidates(freshCraft, surfaces, "active");
    const streakCraftCandidates = getNextBehaviorCandidates(streakCraft, surfaces, "active");
    expect(weightOf(streakCraftCandidates, "chest")).toBeLessThan(
      weightOf(freshCraftCandidates, "chest"),
    );
    expect(weightOf(streakCraftCandidates, "walk")).toBeGreaterThan(
      weightOf(freshCraftCandidates, "walk"),
    );

    // Stationary-streak movement boost.
    const stillStand = createInitialCompanion(260, 260 - ACTOR_H);
    stillStand.anchorEl = anchor;
    stillStand.surface = "ledge";
    stillStand.recentBehaviors = ["idle", "nod", "greet"];
    setState(stillStand, "stand");
    expect(
      weightOf(getNextBehaviorCandidates(stillStand, surfaces, "active"), "walk"),
    ).toBeGreaterThan(weightOf(getNextBehaviorCandidates(freshStand, surfaces, "active"), "walk"));
  });

  it("weights behaviors by badge/surface context and keeps a safe fallback", () => {
    const anchor = makeAnchor(100, 260, 400, 120);
    const ledgeSurfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
    });
    const badgeSurfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
      badges: [{ left: 290, right: 330, top: 210, bottom: 230, centerX: 310, centerY: 220 }],
    });
    const weightOf = (candidates: BehaviorCandidate[], id: string): number =>
      candidates.find((c) => c.id === id)?.weight ?? 0;

    const walker = createInitialCompanion(260, 260 - ACTOR_H);
    walker.anchorEl = anchor;
    walker.surface = "ledge";
    setState(walker, "walk");
    expect(
      weightOf(getNextBehaviorCandidates(walker, badgeSurfaces, "active"), "mine"),
    ).toBeCloseTo(
      weightOf(getNextBehaviorCandidates(walker, ledgeSurfaces, "active"), "mine") * 1.8,
      5,
    );

    const idleLedge = createInitialCompanion(260, 260 - ACTOR_H);
    idleLedge.anchorEl = anchor;
    idleLedge.surface = "ledge";
    setState(idleLedge, "idle");
    const ledgeCandidates = getNextBehaviorCandidates(idleLedge, ledgeSurfaces, "active");
    expect(weightOf(ledgeCandidates, "sit_2")).toBeGreaterThan(weightOf(ledgeCandidates, "sit_1"));

    const floorSurfaces = createSurfaces();
    const idleFloor = createInitialCompanion(260, 600 - ACTOR_H);
    idleFloor.surface = "floor";
    setState(idleFloor, "idle");
    const floorIds = getNextBehaviorCandidates(idleFloor, floorSurfaces, "active").map((c) => c.id);
    expect(floorIds).not.toContain("sit_2");
    expect(floorIds).not.toContain("snooze_2");

    // Tight constraints: calm + floor + narrow anchor + aggressive excludeIds.
    const narrowAnchor = makeAnchor(100, 260, 40, 120);
    const narrowSurfaces = createSurfaces({
      ledges: [{ el: narrowAnchor, kind: "ledge", left: 100, right: 140, top: 260 }],
    });
    const constrained = createInitialCompanion(95, 600 - ACTOR_H);
    constrained.anchorEl = narrowAnchor;
    constrained.surface = "floor";
    setState(constrained, "crawl");
    const fallback = getNextBehaviorCandidates(
      constrained,
      narrowSurfaces,
      "calm",
      ACTOR_W,
      ACTOR_H,
      ["crouch", "sneak", "shush", "sit_1", "stand", "idle", "walk", "nod"],
    );
    expect(fallback.length).toBeGreaterThan(0);
    expect(fallback.every((c) => c.weight > 0)).toBe(true);
  });

  it("records bounded recentBehaviors and avoids blocked transitions during live stepping", () => {
    const anchor = makeAnchor(100, 260, 400, 120);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 500, top: 260 }],
    });
    const pet = createInitialCompanion(260, 260 - ACTOR_H);
    pet.anchorEl = anchor;
    pet.surface = "ledge";
    setState(pet, "idle");

    let rngStep = 0;
    vi.spyOn(Math, "random").mockImplementation(() => {
      rngStep = (rngStep + 0.37) % 1;
      return rngStep;
    });

    try {
      for (let i = 0; i < 12; i++) {
        const beforeCandidates = getNextBehaviorCandidates(pet, surfaces, "active");
        const allowedIds = new Set(beforeCandidates.map((c) => c.id));
        if (pet.state === "jump" || pet.state === "fall" || pet.state === "land") {
          for (
            let f = 0;
            f < 100 && (pet.state === "jump" || pet.state === "fall" || pet.state === "land");
            f++
          ) {
            stepCompanionPhysics(pet, 0.02, surfaces, { reducedMotion: false, behavior: "active" });
          }
          continue;
        }
        pet.nextDecision = 0.05;
        pet.stateTime = 0.1;
        stepCompanionPhysics(pet, 0.02, surfaces, { reducedMotion: false, behavior: "active" });
        const picked = pet.lastMotion;
        if (allowedIds.size > 0 && pet.state !== "mount_wall" && pet.state !== "climb") {
          expect(allowedIds.has(picked as BehaviorCandidate["id"])).toBe(true);
        }
        expect(pet.recentBehaviors.length).toBeLessThanOrEqual(5);
      }
      expect(pet.recentBehaviors.length).toBeGreaterThan(0);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("climbs off a high container edge without teleporting downward or re-mantling immediately", () => {
    vi.spyOn(Math, "random").mockReturnValue(0.1);
    try {
      // Standalone high container: top = 110, standing pet.y = 34.
      const container = makeAnchor(160, 110, 320, 360);
      const surfaces = createSurfaces({
        ledges: [{ el: container, kind: "ledge", left: 160, right: 480, top: 110 }],
      });
      const pet = createInitialCompanion(162, 110 - ACTOR_H);
      pet.anchorEl = container;
      pet.surface = "ledge";

      startClimbFromCurrentEdge(pet, surfaces, "left", null, null, ACTOR_W, ACTOR_H);
      expect(pet.state).toBe("mount_wall");
      expect(pet.climbDir).toBe(1);
      expect(pet.lastMantleEl).toBe(container);
      // Should smoothly step down over the top corner, not teleport down by actorH.
      const expectedCornerY = 110 - Math.round(ACTOR_H * 0.24);
      expect(pet.moveTransition.toY).toBe(expectedCornerY);

      let prevY = pet.y;
      for (let i = 0; i < 60 && pet.state === "mount_wall"; i++) {
        stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false });
        expect(pet.y - prevY).toBeLessThan(12);
        prevY = pet.y;
      }
      expect(pet.state).toBe("climb");
      expect(pet.lastMantleEl).toBe(container);

      // Climbing past the container's top must not immediately re-mantle it.
      for (let i = 0; i < 40; i++) {
        stepCompanionPhysics(pet, 0.02, surfaces, { reducedMotion: false });
        expect(pet.state).toBe("climb");
      }

      // When an aligned wall/ledge rises above the container edge, climbing UP stays above MIN_CLIMB_Y (8) without teleporting to actorH + 8.
      const tallContainer = makeAnchor(160, 120, 320, 350);
      const wallAbove = makeAnchor(160, 20, 320, 100);
      const alignedSurfaces = createSurfaces({
        ledges: [
          { el: tallContainer, kind: "ledge", left: 160, right: 480, top: 120 },
          { el: wallAbove, kind: "ledge", left: 160, right: 480, top: 20 },
        ],
      });
      const climber = createInitialCompanion(162, 120 - ACTOR_H);
      climber.anchorEl = tallContainer;
      climber.surface = "ledge";
      startClimbFromCurrentEdge(climber, alignedSurfaces, "left", null, null, ACTOR_W, ACTOR_H);
      expect(climber.state).toBe("mount_wall");
      expect(climber.climbDir).toBe(-1);
      expect(climber.moveTransition.toY).toBe(120 - ACTOR_H);

      prevY = climber.y;
      for (let i = 0; i < 40 && climber.state === "mount_wall"; i++) {
        stepCompanionPhysics(climber, 0.016, alignedSurfaces, { reducedMotion: false });
        expect(Math.abs(climber.y - prevY)).toBeLessThan(12);
        prevY = climber.y;
      }
      expect(climber.state).toBe("climb");
      // First climb frame at y = 34 must climb smoothly upward, never snap downward to actorH + 8 (84).
      const yBeforeClimb = climber.y;
      stepCompanionPhysics(climber, 0.05, alignedSurfaces, { reducedMotion: false });
      expect(climber.y).toBeLessThanOrEqual(yBeforeClimb);
      expect(climber.y).toBeLessThan(ACTOR_H);
    } finally {
      vi.restoreAllMocks();
    }
  });

  it("rides micro-scrolls and simply falls on scroll down, scroll up, or clip exit without grabbing", () => {
    let rowTop = 260;
    let lowerRowTop = 360;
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
    const lowerRowEl: AnchorHandle = {
      isConnected: true,
      getBoundingClientRect: () => ({
        left: 120,
        top: lowerRowTop,
        right: 480,
        bottom: lowerRowTop + 44,
        width: 360,
        height: 44,
      }),
    };
    const surfaces = createSurfaces({
      ledges: [
        { el: rowEl, kind: "row", left: 120, right: 480, top: rowTop },
        { el: lowerRowEl, kind: "row", left: 120, right: 480, top: lowerRowTop },
      ],
      getScrollClipForElement: () => ({ top: 100, bottom: 520 }),
    });

    // Micro scroll (-4px) rides cleanly in idle.
    const downPet = createInitialCompanion(220, rowTop - ACTOR_H);
    downPet.anchorEl = rowEl;
    downPet.surface = "row";
    setState(downPet, "idle");
    stepCompanionPhysics(downPet, 0.016, surfaces, { reducedMotion: false, scrollReact: true });
    rowTop -= 4;
    lowerRowTop -= 4;
    surfaces.ledges[0].top = rowTop;
    surfaces.ledges[1].top = lowerRowTop;
    stepCompanionPhysics(downPet, 0.05, surfaces, { reducedMotion: false, scrollReact: true });
    expect(downPet.state).toBe("idle");
    expect(downPet.y).toBe(rowTop - ACTOR_H);

    // Scroll down (-20px) detaches directly into fall (never edge_grab) and lands cleanly below.
    rowTop -= 20;
    lowerRowTop -= 20;
    surfaces.ledges[0].top = rowTop;
    surfaces.ledges[1].top = lowerRowTop;
    stepCompanionPhysics(downPet, 0.016, surfaces, { reducedMotion: false, scrollReact: true });
    expect(downPet.state).toBe("fall");
    for (let i = 0; i < 100 && downPet.state === "fall"; i++) {
      stepCompanionPhysics(downPet, 0.016, surfaces, { reducedMotion: false, scrollReact: true });
      expect(downPet.state).not.toBe("edge_grab");
    }
    expect(downPet.state).toBe("land");

    // Scroll up (+20px) also detaches directly into fall (never edge_grab).
    rowTop = 260;
    lowerRowTop = 360;
    surfaces.ledges[0].top = rowTop;
    surfaces.ledges[1].top = lowerRowTop;
    const upPet = createInitialCompanion(220, rowTop - ACTOR_H);
    upPet.anchorEl = rowEl;
    upPet.surface = "row";
    setState(upPet, "idle");
    stepCompanionPhysics(upPet, 0.016, surfaces, { reducedMotion: false, scrollReact: true });
    rowTop += 20;
    lowerRowTop += 20;
    surfaces.ledges[0].top = rowTop;
    surfaces.ledges[1].top = lowerRowTop;
    stepCompanionPhysics(upPet, 0.016, surfaces, { reducedMotion: false, scrollReact: true });
    expect(upPet.state).toBe("fall");
    for (let i = 0; i < 100 && upPet.state === "fall"; i++) {
      stepCompanionPhysics(upPet, 0.016, surfaces, { reducedMotion: false, scrollReact: true });
      expect(upPet.state).not.toBe("edge_grab");
    }
    expect(upPet.state).toBe("land");

    // scrollReact: false rides through scroll until exiting clip, then falls.
    rowTop = 260;
    surfaces.ledges[0].top = rowTop;
    const calmPet = createInitialCompanion(220, rowTop - ACTOR_H);
    calmPet.anchorEl = rowEl;
    calmPet.surface = "row";
    setState(calmPet, "idle");
    stepCompanionPhysics(calmPet, 0.016, surfaces, { reducedMotion: false, scrollReact: false });
    rowTop += 40;
    stepCompanionPhysics(calmPet, 0.016, surfaces, { reducedMotion: false, scrollReact: false });
    expect(calmPet.state).toBe("idle");
    expect(calmPet.y).toBe(rowTop - ACTOR_H);
    rowTop = 70;
    stepCompanionPhysics(calmPet, 0.016, surfaces, { reducedMotion: false, scrollReact: false });
    expect(calmPet.state).toBe("fall");
    expect(calmPet.vy).toBe(0);
  });

  it("climbs up in the middle of a row via edge_grab then mantle, and gates mid_climb availability", () => {
    const upperRow = makeAnchor(120, 190, 360, 44);
    const lowerRow = makeAnchor(120, 260, 360, 44);
    const stackedSurfaces = createSurfaces({
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 190 },
        { el: lowerRow, kind: "row", left: 120, right: 480, top: 260 },
      ],
    });
    const pet = createInitialCompanion(260, 260 - ACTOR_H);
    pet.anchorEl = lowerRow;
    pet.surface = "row";
    pet.facing = 1;
    setState(pet, "idle");

    const upTarget = findMidClimbUpTarget(pet, stackedSurfaces);
    expect(upTarget?.el).toBe(upperRow);
    expect(getNextBehaviorCandidates(pet, stackedSurfaces, "active").map((c) => c.id)).toContain(
      "mid_climb",
    );
    expect(getNextBehaviorCandidates(pet, stackedSurfaces, "calm").map((c) => c.id)).not.toContain(
      "mid_climb",
    );

    // Single isolated ledge with floor far below (>160px) excludes mid_climb.
    const loneRow = makeAnchor(120, 260, 360, 44);
    const loneSurfaces = createSurfaces({
      ledges: [{ el: loneRow, kind: "row", left: 120, right: 480, top: 260 }],
    });
    const lonePet = createInitialCompanion(260, 260 - ACTOR_H);
    lonePet.anchorEl = loneRow;
    lonePet.surface = "row";
    setState(lonePet, "idle");
    expect(
      getNextBehaviorCandidates(lonePet, loneSurfaces, "active").map((c) => c.id),
    ).not.toContain("mid_climb");

    if (!upTarget) throw new Error("expected upTarget");
    startMidClimbUp(pet, upTarget, stackedSurfaces);
    expect(pet.state).toBe("edge_grab");
    expect(pet.anchorEl).toBe(upperRow);

    let sawMantle = false;
    let reachedUpper = false;
    for (let i = 0; i < 120; i++) {
      stepCompanionPhysics(pet, 0.02, stackedSurfaces, { reducedMotion: false, behavior: "still" });
      if (pet.state === "mantle") sawMantle = true;
      if (sawMantle && pet.state === "idle") {
        reachedUpper = true;
        break;
      }
    }
    expect(sawMantle).toBe(true);
    expect(reachedUpper).toBe(true);
    expect(pet.anchorEl).toBe(upperRow);
    expect(pet.y).toBe(190 - ACTOR_H);
  });

  it("climbs down in the middle of a row with braced support onto adjacent or distant lower platforms", () => {
    // Case A: adjacent lower row within arm reach lands directly.
    const upperRow = makeAnchor(120, 180, 360, 44);
    const lowerRow = makeAnchor(120, 240, 360, 44);
    const closeSurfaces = createSurfaces({
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 180 },
        { el: lowerRow, kind: "row", left: 120, right: 480, top: 240 },
      ],
    });
    const pet = createInitialCompanion(260, 180 - ACTOR_H);
    pet.anchorEl = upperRow;
    pet.surface = "row";
    pet.facing = 1;
    setState(pet, "idle");

    const closeDown = findMidClimbDownTarget(pet, closeSurfaces);
    expect(closeDown?.el).toBe(lowerRow);
    if (!closeDown) throw new Error("expected closeDown");
    startMidClimbDown(pet, closeDown, closeSurfaces);
    expect(pet.state).toBe("climb_down");

    for (let i = 0; i < 80 && pet.state === "climb_down"; i++) {
      stepCompanionPhysics(pet, 0.02, closeSurfaces, { reducedMotion: false, behavior: "still" });
    }
    expect(pet.state).toBe("land");
    expect(pet.anchorEl).toBe(lowerRow);
    expect(pet.y).toBe(240 - ACTOR_H);

    // Case B: distant lower row beyond arm reach buffers down to hang height, then drops gently to land.
    const farLower = makeAnchor(120, 320, 360, 44);
    const farSurfaces = createSurfaces({
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 180 },
        { el: farLower, kind: "row", left: 120, right: 480, top: 320 },
      ],
    });
    const farPet = createInitialCompanion(260, 180 - ACTOR_H);
    farPet.anchorEl = upperRow;
    farPet.surface = "row";
    farPet.facing = 1;
    setState(farPet, "idle");

    const farDown = findMidClimbDownTarget(farPet, farSurfaces);
    expect(farDown?.el).toBe(farLower);
    if (!farDown) throw new Error("expected farDown");
    startMidClimbDown(farPet, farDown, farSurfaces);
    expect(farPet.state).toBe("climb_down");

    for (let i = 0; i < 80 && farPet.state === "climb_down"; i++) {
      stepCompanionPhysics(farPet, 0.02, farSurfaces, { reducedMotion: false, behavior: "still" });
    }
    expect(farPet.state).toBe("fall");
    expect(farPet.ignoreLandingEl).toBe(upperRow);
    expect(farPet.y).toBeCloseTo(180 - getGrabHandOffsetY(ACTOR_H), 1);

    for (let i = 0; i < 80 && farPet.state === "fall"; i++) {
      stepCompanionPhysics(farPet, 0.02, farSurfaces, { reducedMotion: false, behavior: "still" });
    }
    expect(farPet.state).toBe("land");
    expect(farPet.anchorEl).toBe(farLower);
    expect(farPet.y).toBe(320 - ACTOR_H);
  });

  it("jumps up onto a higher row and jumps down onto a lower row", () => {
    const upperRow = makeAnchor(120, 210, 360, 44);
    const midRow = makeAnchor(120, 274, 360, 44);
    const lowerRow = makeAnchor(120, 354, 360, 44);
    const surfaces = createSurfaces({
      ledges: [
        { el: upperRow, kind: "row", left: 120, right: 480, top: 210 },
        { el: midRow, kind: "row", left: 120, right: 480, top: 274 },
        { el: lowerRow, kind: "row", left: 120, right: 480, top: 354 },
      ],
    });

    // Jump UP from midRow (274) to upperRow (210, 64px higher).
    const upJumper = createInitialCompanion(260, 274 - ACTOR_H);
    upJumper.anchorEl = midRow;
    upJumper.surface = "row";
    upJumper.facing = 1;
    setState(upJumper, "idle");
    startDirectionalJump(upJumper, surfaces, "up");
    expect(upJumper.state).toBe("jump");
    expect(upJumper.vy).toBeLessThan(-275);
    for (let i = 0; i < 120 && (upJumper.state === "jump" || upJumper.state === "fall"); i++) {
      stepCompanionPhysics(upJumper, 0.016, surfaces, { reducedMotion: false });
    }
    expect(upJumper.state).toBe("land");
    expect(upJumper.anchorEl).toBe(upperRow);
    expect(upJumper.y).toBe(210 - ACTOR_H);

    // Jump DOWN from midRow (274) to lowerRow (354), passing through midRow via ignoreLandingEl.
    const downJumper = createInitialCompanion(260, 274 - ACTOR_H);
    downJumper.anchorEl = midRow;
    downJumper.surface = "row";
    downJumper.facing = 1;
    setState(downJumper, "idle");
    startDirectionalJump(downJumper, surfaces, "down");
    expect(downJumper.state).toBe("jump");
    expect(downJumper.ignoreLandingEl).toBe(midRow);
    for (let i = 0; i < 120 && (downJumper.state === "jump" || downJumper.state === "fall"); i++) {
      stepCompanionPhysics(downJumper, 0.016, surfaces, { reducedMotion: false });
    }
    expect(downJumper.state).toBe("land");
    expect(downJumper.anchorEl).toBe(lowerRow);
    expect(downJumper.y).toBe(354 - ACTOR_H);
  });

  it("mirrors edge_grab and climb_down poses for left/right hands, applies sway, and blends smoothly", () => {
    const clips = getDefaultAnimationPack();
    const pet = createInitialCompanion(200, 200);
    setState(pet, "edge_grab", { grabHand: "right", grabSwingAngle: 0 });
    const rightPose = computeTargetPose(pet, clips, { lookAtCursor: false });

    pet.grabHand = "left";
    const leftPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(rightPose.rArmRx).toBeGreaterThan(150);
    expect(leftPose.lArmRx).toBeCloseTo(rightPose.rArmRx, 4);
    expect(leftPose.rArmRx).toBeCloseTo(rightPose.lArmRx, 4);
    expect(leftPose.bodyRy).toBeCloseTo(-rightPose.bodyRy, 4);
    expect(leftPose.torsoRz).toBeCloseTo(-rightPose.torsoRz, 4);

    pet.grabSwingAngle = 12;
    const swayedPose = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(swayedPose.bodyRz).toBeCloseTo(leftPose.bodyRz + 12, 4);

    // Verify climb_down mirrors left/right hands cleanly.
    setState(pet, "climb_down", { grabHand: "right" });
    pet.stateTime = 0.26;
    const downRight = computeTargetPose(pet, clips, { lookAtCursor: false });
    pet.grabHand = "left";
    const downLeft = computeTargetPose(pet, clips, { lookAtCursor: false });
    expect(downLeft.lArmRx).toBeCloseTo(downRight.rArmRx, 4);
    expect(downLeft.rArmRx).toBeCloseTo(downRight.lArmRx, 4);
    expect(downLeft.bodyRy).toBeCloseTo(-downRight.bodyRy, 4);

    // Verify smooth 60fps transitions across idle/walk/edge_grab/climb_down/fall/mantle.
    const chain: CompanionState[] = ["idle", "walk", "edge_grab", "climb_down", "fall", "mantle"];
    const dt = 1 / 60;
    for (const from of chain) {
      for (const to of chain) {
        if (from === to) continue;
        const p = createInitialCompanion(200, 240);
        setState(p, from);
        p.pose = computeTargetPose(p, clips, { lookAtCursor: false });
        p.poseBlend.fromPose = null;
        setState(p, to);
        const target = computeTargetPose(p, clips, { lookAtCursor: false });
        let prev = { ...p.pose };
        for (let i = 0; i < 60 && p.poseBlend.fromPose !== null; i++) {
          blendPose(p, target, dt);
          expect(Number.isFinite(p.pose.rArmRx)).toBe(true);
          expect(Number.isFinite(p.pose.lArmRx)).toBe(true);
          expect(Math.abs(p.pose.rArmRx - prev.rArmRx)).toBeLessThan(40);
          expect(Math.abs(p.pose.lArmRx - prev.lArmRx)).toBeLessThan(40);
          prev = { ...p.pose };
        }
        expect(p.poseBlend.fromPose).toBeNull();
      }
    }
  });

  it("closes horizontal distance within ledge bounds and aims vertically when mining a badge", () => {
    const clips = getDefaultAnimationPack();
    const ledgeAnchor = makeAnchor(180, 376, 120, 40);
    const companion = createInitialCompanion(200, 300);
    companion.anchorEl = ledgeAnchor;
    companion.surface = "ledge";
    const surfaces = createSurfaces({
      ledges: [{ el: ledgeAnchor, kind: "ledge", left: 180, right: 300, top: 376 }],
      badges: [{ left: 270, right: 310, top: 295, bottom: 315, centerX: 290, centerY: 305 }],
    });

    expect(pickMineTarget(companion, surfaces)).toBe("badge");
    // Steps right into striking reach without leaving ledge right bound (300 - ACTOR_W - 4 = 246).
    expect(companion.x).toBeGreaterThan(200);
    expect(companion.x).toBeLessThanOrEqual(300 - ACTOR_W - 4);
    expect(companion.facing).toBe(1);

    setState(companion, "mine");
    companion.stateTime = 0.36;
    const highAim = computeTargetPose(companion, clips, { lookAtCursor: false });

    companion.mineTargetY = 365;
    const lowAim = computeTargetPose(companion, clips, { lookAtCursor: false });

    expect(highAim.rArmRx).toBeGreaterThan(lowAim.rArmRx);
    expect(highAim.headRx).toBeGreaterThan(lowAim.headRx);
    expect(highAim.torsoRx).toBeGreaterThan(lowAim.torsoRx);
  });

  it("uses themed CSS variables for tether colors and exposes drag and state helpers", () => {
    const surfaces = createSurfaces();
    const companion = createInitialCompanion(200, 300);
    beginPointerDrag(
      companion,
      companion.x + ACTOR_W / 2 + 30,
      companion.y + ACTOR_H / 2,
      ACTOR_W,
      ACTOR_H,
    );

    const lowTether = stepCompanionPhysics(companion, 0.016, surfaces, { reducedMotion: false });
    expect(lowTether.visible).toBe(true);
    expect(lowTether.color).toBe("var(--companion-tether)");

    companion.drag.resistTension = 0.85;
    companion.drag.resistTime = 0.7;
    const warnTether = stepCompanionPhysics(companion, 0.016, surfaces, { reducedMotion: false });
    expect(warnTether.visible).toBe(true);
    expect(warnTether.color).toBe("var(--companion-tether-warn)");

    expect(cancelPointerDrag(companion)).toBe(true);
    expect(companion.state).toBe("idle");
    expect(companion.drag.resistTension).toBe(0);

    beginPointerDrag(
      companion,
      companion.x + ACTOR_W / 2 + 20,
      companion.y + ACTOR_H / 2,
      ACTOR_W,
      ACTOR_H,
    );
    expect(endPointerDrag(companion)).toBe(true);
    expect(companion.state).toBe("idle");

    expect(isAirborneState("edge_grab")).toBe(true);
    expect(isAirborneState("idle")).toBe(false);
    expect(isMovingState("walk")).toBe(true);
    expect(isMovingState("sit_1")).toBe(false);
  });

  it("clamps horizontal bounds to the stage when anchor is wider than the stage", () => {
    const surfaces = createSurfaces();
    const wideAnchor = makeAnchor(100, 260, 2000, 56);
    const pet = createInitialCompanion(200, 260 - ACTOR_H);
    pet.anchorEl = wideAnchor;
    pet.surface = "row";

    const bounds = getHorizontalBounds(pet, surfaces.sRect, ACTOR_W, 4);
    expect(bounds).toEqual({ minX: 104, maxX: 800 - ACTOR_W - 4, narrow: false });

    const offStage = createInitialCompanion(200, 260 - ACTOR_H);
    offStage.anchorEl = makeAnchor(1000, 260, 200, 40);
    const emptyBounds = getHorizontalBounds(offStage, surfaces.sRect, ACTOR_W, 4);
    expect(emptyBounds.narrow).toBe(true);
    expect(emptyBounds.minX).toBe(emptyBounds.maxX);
    expect(emptyBounds.minX).toBe(surfaces.sRect.width - ACTOR_W - 4);
  });

  it("walks toward the stage-clamped edge for anchors wider than the stage", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(700, 260 - ACTOR_H);
    pet.anchorEl = makeAnchor(100, 260, 2000, 56);
    pet.surface = "row";
    pet.facing = -1;
    setState(pet, "idle");

    walkToEdgeAndClimb(pet, surfaces, ACTOR_W);
    expect(pet.state).toBe("walk");
    expect(pet.facing).toBe(1);
    expect(pet.wantClimbEdge).toBe("right");
  });

  it("clamps climb start border and wall position inside the stage", () => {
    const surfaces = createSurfaces();

    const rightPet = createInitialCompanion(700, 260 - ACTOR_H);
    rightPet.anchorEl = makeAnchor(100, 260, 2000, 56);
    rightPet.surface = "row";
    startClimbFromCurrentEdge(rightPet, surfaces, "right", 1, null, ACTOR_W, ACTOR_H);
    expect(rightPet.state).toBe("mount_wall");
    expect(rightPet.climbWallX).toBe(surfaces.sRect.width - ACTOR_W);

    const leftPet = createInitialCompanion(200, 260 - ACTOR_H);
    leftPet.surface = "ledge";
    startClimbFromCurrentEdge(leftPet, surfaces, "left", -1, 2000, ACTOR_W, ACTOR_H);
    expect(leftPet.state).toBe("mount_wall");
    expect(leftPet.climbWallX).toBe(surfaces.sRect.width - ACTOR_W);

    const offLeftPet = createInitialCompanion(200, 260 - ACTOR_H);
    offLeftPet.surface = "ledge";
    startClimbFromCurrentEdge(offLeftPet, surfaces, "right", 1, -500, ACTOR_W, ACTOR_H);
    expect(offLeftPet.climbWallX).toBe(0);
  });

  it("finishes jump and lands on the floor when behavior switches to still mid-air", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";
    setState(pet, "jump");

    for (let i = 0; i < 5; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false, behavior: "active" });
    }
    expect(pet.state).toBe("jump");
    expect(pet.y).toBeLessThan(600 - ACTOR_H);

    for (let i = 0; i < 200 && pet.state !== "idle"; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, { reducedMotion: false, behavior: "still" });
    }

    expect(pet.state).toBe("idle");
    expect(pet.surface).toBe("floor");
    expect(pet.y).toBe(600 - ACTOR_H);
    expect(pet.anchorEl).toBeNull();
  });

  it("plays stationary animations normally while hovered and avoids movement behaviors after completion", () => {
    const surfaces = createSurfaces({
      badges: [{ left: 320, right: 360, top: 530, bottom: 550, centerX: 340, centerY: 540 }],
    });
    const pet = createInitialCompanion(240, 600 - ACTOR_H);
    pet.surface = "floor";
    setState(pet, "craft", { nextDecision: 0.5 });

    stepCompanionPhysics(pet, 0.2, surfaces, {
      reducedMotion: false,
      behavior: "active",
      hovered: true,
    });
    expect(pet.state).toBe("craft");
    expect(pet.stateTime).toBeCloseTo(0.2);
    expect(pet.x).toBe(240);
    expect(pet.y).toBe(600 - ACTOR_H);

    // Run through many transitions while hovered: never pick locomotion/climb/jump/doze.
    const forbidden = new Set([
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
    for (let i = 0; i < 400; i++) {
      stepCompanionPhysics(pet, 0.1, surfaces, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
        lookAtCursor: true,
      });
      expect(forbidden.has(pet.state)).toBe(false);
      expect(pet.x).toBe(240);
      expect(pet.y).toBe(600 - ACTOR_H);
    }
  });

  it("does not reposition companion toward a distant badge when pickMineTarget disallows repositioning", () => {
    const surfaces = createSurfaces({
      badges: [{ left: 265, right: 305, top: 530, bottom: 550, centerX: 285, centerY: 540 }],
    });
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    const startX = pet.x;

    const target = pickMineTarget(pet, surfaces, ACTOR_W, ACTOR_H, false);

    expect(target).toBe("grass");
    expect(pet.mineTarget).toBe("grass");
    expect(pet.x).toBe(startX);
  });

  it("stops horizontal locomotion immediately and returns to idle when hovered", () => {
    const surfaces = createSurfaces();
    for (const moveState of ["walk", "sneak", "crawl"] as const) {
      const pet = createInitialCompanion(250, 600 - ACTOR_H);
      pet.surface = "floor";
      pet.facing = 1;
      pet.wantClimbEdge = moveState === "walk" ? "right" : null;
      setState(pet, moveState);

      stepCompanionPhysics(pet, 0.25, surfaces, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
      });

      expect(pet.state).toBe("idle");
      expect(pet.wantClimbEdge).toBeNull();
      expect(pet.x).toBe(250);
      expect(pet.y).toBe(600 - ACTOR_H);
    }
  });

  it("finishes jump, fall, and land then returns to idle when hovered", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 600 - ACTOR_H);
    pet.surface = "floor";
    setState(pet, "jump");

    stepCompanionPhysics(pet, 0.08, surfaces, { reducedMotion: false, behavior: "active" });
    expect(pet.state).toBe("jump");
    expect(pet.y).toBeLessThan(600 - ACTOR_H);

    for (let i = 0; i < 200 && pet.state !== "idle"; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
      });
    }

    expect(pet.state).toBe("idle");
    expect(pet.surface).toBe("floor");
    expect(pet.y).toBe(600 - ACTOR_H);
  });

  it("finishes edge_grab and mantle onto ledge then returns to idle when hovered", () => {
    const anchor = makeAnchor(100, 260, 300, 200);
    const surfaces = createSurfaces({
      ledges: [{ el: anchor, kind: "ledge", left: 100, right: 400, top: 260 }],
    });
    const pet = createInitialCompanion(200, 320);
    startMidClimbUp(pet, surfaces.ledges[0], surfaces, ACTOR_W, ACTOR_H);
    expect(pet.state).toBe("edge_grab");

    let sawMantle = false;
    for (let i = 0; i < 200 && pet.state !== "idle"; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
      });
      if (pet.state === "mantle") sawMantle = true;
    }

    expect(sawMantle).toBe(true);
    expect(pet.state).toBe("idle");
    expect(pet.surface).toBe("ledge");
    expect(pet.anchorEl).toBe(anchor);
    expect(pet.y).toBe(260 - ACTOR_H);
  });

  it("finishes climb_down onto lower surface then returns to idle when hovered", () => {
    const upper = makeAnchor(100, 220, 300, 40);
    const lower = makeAnchor(100, 310, 300, 40);
    const surfaces = createSurfaces({
      ledges: [
        { el: upper, kind: "ledge", left: 100, right: 400, top: 220 },
        { el: lower, kind: "ledge", left: 100, right: 400, top: 310 },
      ],
    });
    const pet = createInitialCompanion(200, 220 - ACTOR_H);
    pet.anchorEl = upper;
    pet.surface = "ledge";
    startMidClimbDown(
      pet,
      { el: lower, kind: "ledge", left: 100, right: 400, top: 310 },
      surfaces,
      ACTOR_W,
      ACTOR_H,
    );
    expect(pet.state).toBe("climb_down");

    let sawLand = false;
    for (let i = 0; i < 200 && pet.state !== "idle"; i++) {
      stepCompanionPhysics(pet, 0.016, surfaces, {
        reducedMotion: false,
        behavior: "active",
        hovered: true,
      });
      if (pet.state === "land") sawLand = true;
    }

    expect(sawLand).toBe(true);
    expect(pet.state).toBe("idle");
    expect(pet.surface).toBe("ledge");
    expect(pet.anchorEl).toBe(lower);
    expect(pet.y).toBe(310 - ACTOR_H);
  });

  it("freezes position and stateTime during climb while hovered and resumes on unhover", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(12, 300);
    pet.surface = "wall-left";
    pet.climbWallX = 12;
    pet.climbDir = -1;
    setState(pet, "climb");

    const startX = pet.x;
    const startY = pet.y;
    const startTime = pet.stateTime;

    stepCompanionPhysics(pet, 0.25, surfaces, {
      reducedMotion: false,
      behavior: "active",
      hovered: true,
    });

    expect(pet.state).toBe("climb");
    expect(pet.x).toBe(startX);
    expect(pet.y).toBe(startY);
    expect(pet.stateTime).toBe(startTime);

    stepCompanionPhysics(pet, 0.25, surfaces, {
      reducedMotion: false,
      behavior: "active",
      hovered: false,
    });

    expect(pet.state).toBe("climb");
    expect(pet.y).toBeLessThan(startY);
    expect(pet.stateTime).toBeGreaterThan(startTime);
  });

  it("keeps resist_drag and dragged working while hovered", () => {
    const surfaces = createSurfaces();
    const pet = createInitialCompanion(200, 300);
    beginPointerDrag(pet, pet.x + ACTOR_W / 2 + 40, pet.y + ACTOR_H / 2, ACTOR_W, ACTOR_H);

    const tether = stepCompanionPhysics(pet, 0.016, surfaces, {
      reducedMotion: false,
      behavior: "active",
      hovered: true,
    });
    expect(pet.state).toBe("resist_drag");
    expect(tether.visible).toBe(true);

    pet.drag.pointerX = pet.x + ACTOR_W / 2 + 120;
    stepCompanionPhysics(pet, 0.016, surfaces, {
      reducedMotion: false,
      behavior: "active",
      hovered: true,
    });
    expect(pet.state).toBe("dragged");
    stepCompanionPhysics(pet, 0.016, surfaces, {
      reducedMotion: false,
      behavior: "active",
      hovered: true,
    });
    expect(pet.x).toBeGreaterThan(200);
  });
});
