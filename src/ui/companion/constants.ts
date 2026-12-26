import type { CompanionSize } from "../../domain/userSettings.js";
import type {
  BehaviorId,
  CompanionEntity,
  CompanionPose,
  CompanionState,
  RectLike,
  TetherRenderState,
} from "./types.js";

export const ACTOR_W = 50;
export const ACTOR_H = 76;
export const GRAVITY = 880;
export const MIN_CLIMB_Y = 8;

export function getGrabHandOffsetY(actorH = ACTOR_H): number {
  return Math.round(9 * (actorH / ACTOR_H));
}

export const COMPANION_BASE_SCALE = 1.3;

export const COMPANION_SIZE_SCALE: Record<CompanionSize, number> = {
  small: 0.75,
  medium: 1,
  large: 1.25,
  xlarge: 1.5,
};

export function getActorDimensions(size: CompanionSize): {
  scale: number;
  actorW: number;
  actorH: number;
} {
  const scale = Math.round(COMPANION_BASE_SCALE * COMPANION_SIZE_SCALE[size] * 1000) / 1000;
  return {
    scale,
    actorW: Math.round(ACTOR_W * scale),
    actorH: Math.round(ACTOR_H * scale),
  };
}

export const ANCHORED_STATES: ReadonlySet<CompanionState> = new Set([
  "idle",
  "stand",
  "walk",
  "sit",
  "sit_1",
  "sit_2",
  "nod",
  "crouch",
  "wave",
  "greet",
  "doze",
  "sneak",
  "t_bag",
  "shush",
  "snooze_1",
  "snooze_2",
  "sleep",
  "crawl",
  "mine",
  "craft",
  "chest",
]);

export const MOVEMENT_BEHAVIORS: readonly BehaviorId[] = [
  "walk",
  "climb_route",
  "mid_climb",
  "jump",
  "sneak",
  "crawl",
];

export const DOZING_BEHAVIORS: readonly BehaviorId[] = ["doze", "snooze_1", "snooze_2", "sleep"];

export const DOZING_STATES: ReadonlySet<CompanionState> = new Set([
  "doze",
  "snooze_1",
  "snooze_2",
  "sleep",
]);

export const STATIONARY_STILL_STATES: ReadonlySet<CompanionState> = new Set([
  "idle",
  "stand",
  "sit",
  "sit_1",
  "sit_2",
  "nod",
  "crouch",
  "wave",
  "greet",
  "doze",
  "t_bag",
  "shush",
  "snooze_1",
  "snooze_2",
  "sleep",
  "mine",
  "craft",
  "chest",
]);

export const LOOK_AT_CURSOR_STATES: ReadonlySet<CompanionState> = new Set([
  "idle",
  "stand",
  "sit",
  "sit_1",
  "sit_2",
  "crouch",
]);

export const REACTIVE_STATES: ReadonlySet<CompanionState> = new Set([
  "resist_drag",
  "dragged",
  "fall",
  "jump",
]);

export const LOCOMOTION_STATES: ReadonlySet<CompanionState> = new Set(["walk", "sneak", "crawl"]);

export const AIRBORNE_STATES: ReadonlySet<CompanionState> = new Set([
  "fall",
  "jump",
  "dragged",
  "climb",
  "mount_wall",
  "mantle",
  "edge_grab",
  "climb_down",
]);

export const MOVING_STATES: ReadonlySet<CompanionState> = new Set([
  "walk",
  "sneak",
  "crawl",
  "jump",
  "climb",
  "fall",
  "mantle",
  "mount_wall",
  "edge_grab",
  "climb_down",
]);

export const STATE_BASE_YAW: Partial<Record<CompanionState, number>> = {
  idle: 24,
  stand: 24,
  sit: 20,
  sit_1: 20,
  sit_2: 20,
  snooze_1: 20,
  snooze_2: 20,
  nod: 18,
  wave: 0,
  greet: 0,
  shush: 0,
  crouch: 32,
  t_bag: 32,
  sneak: 48,
  doze: 16,
  crawl: 78,
  mine: 54,
  craft: 54,
  chest: 64,
  sleep: 24,
};

export function isAnchoredState(state: CompanionState): boolean {
  return ANCHORED_STATES.has(state);
}

export function isDozingState(state: CompanionState): boolean {
  return DOZING_STATES.has(state);
}

export function isAirborneState(state: CompanionState): boolean {
  return AIRBORNE_STATES.has(state);
}

export function isMovingState(state: CompanionState): boolean {
  return MOVING_STATES.has(state);
}

export const HIDDEN_TETHER: TetherRenderState = {
  visible: false,
  x1: 0,
  y1: 0,
  x2: 0,
  y2: 0,
  color: "var(--companion-tether)",
  opacity: 0,
};

export function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

export function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

export function createZeroPose(): CompanionPose {
  return {
    bodyX: 0,
    bodyZ: 0,
    bodyRy: 0,
    bodyRx: 0,
    bodyRz: 0,
    bobY: 0,
    scaleY: 0,
    headRx: 0,
    headRy: 0,
    headRz: 0,
    headY: 0,
    headZ: 0,
    torsoRx: 0,
    torsoRy: 0,
    torsoRz: 0,
    torsoY: 0,
    lArmRx: 0,
    rArmRx: 0,
    lArmRy: 0,
    rArmRy: 0,
    lArmRz: 0,
    rArmRz: 0,
    armY: 0,
    lLegRx: 0,
    rLegRx: 0,
    lLegRy: 0,
    rLegRy: 0,
    lLegRz: 0,
    rLegRz: 0,
    lShinRx: 0,
    rShinRx: 0,
  };
}

export function getHorizontalBounds(
  companion: CompanionEntity,
  sRect: RectLike,
  actorW: number,
  pad: number,
): { minX: number; maxX: number; narrow: boolean } {
  const stageMinX = pad;
  const stageMaxX = sRect.width - actorW - pad;
  let minX = stageMinX;
  let maxX = stageMaxX;
  if (companion.anchorEl) {
    const r = companion.anchorEl.getBoundingClientRect();
    minX = Math.max(stageMinX, r.left - sRect.left + pad);
    maxX = Math.min(stageMaxX, r.right - sRect.left - actorW - pad);
  }
  if (minX >= maxX) {
    const center = clamp(
      (minX + maxX) / 2,
      Math.min(stageMinX, stageMaxX),
      Math.max(stageMinX, stageMaxX),
    );
    return { minX: center, maxX: center, narrow: true };
  }
  return { minX, maxX, narrow: false };
}
