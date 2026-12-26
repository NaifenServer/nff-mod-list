import { createZeroPose, REACTIVE_STATES } from "../constants.js";
import { computeActivePropRenderState } from "../pose/prop.js";
import type { CompanionEntity, CompanionState } from "../types.js";

function rollStateDuration(next: CompanionState, fallback?: number): number | null {
  switch (next) {
    case "walk":
      return 1.6 + Math.random() * 2.8;
    case "idle":
      return fallback ?? 1.4 + Math.random() * 2.8;
    case "stand":
      return fallback ?? 1.8 + Math.random() * 2.0;
    case "sit":
    case "sit_1":
    case "sit_2":
      return 2.8 + Math.random() * 4.2;
    case "nod":
      return 1.6 + Math.random() * 1.0;
    case "crouch":
      return 2.0 + Math.random() * 2.2;
    case "jump":
      return 0.8;
    case "doze":
      return 3.2 + Math.random() * 2.6;
    case "snooze_1":
    case "snooze_2":
      return 4.2 + Math.random() * 3.2;
    case "sleep":
      return fallback ?? 6.2 + Math.random() * 3.0;
    case "wave":
    case "greet":
      return 1.8 + Math.random() * 0.9;
    case "sneak":
      return 2.0 + Math.random() * 1.8;
    case "t_bag":
      return 1.4 + Math.random() * 0.9;
    case "shush":
      return 2.0 + Math.random() * 0.9;
    case "crawl":
      return 2.4 + Math.random() * 2.0;
    case "mine":
      return 3.6 + Math.random() * 1.4;
    case "craft":
      return 4.2 + Math.random() * 1.4;
    case "chest":
      return 4.2;
    case "climb":
      return 1.6 + Math.random() * 2.6;
    case "land":
      return 0.28;
    default:
      return null;
  }
}

export function createInitialCompanion(x = 310, y = 120): CompanionEntity {
  return {
    state: "idle",
    stateTime: 0,
    animTime: 0,
    nextDecision: 2.0,
    x,
    y,
    vx: 0,
    vy: 0,
    facing: 1,
    surface: "floor",
    anchorEl: null,
    climbDir: -1,
    climbWallX: 0,
    wantClimbEdge: null,
    hoverX: -999,
    hoverY: -999,
    lastMotion: "idle",
    recentBehaviors: [],
    checkedSidebarEdge: false,
    lastMantleEl: null,
    grabHand: "right",
    grabSwingAngle: 0,
    grabSwingVel: 0,
    ignoreLandingEl: null,
    mineTarget: "grass",
    mineTargetX: 0,
    mineTargetY: 0,
    exitingProp: null,
    moveTransition: {
      fromX: 0,
      fromY: 0,
      toX: 0,
      toY: 0,
      duration: 0.36,
      arc: 0,
      nextState: "idle",
      nextAnchor: null,
      nextSurface: "ledge",
      nextFacing: 1,
    },
    drag: {
      startX: 0,
      startY: 0,
      pointerX: 0,
      pointerY: 0,
      springX: 0,
      springY: 0,
      springVx: 0,
      springVy: 0,
      resistTime: 0,
      resistTension: 0,
      vx: 0,
      vy: 0,
    },
    anchorTracking: {
      trackedEl: null,
      lastTop: null,
      scrollMoveAccum: 0,
    },
    poseBlend: {
      fromPose: null,
      elapsed: 0,
      duration: 0.36,
      initialized: false,
      offsets: null,
      vels: null,
      stageMode: "none",
      postureShift: false,
    },
    pose: {
      ...createZeroPose(),
      bodyRy: 24,
      scaleY: 1,
    },
    poseVel: createZeroPose(),
  };
}

export function setState(
  companion: CompanionEntity,
  next: CompanionState,
  extra?: Partial<CompanionEntity>,
): void {
  if (next !== companion.state) {
    const currentProp = computeActivePropRenderState(companion);
    if (
      (currentProp.kind !== "none" || currentProp.handheld !== "none") &&
      currentProp.appear > 0.02
    ) {
      companion.exitingProp = {
        kind: currentProp.kind,
        handheld: currentProp.handheld,
        appear: currentProp.appear,
        side: currentProp.side,
        chestLidDeg: currentProp.chestLidDeg,
        crackStage: currentProp.crackStage,
        fadeRate: currentProp.kind === "bed" ? 2.4 : 3.2,
      };
    }
    companion.poseBlend.fromPose = { ...companion.pose };
    companion.poseBlend.elapsed = 0;
    companion.poseBlend.initialized = false;
    companion.poseBlend.offsets = null;
    companion.poseBlend.vels = null;
    companion.poseBlend.stageMode = "none";
    companion.poseBlend.postureShift = false;
    companion.poseBlend.duration = REACTIVE_STATES.has(next) ? 0.14 : next === "land" ? 0.1 : 0.36;
  }
  companion.state = next;
  companion.stateTime = 0;
  companion.animTime = 0;
  if (next === "walk") {
    companion.checkedSidebarEdge = false;
  } else if (next === "climb" || next === "mount_wall" || next === "fall") {
    companion.lastMantleEl = null;
  }
  if (
    next === "land" ||
    next === "climb" ||
    next === "mount_wall" ||
    next === "mantle" ||
    next === "edge_grab" ||
    next === "climb_down"
  ) {
    companion.ignoreLandingEl = null;
  }
  if (extra) {
    Object.assign(companion, extra);
  }
  if (next === "jump") {
    companion.anchorEl = null;
    companion.wantClimbEdge = null;
    companion.surface = "air";
    companion.vx = extra?.vx ?? companion.facing * 50;
    companion.vy = extra?.vy ?? -275;
    companion.nextDecision = 0.8;
  } else if (next === "mount_wall" || next === "mantle") {
    companion.nextDecision = companion.moveTransition.duration;
  } else {
    const duration = rollStateDuration(next, extra?.nextDecision);
    if (duration !== null) {
      companion.nextDecision = duration;
    }
  }
}
