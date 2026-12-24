import type { CompanionBehavior, CompanionSize } from "../../domain/schema.js";
import { type AnimationPackMap, sampleChannel } from "./animation.js";

export const ACTOR_W = 50;
export const ACTOR_H = 76;
export const GRAVITY = 880;
const MIN_CLIMB_Y = 8;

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

export interface CompanionStepOptions {
  reducedMotion: boolean;
  behavior?: CompanionBehavior;
  actorW?: number;
  actorH?: number;
  lookAtCursor?: boolean;
  scrollReact?: boolean;
}

export type CompanionState =
  | "idle"
  | "stand"
  | "walk"
  | "sit"
  | "sit_1"
  | "sit_2"
  | "nod"
  | "crouch"
  | "jump"
  | "wave"
  | "greet"
  | "doze"
  | "sneak"
  | "t_bag"
  | "shush"
  | "snooze_1"
  | "snooze_2"
  | "sleep"
  | "crawl"
  | "mine"
  | "craft"
  | "chest"
  | "mount_wall"
  | "climb"
  | "mantle"
  | "edge_grab"
  | "climb_down"
  | "resist_drag"
  | "dragged"
  | "fall"
  | "land";

const ANCHORED_STATES: ReadonlySet<CompanionState> = new Set([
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

const DOZING_STATES: ReadonlySet<CompanionState> = new Set([
  "doze",
  "snooze_1",
  "snooze_2",
  "sleep",
]);

const STATIONARY_STILL_STATES: ReadonlySet<CompanionState> = new Set([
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

const LOOK_AT_CURSOR_STATES: ReadonlySet<CompanionState> = new Set([
  "idle",
  "stand",
  "sit",
  "sit_1",
  "sit_2",
  "crouch",
]);

const REACTIVE_STATES: ReadonlySet<CompanionState> = new Set([
  "resist_drag",
  "dragged",
  "fall",
  "jump",
]);

const POSITION_POSE_KEYS: ReadonlySet<keyof CompanionPose> = new Set([
  "bodyX",
  "bodyZ",
  "bobY",
  "headY",
  "headZ",
  "torsoY",
  "armY",
]);

const PITCH_STAGE_KEYS: ReadonlySet<keyof CompanionPose> = new Set(["bodyRx", "bodyX", "bodyZ"]);

const HIP_STAGE_KEYS: ReadonlySet<keyof CompanionPose> = new Set([
  "bobY",
  "lLegRx",
  "rLegRx",
  "lShinRx",
  "rShinRx",
]);

const LOCOMOTION_STATES: ReadonlySet<CompanionState> = new Set(["walk", "sneak", "crawl"]);

const STATE_BASE_YAW: Partial<Record<CompanionState, number>> = {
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

export function isAnchoredState(state: CompanionState): boolean {
  return ANCHORED_STATES.has(state);
}

export function isDozingState(state: CompanionState): boolean {
  return DOZING_STATES.has(state);
}

export interface BadgeTarget {
  left: number;
  right: number;
  top: number;
  bottom: number;
  centerX: number;
  centerY: number;
}

export type CompanionSurfaceKind = "floor" | "ledge" | "row" | "wall-left" | "wall-right" | "air";

export interface RectLike {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
}

export interface AnchorHandle {
  isConnected: boolean;
  getBoundingClientRect(): RectLike;
}

export interface LedgeSurface {
  el: AnchorHandle;
  kind: "ledge" | "row";
  left: number;
  right: number;
  top: number;
}

export interface SurfaceSnapshot {
  sRect: RectLike;
  ledges: LedgeSurface[];
  badges?: BadgeTarget[];
  sidebarEdgeX: number | null;
  getScrollClipForElement: (el: AnchorHandle) => { top: number; bottom: number } | null;
}

export interface CompanionPose {
  bodyX: number;
  bodyZ: number;
  bodyRy: number;
  bodyRx: number;
  bodyRz: number;
  bobY: number;
  scaleY: number;
  headRx: number;
  headRy: number;
  headRz: number;
  headY: number;
  headZ: number;
  torsoRx: number;
  torsoRy: number;
  torsoRz: number;
  torsoY: number;
  lArmRx: number;
  rArmRx: number;
  lArmRy: number;
  rArmRy: number;
  lArmRz: number;
  rArmRz: number;
  armY: number;
  lLegRx: number;
  rLegRx: number;
  lLegRy: number;
  rLegRy: number;
  lLegRz: number;
  rLegRz: number;
  lShinRx: number;
  rShinRx: number;
}

export interface ExitingPropState {
  kind: PropKind;
  handheld: HandheldPropKind;
  appear: number;
  side: -1 | 0 | 1;
  chestLidDeg: number;
  crackStage: -1 | 0 | 1 | 2 | 3;
  fadeRate: number;
}

export interface CompanionEntity {
  state: CompanionState;
  stateTime: number;
  animTime: number;
  nextDecision: number;
  x: number;
  y: number;
  vx: number;
  vy: number;
  facing: 1 | -1;
  surface: CompanionSurfaceKind;
  anchorEl: AnchorHandle | null;
  climbDir: 1 | -1;
  climbWallX: number;
  wantClimbEdge: "left" | "right" | null;
  transFromX: number;
  transFromY: number;
  transToX: number;
  transToY: number;
  transDuration: number;
  transArc: number;
  transNextState: CompanionState;
  transNextAnchor: AnchorHandle | null;
  transNextSurface: CompanionSurfaceKind;
  transNextFacing: 1 | -1;
  dragStartX: number;
  dragStartY: number;
  pointerX: number;
  pointerY: number;
  hoverX: number;
  hoverY: number;
  springX: number;
  springY: number;
  springVx: number;
  springVy: number;
  resistTime: number;
  resistTension: number;
  dragVx: number;
  dragVy: number;
  lastMotion: string;
  recentBehaviors: BehaviorId[];
  checkedSidebarEdge: boolean;
  lastMantleEl: AnchorHandle | null;
  grabHand: "left" | "right";
  grabSwingAngle: number;
  grabSwingVel: number;
  anchorTrackedEl: AnchorHandle | null;
  anchorLastTop: number | null;
  anchorScrollable: boolean;
  scrollMoveAccum: number;
  ignoreLandingEl: AnchorHandle | null;
  mineTarget: "grass" | "badge";
  mineTargetX: number;
  mineTargetY: number;
  transitionFromPose: CompanionPose | null;
  transitionElapsed: number;
  transitionDuration: number;
  transitionInitialized: boolean;
  transitionOffsets: CompanionPose | null;
  transitionVels: CompanionPose | null;
  transitionStageMode: "none" | "prone_to_sit" | "sit_to_prone";
  transitionPostureShift: boolean;
  exitingProp: ExitingPropState | null;
  pose: CompanionPose;
  poseVel: CompanionPose;
}

export interface TetherRenderState {
  visible: boolean;
  x1: number;
  y1: number;
  x2: number;
  y2: number;
  color: string;
  opacity: number;
}

const HIDDEN_TETHER: TetherRenderState = {
  visible: false,
  x1: 0,
  y1: 0,
  x2: 0,
  y2: 0,
  color: "#10b981",
  opacity: 0,
};

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function createZeroPose(): CompanionPose {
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

export function resetPoseTransition(pet: CompanionEntity, pose: CompanionPose): void {
  pet.transitionFromPose = null;
  pet.transitionElapsed = 0;
  pet.transitionInitialized = false;
  pet.transitionOffsets = null;
  pet.transitionVels = null;
  pet.transitionStageMode = "none";
  pet.transitionPostureShift = false;
  pet.exitingProp = null;
  pet.pose = { ...pose };
  pet.poseVel = createZeroPose();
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
    transFromX: 0,
    transFromY: 0,
    transToX: 0,
    transToY: 0,
    transDuration: 0.36,
    transArc: 0,
    transNextState: "idle",
    transNextAnchor: null,
    transNextSurface: "ledge",
    transNextFacing: 1,
    dragStartX: 0,
    dragStartY: 0,
    pointerX: 0,
    pointerY: 0,
    hoverX: -999,
    hoverY: -999,
    springX: 0,
    springY: 0,
    springVx: 0,
    springVy: 0,
    resistTime: 0,
    resistTension: 0,
    dragVx: 0,
    dragVy: 0,
    lastMotion: "idle",
    recentBehaviors: [],
    checkedSidebarEdge: false,
    lastMantleEl: null,
    grabHand: "right",
    grabSwingAngle: 0,
    grabSwingVel: 0,
    anchorTrackedEl: null,
    anchorLastTop: null,
    anchorScrollable: false,
    scrollMoveAccum: 0,
    ignoreLandingEl: null,
    mineTarget: "grass",
    mineTargetX: 0,
    mineTargetY: 0,
    transitionFromPose: null,
    transitionElapsed: 0,
    transitionDuration: 0.36,
    transitionInitialized: false,
    transitionOffsets: null,
    transitionVels: null,
    transitionStageMode: "none",
    transitionPostureShift: false,
    exitingProp: null,
    pose: {
      ...createZeroPose(),
      bodyRy: 24,
      scaleY: 1,
    },
    poseVel: createZeroPose(),
  };
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

function getHorizontalBounds(
  pet: CompanionEntity,
  sRect: RectLike,
  actorW: number,
  pad: number,
): { minX: number; maxX: number; narrow: boolean } {
  let minX = pad;
  let maxX = sRect.width - actorW - pad;
  if (pet.anchorEl) {
    const r = pet.anchorEl.getBoundingClientRect();
    minX = r.left - sRect.left + pad;
    maxX = r.right - sRect.left - actorW - pad;
  }
  if (minX >= maxX) {
    const center = (minX + maxX) / 2;
    return { minX: center, maxX: center, narrow: true };
  }
  return { minX, maxX, narrow: false };
}

function computeAdaptiveTransitionDuration(
  from: CompanionPose,
  target: CompanionPose,
  next: CompanionState,
): number {
  const bodyPitchDelta = Math.abs(target.bodyRx - from.bodyRx);
  const bodyYawDelta = Math.abs(target.bodyRy - from.bodyRy);
  const bodyRollDelta = Math.abs(target.bodyRz - from.bodyRz);
  const rootShift = Math.hypot(
    target.bodyX - from.bodyX,
    (target.bobY - from.bobY) * 1.3,
    target.bodyZ - from.bodyZ,
  );
  const limbDelta = Math.max(
    Math.abs(target.lArmRx - from.lArmRx),
    Math.abs(target.rArmRx - from.rArmRx),
    Math.abs(target.lLegRx - from.lLegRx),
    Math.abs(target.rLegRx - from.rLegRx),
    Math.abs(target.lShinRx - from.lShinRx),
    Math.abs(target.rShinRx - from.rShinRx),
    Math.abs(target.torsoRx - from.torsoRx) * 1.4,
    Math.abs(target.headRx - from.headRx) * 0.8,
    Math.abs(target.headRy - from.headRy) * 0.8,
  );
  const intensity = clamp(
    Math.max(
      bodyPitchDelta / 90,
      bodyYawDelta / 120,
      bodyRollDelta / 45,
      rootShift / 22,
      limbDelta / 135,
    ),
    0,
    1.5,
  );

  if (next === "land") return clamp(0.08 + intensity * 0.06, 0.08, 0.14);
  if (next === "mount_wall") return clamp(0.14 + intensity * 0.1, 0.14, 0.24);
  if (next === "mantle" || next === "edge_grab" || next === "climb_down") {
    return clamp(0.16 + intensity * 0.1, 0.16, 0.26);
  }
  if (REACTIVE_STATES.has(next)) return clamp(0.11 + intensity * 0.14, 0.11, 0.28);
  if (next === "t_bag") return clamp(0.16 + intensity * 0.24, 0.16, 0.44);
  return clamp(0.28 + intensity * 0.3, 0.28, 0.72);
}

function evalInertialOffset(x0: number, v0: number, duration: number, u: number): number {
  const s = 1 - u;
  const s3 = s * s * s;
  const u2 = u * u;
  return s3 * (x0 * (1 + 3 * u + 6 * u2) + v0 * duration * (u + 3 * u2));
}

export function setState(
  pet: CompanionEntity,
  next: CompanionState,
  extra?: Partial<CompanionEntity>,
): void {
  if (next !== pet.state) {
    const currentProp = computeActivePropRenderState(pet);
    if (
      (currentProp.kind !== "none" || currentProp.handheld !== "none") &&
      currentProp.appear > 0.02
    ) {
      pet.exitingProp = {
        kind: currentProp.kind,
        handheld: currentProp.handheld,
        appear: currentProp.appear,
        side: currentProp.side,
        chestLidDeg: currentProp.chestLidDeg,
        crackStage: currentProp.crackStage,
        fadeRate: currentProp.kind === "bed" ? 2.4 : 3.2,
      };
    }
    pet.transitionFromPose = { ...pet.pose };
    pet.transitionElapsed = 0;
    pet.transitionInitialized = false;
    pet.transitionOffsets = null;
    pet.transitionVels = null;
    pet.transitionStageMode = "none";
    pet.transitionPostureShift = false;
    pet.transitionDuration = REACTIVE_STATES.has(next) ? 0.14 : next === "land" ? 0.1 : 0.36;
  }
  pet.state = next;
  pet.stateTime = 0;
  pet.animTime = 0;
  if (next === "walk") {
    pet.checkedSidebarEdge = false;
  } else if (next === "climb" || next === "mount_wall" || next === "fall") {
    pet.lastMantleEl = null;
  }
  if (
    next === "land" ||
    next === "climb" ||
    next === "mount_wall" ||
    next === "mantle" ||
    next === "edge_grab" ||
    next === "climb_down"
  ) {
    pet.ignoreLandingEl = null;
  }
  if (extra) {
    Object.assign(pet, extra);
  }
  if (next === "jump") {
    pet.anchorEl = null;
    pet.wantClimbEdge = null;
    pet.surface = "air";
    pet.vx = extra?.vx ?? pet.facing * 50;
    pet.vy = extra?.vy ?? -275;
    pet.nextDecision = 0.8;
  } else if (next === "mount_wall" || next === "mantle") {
    pet.nextDecision = pet.transDuration;
  } else {
    const duration = rollStateDuration(next, extra?.nextDecision);
    if (duration !== null) {
      pet.nextDecision = duration;
    }
  }
}

export type BehaviorId =
  | "idle"
  | "walk"
  | "climb_route"
  | "mid_climb"
  | "jump"
  | "stand"
  | "sit_1"
  | "sit_2"
  | "nod"
  | "crouch"
  | "greet"
  | "doze"
  | "sneak"
  | "t_bag"
  | "shush"
  | "snooze_1"
  | "snooze_2"
  | "sleep"
  | "crawl"
  | "mine"
  | "craft"
  | "chest";

export interface BehaviorCandidate {
  id: BehaviorId;
  weight: number;
}

const MAX_RECENT_BEHAVIORS = 5;

type BehaviorCategory = "rest" | "social" | "move" | "stealth" | "play" | "sit" | "sleep" | "work";

type TransitionSourceId = BehaviorId | "mantle" | "land";

const BEHAVIOR_CATEGORY: Record<BehaviorId, BehaviorCategory> = {
  idle: "rest",
  stand: "rest",
  nod: "social",
  greet: "social",
  walk: "move",
  climb_route: "move",
  mid_climb: "move",
  jump: "move",
  crouch: "stealth",
  sneak: "stealth",
  shush: "stealth",
  crawl: "stealth",
  t_bag: "play",
  sit_1: "sit",
  sit_2: "sit",
  doze: "sleep",
  snooze_1: "sleep",
  snooze_2: "sleep",
  sleep: "sleep",
  mine: "work",
  craft: "work",
  chest: "work",
};

const LOCOMOTION_BEHAVIORS: ReadonlySet<TransitionSourceId> = new Set([
  "walk",
  "climb_route",
  "mid_climb",
  "jump",
  "sneak",
  "crawl",
  "mantle",
  "land",
]);

const BASE_BEHAVIOR_POOL: ReadonlyArray<{ id: BehaviorId; w: number }> = [
  { id: "idle", w: 6 },
  { id: "walk", w: 22 },
  { id: "climb_route", w: 14 },
  { id: "mid_climb", w: 11 },
  { id: "jump", w: 8 },
  { id: "stand", w: 6 },
  { id: "sit_1", w: 7 },
  { id: "sit_2", w: 7 },
  { id: "nod", w: 6 },
  { id: "crouch", w: 6 },
  { id: "greet", w: 7 },
  { id: "doze", w: 5 },
  { id: "sneak", w: 7 },
  { id: "t_bag", w: 5 },
  { id: "shush", w: 5 },
  { id: "snooze_1", w: 5 },
  { id: "snooze_2", w: 5 },
  { id: "sleep", w: 6 },
  { id: "crawl", w: 6 },
  { id: "mine", w: 7 },
  { id: "craft", w: 6 },
  { id: "chest", w: 6 },
];

interface TransitionRule {
  avoid?: readonly BehaviorId[];
  preferred?: Partial<Record<BehaviorId, number>>;
}

const MANTLE_RULE: TransitionRule = {
  avoid: ["sleep", "doze", "snooze_1", "snooze_2", "crawl"],
  preferred: {
    walk: 1.15,
    sit_2: 2.0,
    sit_1: 1.5,
    stand: 1.6,
    idle: 1.2,
    greet: 1.5,
    nod: 1.4,
    crouch: 1.3,
    mine: 1.4,
    craft: 1.2,
    chest: 1.2,
    t_bag: 0.4,
    shush: 0.5,
    jump: 0.5,
  },
};

const LAND_RULE: TransitionRule = {
  avoid: ["sleep", "doze", "snooze_1", "snooze_2", "crawl", "shush"],
  preferred: {
    walk: 1.15,
    stand: 1.7,
    idle: 1.3,
    crouch: 1.6,
    nod: 1.4,
    greet: 1.4,
    t_bag: 1.3,
    sit_1: 1.2,
    sit_2: 1.2,
    climb_route: 0.9,
    mid_climb: 0.95,
    jump: 0.35,
    sneak: 0.6,
  },
};

const TRANSITION_RULES: Record<TransitionSourceId, TransitionRule> = {
  idle: {
    preferred: {
      walk: 1.0,
      climb_route: 1.0,
      mid_climb: 1.0,
      sit_1: 1.3,
      sit_2: 1.3,
      greet: 1.3,
      nod: 1.3,
      mine: 1.2,
      craft: 1.2,
      chest: 1.2,
      crouch: 1.1,
      doze: 1.3,
      snooze_1: 0.3,
      snooze_2: 0.3,
      crawl: 0.5,
    },
  },
  stand: {
    preferred: {
      walk: 1.1,
      climb_route: 1.1,
      mid_climb: 1.1,
      greet: 1.5,
      nod: 1.5,
      crouch: 1.3,
      mine: 1.3,
      craft: 1.2,
      chest: 1.2,
      sit_1: 1.2,
      sit_2: 1.2,
      jump: 1.2,
      t_bag: 1.1,
      idle: 0.5,
      snooze_1: 0.25,
      snooze_2: 0.25,
      sleep: 0.4,
      crawl: 0.5,
    },
  },
  walk: {
    avoid: ["snooze_1", "snooze_2", "sleep", "doze"],
    preferred: {
      mine: 1.9,
      craft: 1.7,
      chest: 1.7,
      sit_1: 1.7,
      sit_2: 1.8,
      climb_route: 1.1,
      mid_climb: 1.2,
      jump: 1.3,
      greet: 1.5,
      nod: 1.3,
      crouch: 1.5,
      sneak: 1.5,
      stand: 1.2,
      idle: 1.0,
      crawl: 0.45,
      shush: 0.5,
    },
  },
  climb_route: MANTLE_RULE,
  mid_climb: MANTLE_RULE,
  jump: LAND_RULE,
  mantle: MANTLE_RULE,
  land: LAND_RULE,
  greet: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl"],
    preferred: {
      nod: 2.0,
      t_bag: 1.8,
      walk: 0.9,
      stand: 1.5,
      idle: 1.2,
      sit_1: 1.3,
      sit_2: 1.3,
      jump: 1.3,
      mine: 1.2,
      craft: 1.2,
      chest: 1.2,
      shush: 0.4,
    },
  },
  nod: {
    avoid: ["crawl", "snooze_1", "snooze_2", "sleep"],
    preferred: {
      walk: 1.0,
      mine: 1.6,
      craft: 1.5,
      chest: 1.4,
      greet: 1.7,
      sit_1: 1.4,
      sit_2: 1.4,
      crouch: 1.3,
      stand: 1.2,
      idle: 1.1,
      climb_route: 0.9,
      mid_climb: 0.9,
      doze: 0.5,
    },
  },
  crouch: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "sit_2"],
    preferred: {
      sneak: 3.0,
      shush: 3.2,
      crawl: 2.4,
      t_bag: 2.4,
      jump: 1.5,
      sit_1: 1.4,
      stand: 1.1,
      idle: 0.9,
      walk: 0.55,
      climb_route: 0.6,
      mid_climb: 0.6,
      mine: 0.6,
      craft: 0.6,
      chest: 0.7,
      greet: 0.6,
    },
  },
  sneak: {
    avoid: ["sleep", "doze", "snooze_1", "snooze_2", "sit_2"],
    preferred: {
      crouch: 2.8,
      shush: 2.8,
      crawl: 2.3,
      chest: 1.8,
      t_bag: 1.6,
      stand: 1.1,
      idle: 0.9,
      walk: 0.65,
      greet: 0.4,
      sit_1: 0.6,
      mine: 0.6,
      craft: 0.6,
      climb_route: 0.5,
      mid_climb: 0.5,
    },
  },
  shush: {
    avoid: ["sleep", "doze", "snooze_1", "snooze_2", "sit_2", "jump", "mine"],
    preferred: {
      sneak: 3.0,
      crouch: 2.6,
      crawl: 2.0,
      nod: 1.7,
      stand: 1.2,
      idle: 1.1,
      chest: 1.3,
      t_bag: 1.3,
      walk: 0.65,
      greet: 0.4,
      climb_route: 0.4,
      mid_climb: 0.4,
      craft: 0.6,
    },
  },
  t_bag: {
    avoid: ["sleep", "doze", "snooze_1", "snooze_2", "crawl"],
    preferred: {
      greet: 2.5,
      jump: 2.3,
      crouch: 2.1,
      nod: 1.6,
      sneak: 1.5,
      shush: 1.4,
      stand: 1.2,
      idle: 1.0,
      walk: 0.85,
      climb_route: 0.9,
      mid_climb: 0.9,
      sit_1: 0.5,
      sit_2: 0.4,
      mine: 0.7,
      craft: 0.6,
      chest: 0.6,
    },
  },
  crawl: {
    avoid: [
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
      "mid_climb",
      "greet",
      "t_bag",
    ],
    preferred: {
      crouch: 3.4,
      sneak: 3.0,
      shush: 2.2,
      sit_1: 1.7,
      stand: 1.4,
      idle: 1.2,
      walk: 0.45,
      nod: 0.6,
    },
  },
  sit_1: {
    avoid: ["sit_2", "snooze_2", "crawl", "jump", "t_bag", "climb_route", "mid_climb", "sneak"],
    preferred: {
      snooze_1: 3.6,
      stand: 1.9,
      idle: 1.6,
      sleep: 1.5,
      doze: 1.4,
      greet: 1.4,
      nod: 1.4,
      crouch: 1.2,
      walk: 0.8,
      shush: 0.5,
      mine: 0.7,
      craft: 0.8,
      chest: 0.8,
    },
  },
  sit_2: {
    avoid: [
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
      "mid_climb",
    ],
    preferred: {
      snooze_2: 3.6,
      stand: 2.0,
      idle: 1.7,
      greet: 1.5,
      nod: 1.5,
      doze: 1.1,
      walk: 0.8,
      crouch: 0.5,
      climb_route: 0.45,
    },
  },
  doze: {
    avoid: ["jump", "t_bag", "climb_route", "mid_climb", "mine", "crawl", "sneak", "shush"],
    preferred: {
      sleep: 3.5,
      sit_1: 2.4,
      sit_2: 2.4,
      snooze_1: 2.6,
      snooze_2: 2.6,
      idle: 1.8,
      stand: 1.6,
      nod: 1.1,
      walk: 0.4,
      greet: 0.6,
      craft: 0.5,
      chest: 0.5,
      crouch: 0.5,
    },
  },
  snooze_1: {
    avoid: [
      "sit_2",
      "snooze_2",
      "doze",
      "jump",
      "t_bag",
      "crawl",
      "climb_route",
      "mid_climb",
      "mine",
      "craft",
      "chest",
      "sneak",
      "shush",
    ],
    preferred: {
      sit_1: 3.5,
      stand: 2.4,
      idle: 2.0,
      sleep: 2.2,
      nod: 1.2,
      greet: 1.1,
      walk: 0.5,
      crouch: 0.5,
    },
  },
  snooze_2: {
    avoid: [
      "sit_1",
      "snooze_1",
      "doze",
      "sleep",
      "jump",
      "t_bag",
      "crawl",
      "climb_route",
      "mid_climb",
      "mine",
      "craft",
      "chest",
      "sneak",
      "shush",
      "crouch",
    ],
    preferred: {
      sit_2: 3.6,
      stand: 2.4,
      idle: 2.0,
      nod: 1.3,
      greet: 1.2,
      walk: 0.55,
    },
  },
  sleep: {
    avoid: [
      "doze",
      "snooze_1",
      "snooze_2",
      "t_bag",
      "jump",
      "crawl",
      "climb_route",
      "mid_climb",
      "sneak",
      "shush",
    ],
    preferred: {
      stand: 2.6,
      idle: 2.2,
      greet: 2.0,
      nod: 1.6,
      walk: 1.0,
      sit_1: 1.1,
      sit_2: 1.0,
      chest: 1.1,
      craft: 1.0,
      mine: 0.7,
      crouch: 0.5,
    },
  },
  mine: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl", "shush"],
    preferred: {
      craft: 3.0,
      chest: 2.6,
      nod: 1.5,
      stand: 1.3,
      idle: 1.2,
      sit_1: 1.2,
      sit_2: 1.2,
      greet: 1.1,
      walk: 0.8,
      climb_route: 0.85,
      mid_climb: 0.9,
      t_bag: 0.7,
      sneak: 0.6,
      crouch: 0.7,
      jump: 0.7,
    },
  },
  craft: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl", "shush"],
    preferred: {
      chest: 3.0,
      mine: 2.6,
      nod: 1.6,
      stand: 1.3,
      idle: 1.2,
      greet: 1.2,
      sit_1: 1.2,
      sit_2: 1.2,
      walk: 0.8,
      climb_route: 0.8,
      mid_climb: 0.85,
      t_bag: 0.6,
      sneak: 0.6,
      crouch: 0.7,
      jump: 0.65,
    },
  },
  chest: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl"],
    preferred: {
      craft: 2.8,
      mine: 2.5,
      nod: 1.4,
      stand: 1.3,
      idle: 1.2,
      sneak: 1.3,
      sit_1: 1.1,
      sit_2: 1.1,
      greet: 1.1,
      walk: 0.85,
      climb_route: 0.85,
      mid_climb: 0.9,
      t_bag: 0.7,
      shush: 0.7,
      jump: 0.75,
    },
  },
};

function isBehaviorId(id: string): id is BehaviorId {
  return id in BEHAVIOR_CATEGORY;
}

function resolveTransitionSourceId(pet: CompanionEntity): TransitionSourceId {
  if (pet.state === "wave") return "greet";
  if (pet.state === "sit") return "sit_2";
  if (pet.state === "mantle") return "mantle";
  if (pet.state === "land") return "land";
  if (isBehaviorId(pet.state)) return pet.state;
  return "idle";
}

function resolveCompletedBehaviorId(pet: CompanionEntity): BehaviorId | null {
  if (pet.state === "mantle") return "climb_route";
  if (pet.state === "climb_down") return "mid_climb";
  if (pet.state === "land") return pet.lastMotion === "jump" ? "jump" : null;
  if (pet.state === "wave") return "greet";
  if (pet.state === "sit") return "sit_2";
  if (isBehaviorId(pet.state)) return pet.state;
  return null;
}

function pushRecentBehavior(pet: CompanionEntity, id: BehaviorId | null): void {
  if (!id) return;
  pet.recentBehaviors.push(id);
  while (pet.recentBehaviors.length > MAX_RECENT_BEHAVIORS) {
    pet.recentBehaviors.shift();
  }
}

function findNearestBadgeTarget(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): BadgeTarget | null {
  const badges = surfaces.badges;
  if (!badges?.length) return null;
  const petCenterX = pet.x + actorW / 2;
  const petMidY = pet.y + actorH * 0.55;
  const maxReachX = 72 * (actorW / ACTOR_W);
  const maxReachY = 56 * (actorH / ACTOR_H);
  let best: BadgeTarget | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const b of badges) {
    const dx = b.centerX - petCenterX;
    const dy = b.centerY - petMidY;
    if (Math.abs(dx) > maxReachX || Math.abs(dy) > maxReachY) continue;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      best = b;
    }
  }
  return best;
}

export function pickMineTarget(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): "grass" | "badge" {
  const best = findNearestBadgeTarget(pet, surfaces, actorW, actorH);
  if (best) {
    const petCenterX = pet.x + actorW / 2;
    pet.facing = best.centerX >= petCenterX ? 1 : -1;
    pet.mineTarget = "badge";
    pet.mineTargetX = best.centerX;
    pet.mineTargetY = best.centerY;
    return "badge";
  }
  pet.mineTarget = "grass";
  pet.mineTargetX = 0;
  pet.mineTargetY = 0;
  return "grass";
}

export function detachToFall(pet: CompanionEntity, vx = 0, vy = -25): void {
  pet.anchorEl = null;
  pet.anchorTrackedEl = null;
  pet.anchorLastTop = null;
  pet.anchorScrollable = false;
  pet.scrollMoveAccum = 0;
  pet.ignoreLandingEl = null;
  pet.wantClimbEdge = null;
  pet.surface = "air";
  pet.vx = vx;
  pet.vy = vy;
  setState(pet, "fall");
}

interface VerticalClimbTarget {
  el: AnchorHandle | null;
  kind: "ledge" | "row" | "floor";
  left: number;
  right: number;
  top: number;
}

export function findMidClimbUpTarget(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): LedgeSurface | null {
  const scale = actorH / ACTOR_H;
  const currBottom = pet.y + actorH;
  const petCenterX = pet.x + actorW / 2;
  const minDh = 28 * scale;
  const maxDh = 125 * scale;
  let best: LedgeSurface | null = null;
  let bestDh = Number.POSITIVE_INFINITY;
  for (const l of surfaces.ledges) {
    if (l.el === pet.anchorEl) continue;
    if (petCenterX < l.left + 12 || petCenterX > l.right - 12) continue;
    if (l.top < actorH + 6) continue;
    const dh = currBottom - l.top;
    if (dh < minDh || dh > maxDh) continue;
    if (dh < bestDh) {
      bestDh = dh;
      best = l;
    }
  }
  return best;
}

export function findMidClimbDownTarget(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): VerticalClimbTarget | null {
  if (pet.surface === "floor") return null;
  const scale = actorH / ACTOR_H;
  const currBottom = pet.y + actorH;
  const petCenterX = pet.x + actorW / 2;
  const minDh = 28 * scale;
  const maxDh = 160 * scale;
  let best: VerticalClimbTarget | null = null;
  let bestDh = Number.POSITIVE_INFINITY;
  for (const l of surfaces.ledges) {
    if (l.el === pet.anchorEl) continue;
    if (petCenterX < l.left + 12 || petCenterX > l.right - 12) continue;
    const dh = l.top - currBottom;
    if (dh < minDh || dh > maxDh) continue;
    if (dh < bestDh) {
      bestDh = dh;
      best = { el: l.el, kind: l.kind, left: l.left, right: l.right, top: l.top };
    }
  }
  if (!best) {
    const floorTop = surfaces.sRect.height;
    const dh = floorTop - currBottom;
    if (dh >= minDh && dh <= maxDh) {
      best = {
        el: null,
        kind: "floor",
        left: 0,
        right: surfaces.sRect.width,
        top: floorTop,
      };
    }
  }
  return best;
}

export function startMidClimbUp(
  pet: CompanionEntity,
  target: LedgeSurface,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): void {
  const grabHandY = getGrabHandOffsetY(actorH);
  const floorY = Math.max(0, surfaces.sRect.height - actorH);
  pet.anchorEl = target.el;
  pet.anchorTrackedEl = target.el;
  pet.anchorLastTop = target.el.isConnected ? target.el.getBoundingClientRect().top : null;
  pet.anchorScrollable =
    surfaces.getScrollClipForElement(target.el) !== null || target.kind === "row";
  pet.surface = target.kind;
  pet.wantClimbEdge = null;
  pet.scrollMoveAccum = 0;
  pet.grabHand = pet.facing === 1 ? "right" : "left";
  pet.transFromX = pet.x;
  pet.transFromY = pet.y;
  pet.transToX = clamp(
    pet.x,
    target.left + 8,
    Math.max(target.left + 8, target.right - actorW - 8),
  );
  pet.transToY = clamp(target.top - grabHandY, 0, floorY);
  pet.transDuration = clamp(0.18 + Math.abs(pet.transToY - pet.transFromY) / 260, 0.2, 0.36);
  pet.grabSwingAngle = 0;
  pet.grabSwingVel = (pet.grabHand === "right" ? 1 : -1) * 95;
  setState(pet, "edge_grab", { nextDecision: pet.transDuration + 0.26 });
}

export function startMidClimbDown(
  pet: CompanionEntity,
  target: VerticalClimbTarget,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): void {
  if (!pet.anchorEl?.isConnected) return;
  const grabHandY = getGrabHandOffsetY(actorH);
  const floorY = Math.max(0, surfaces.sRect.height - actorH);
  const upperTop = pet.anchorEl.getBoundingClientRect().top - surfaces.sRect.top;
  pet.wantClimbEdge = null;
  pet.scrollMoveAccum = 0;
  pet.grabHand = pet.facing === 1 ? "right" : "left";
  pet.transFromX = pet.x;
  pet.transFromY = pet.y;
  pet.transToX = clamp(
    pet.x,
    target.left + 8,
    Math.max(target.left + 8, target.right - actorW - 8),
  );
  const maxBraceY = upperTop - grabHandY;
  const targetStandY = target.top - actorH;
  pet.transToY = clamp(Math.min(targetStandY, maxBraceY), 0, floorY);
  pet.transDuration = clamp(0.38 + Math.abs(pet.transToY - pet.transFromY) / 220, 0.42, 0.62);
  pet.transNextAnchor = target.el;
  pet.transNextSurface = target.kind;
  pet.transNextFacing = pet.grabHand === "right" ? 1 : -1;
  setState(pet, "climb_down");
}

export function startDirectionalJump(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  direction: "up" | "down" | "auto" = "auto",
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): void {
  const scale = actorH / ACTOR_H;
  const currBottom = pet.y + actorH;
  const petCenterX = pet.x + actorW / 2;
  const minUpDh = 28 * scale;
  const maxUpDh = 135 * scale;
  const maxApex = Math.max(24, pet.y - 4);

  let upTarget: LedgeSurface | null = null;
  let bestUpDh = Number.POSITIVE_INFINITY;
  for (const l of surfaces.ledges) {
    if (l.el === pet.anchorEl) continue;
    if (petCenterX < l.left + 12 || petCenterX > l.right - 12) continue;
    if (l.top < actorH + 6) continue;
    const dh = currBottom - l.top;
    if (dh < minUpDh || dh > maxUpDh) continue;
    if (dh + 16 * scale > maxApex) continue;
    if (dh < bestUpDh) {
      bestUpDh = dh;
      upTarget = l;
    }
  }

  let downTarget: VerticalClimbTarget | null = null;
  if (pet.surface !== "floor") {
    const minDownTop = currBottom + 28 * scale;
    let bestDownTop = Number.POSITIVE_INFINITY;
    for (const l of surfaces.ledges) {
      if (l.el === pet.anchorEl) continue;
      if (petCenterX < l.left + 12 || petCenterX > l.right - 12) continue;
      if (l.top < minDownTop) continue;
      if (l.top < bestDownTop) {
        bestDownTop = l.top;
        downTarget = { el: l.el, kind: l.kind, left: l.left, right: l.right, top: l.top };
      }
    }
    if (!downTarget && surfaces.sRect.height >= minDownTop) {
      downTarget = {
        el: null,
        kind: "floor",
        left: 0,
        right: surfaces.sRect.width,
        top: surfaces.sRect.height,
      };
    }
  }

  let mode: "up" | "down" | "hop" = "hop";
  if (direction === "up" && upTarget) {
    mode = "up";
  } else if (direction === "down" && downTarget) {
    mode = "down";
  } else if (direction === "auto") {
    if (Math.random() >= 0.2) {
      if (upTarget && downTarget) {
        mode = Math.random() < 0.5 ? "up" : "down";
      } else if (upTarget) {
        mode = "up";
      } else if (downTarget) {
        mode = "down";
      }
    }
  }

  if (mode === "up" && upTarget) {
    const dh = currBottom - upTarget.top;
    const apex = dh + 18 * scale;
    const vy = clamp(-Math.sqrt(2 * GRAVITY * apex), -520, -275);
    const flightTime = (2 * Math.abs(vy)) / GRAVITY;
    const minLandX = upTarget.left + 12;
    const maxLandX = Math.max(minLandX, upTarget.right - actorW - 12);
    const targetLandX = clamp(pet.x + pet.facing * 24, minLandX, maxLandX);
    const vx = clamp((targetLandX - pet.x) / Math.max(0.25, flightTime * 0.72), -110, 110);
    if (Math.abs(vx) > 2) pet.facing = vx >= 0 ? 1 : -1;
    setState(pet, "jump", { vx, vy, ignoreLandingEl: null });
    return;
  }

  if (mode === "down" && downTarget) {
    const prevAnchor = pet.anchorEl;
    if (pet.x < 48) pet.facing = 1;
    else if (pet.x > surfaces.sRect.width - actorW - 48) pet.facing = -1;
    setState(pet, "jump", { vx: pet.facing * 45, vy: -175, ignoreLandingEl: prevAnchor });
    return;
  }

  if (pet.x < 48) pet.facing = 1;
  else if (pet.x > surfaces.sRect.width - actorW - 48) pet.facing = -1;
  setState(pet, "jump", { vx: pet.facing * 50, vy: -275, ignoreLandingEl: null });
}

export function startClimbFromCurrentEdge(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  edgeSide: "left" | "right",
  preferDir: 1 | -1 | null = null,
  explicitBorderX: number | null = null,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): void {
  const { sRect } = surfaces;
  const floorY = Math.max(0, sRect.height - actorH);
  const sourceAnchor = pet.anchorEl;
  const sourceSurface = pet.surface;
  const anchorRect = sourceAnchor?.isConnected ? sourceAnchor.getBoundingClientRect() : null;

  let borderX = explicitBorderX;
  if (borderX === null) {
    if (anchorRect) {
      borderX = edgeSide === "left" ? anchorRect.left - sRect.left : anchorRect.right - sRect.left;
    } else {
      borderX = edgeSide === "left" ? pet.x : pet.x + actorW;
    }
  }

  const hasWallAbove =
    sourceSurface !== "ledge" ||
    borderX <= 20 ||
    borderX >= sRect.width - 20 ||
    (surfaces.sidebarEdgeX !== null && Math.abs(borderX - surfaces.sidebarEdgeX) <= 20) ||
    (anchorRect !== null &&
      surfaces.ledges.some(
        (l) =>
          l.el !== sourceAnchor &&
          l.top < anchorRect.top - sRect.top - 10 &&
          Math.abs((edgeSide === "left" ? l.left : l.right) - borderX) <= 20,
      ));

  const canGoUp = hasWallAbove && pet.y > MIN_CLIMB_Y + 30;
  const canGoDown = pet.y < floorY - 30;
  let dir: 1 | -1;
  if (preferDir !== null) {
    dir = preferDir;
  } else if (canGoUp && canGoDown) {
    dir = Math.random() < 0.52 ? -1 : 1;
  } else {
    dir = canGoUp ? -1 : 1;
  }

  const handReach = Math.round(8 * (actorW / ACTOR_W));
  pet.climbWallX =
    edgeSide === "left"
      ? Math.max(0, borderX - actorW / 2 + handReach)
      : Math.min(sRect.width - actorW, borderX - actorW / 2 - handReach);
  pet.climbDir = dir;
  pet.surface = edgeSide === "left" ? "wall-left" : "wall-right";
  pet.anchorEl = null;
  pet.anchorTrackedEl = null;
  pet.anchorLastTop = null;
  pet.anchorScrollable = false;
  pet.scrollMoveAccum = 0;
  pet.wantClimbEdge = null;
  pet.transFromX = pet.x;
  pet.transFromY = pet.y;
  pet.transToX = pet.climbWallX;
  const descendingOffLedge = sourceSurface === "ledge" && anchorRect !== null && dir === 1;
  pet.transToY = descendingOffLedge
    ? Math.min(floorY, Math.max(pet.y, anchorRect.top - sRect.top - Math.round(actorH * 0.24)))
    : pet.y;
  pet.transDuration = descendingOffLedge ? 0.42 : 0.34;
  pet.transArc = descendingOffLedge ? 6 : 0;
  pet.transNextState = "climb";
  setState(pet, "mount_wall", {
    lastMantleEl: sourceSurface === "ledge" ? sourceAnchor : null,
  });
}

export function walkToEdgeAndClimb(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
): void {
  if (pet.state === "climb") {
    pet.climbDir = pet.climbDir === 1 ? -1 : 1;
    pet.stateTime = 0;
    return;
  }
  if (pet.state === "fall" || pet.state === "dragged") return;

  const { sRect } = surfaces;
  let minX = 4;
  let maxX = sRect.width - actorW - 4;
  if (pet.anchorEl) {
    const r = pet.anchorEl.getBoundingClientRect();
    minX = r.left - sRect.left + 4;
    maxX = r.right - sRect.left - actorW - 4;
  }
  const distLeft = Math.abs(pet.x - minX);
  const distRight = Math.abs(maxX - pet.x);
  const goLeft = distLeft < distRight;
  pet.facing = goLeft ? -1 : 1;
  pet.wantClimbEdge = goLeft ? "left" : "right";
  setState(pet, "walk");
}

export function getNextBehaviorCandidates(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
  excludeIds?: readonly string[],
): BehaviorCandidate[] {
  const sourceId = resolveTransitionSourceId(pet);
  const rule = TRANSITION_RULES[sourceId];
  const bounds = getHorizontalBounds(pet, surfaces.sRect, actorW, 16);
  const hasNearbyBadge = findNearestBadgeTarget(pet, surfaces, actorW, actorH) !== null;

  const physicallyValid = BASE_BEHAVIOR_POOL.filter((item) => {
    if (item.id === sourceId) return false;
    if (excludeIds?.includes(item.id)) return false;
    if (
      behavior === "calm" &&
      (item.id === "climb_route" || item.id === "mid_climb" || item.id === "jump")
    ) {
      return false;
    }
    if (
      item.id === "mid_climb" &&
      findMidClimbUpTarget(pet, surfaces, actorW, actorH) === null &&
      findMidClimbDownTarget(pet, surfaces, actorW, actorH) === null
    ) {
      return false;
    }
    // Prevent dangling-leg sits from clipping into the viewport floor.
    if (pet.surface === "floor" && (item.id === "sit_2" || item.id === "snooze_2")) return false;
    if (bounds.narrow && (item.id === "sneak" || item.id === "crawl")) return false;
    return true;
  });

  const compatible = physicallyValid.filter((item) => !rule.avoid?.includes(item.id));
  const pool = compatible.length > 0 ? compatible : physicallyValid;
  if (pool.length === 0) {
    return [{ id: "idle", weight: 1 }];
  }

  const recent = pet.recentBehaviors;
  const recentHasFullSleep = recent.slice(-3).includes("sleep");
  const recentHasSleepy = recent.slice(-2).some((id) => BEHAVIOR_CATEGORY[id] === "sleep");

  let workStreak = 0;
  if (isBehaviorId(sourceId) && BEHAVIOR_CATEGORY[sourceId] === "work") {
    workStreak = 1;
    for (let i = recent.length - 1; i >= 0; i--) {
      if (BEHAVIOR_CATEGORY[recent[i]] === "work") workStreak++;
      else break;
    }
  }

  let stationaryStreak = 0;
  if (!LOCOMOTION_BEHAVIORS.has(sourceId)) {
    stationaryStreak = 1;
    for (let i = recent.length - 1; i >= 0; i--) {
      if (!LOCOMOTION_BEHAVIORS.has(recent[i])) stationaryStreak++;
      else break;
    }
  }

  let moveStreak = 0;
  if (LOCOMOTION_BEHAVIORS.has(sourceId)) {
    moveStreak = 1;
    for (let i = recent.length - 1; i >= 0; i--) {
      if (LOCOMOTION_BEHAVIORS.has(recent[i])) moveStreak++;
      else break;
    }
  }

  return pool.map((item) => {
    let weight = item.w * (rule.preferred?.[item.id] ?? 1);

    const lastIdx = recent.lastIndexOf(item.id);
    if (lastIdx !== -1) {
      const age = recent.length - lastIdx;
      if (age === 1) weight *= 0.32;
      else if (age === 2) weight *= 0.55;
      else if (age === 3) weight *= 0.78;
      let count = 0;
      for (const prev of recent) {
        if (prev === item.id) count++;
      }
      if (count >= 2) weight *= 0.25;
    }

    const cat = BEHAVIOR_CATEGORY[item.id];
    if (cat === "sleep") {
      if (recentHasFullSleep && sourceId !== "doze" && sourceId !== "snooze_1") {
        weight *= 0.25;
      } else if (
        recentHasSleepy &&
        sourceId !== "sit_1" &&
        sourceId !== "sit_2" &&
        sourceId !== "doze" &&
        sourceId !== "snooze_1"
      ) {
        weight *= 0.4;
      }
    }

    if (workStreak >= 2) {
      if (cat === "work") {
        weight *= 0.28;
      } else if (cat === "move" || item.id === "stand" || item.id === "idle") {
        weight *= 1.35;
      }
    }

    if (stationaryStreak >= 3 && LOCOMOTION_BEHAVIORS.has(item.id)) {
      weight *= Math.min(2.0, 1.35 + (stationaryStreak - 3) * 0.2);
    }

    if (moveStreak >= 2) {
      if (LOCOMOTION_BEHAVIORS.has(item.id)) {
        weight *= 0.65;
      } else {
        weight *= 1.2;
      }
    }

    if (hasNearbyBadge && item.id === "mine") {
      weight *= 1.8;
    }

    if (pet.surface === "ledge" || pet.surface === "row") {
      if (item.id === "sit_2") weight *= 1.35;
      else if (item.id === "sit_1") weight *= 0.85;
    }

    if (behavior === "calm") {
      if (cat === "rest" || cat === "sit" || cat === "sleep" || cat === "social") {
        weight *= 1.15;
      } else if (item.id === "t_bag") {
        weight *= 0.5;
      }
    }

    return { id: item.id, weight: Math.max(0.05, weight) };
  });
}

function pickNextBehavior(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  excludeIds?: readonly string[],
): void {
  const candidates = getNextBehaviorCandidates(pet, surfaces, behavior, actorW, actorH, excludeIds);
  const total = candidates.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  let choice = candidates[0].id;
  for (const item of candidates) {
    r -= item.weight;
    if (r <= 0) {
      choice = item.id;
      break;
    }
  }
  pushRecentBehavior(pet, resolveCompletedBehaviorId(pet));
  pet.lastMotion = choice;
  if (choice === "walk") {
    pet.wantClimbEdge = null;
    pet.facing = Math.random() < 0.5 ? 1 : -1;
    setState(pet, "walk");
  } else if (choice === "climb_route") {
    walkToEdgeAndClimb(pet, surfaces, actorW);
  } else if (choice === "mid_climb") {
    const upTarget = findMidClimbUpTarget(pet, surfaces, actorW, actorH);
    const downTarget = findMidClimbDownTarget(pet, surfaces, actorW, actorH);
    if (upTarget && downTarget) {
      if (Math.random() < 0.5) startMidClimbUp(pet, upTarget, surfaces, actorW, actorH);
      else startMidClimbDown(pet, downTarget, surfaces, actorW, actorH);
    } else if (upTarget) {
      startMidClimbUp(pet, upTarget, surfaces, actorW, actorH);
    } else if (downTarget) {
      startMidClimbDown(pet, downTarget, surfaces, actorW, actorH);
    } else {
      setState(pet, "idle");
    }
  } else if (choice === "mine") {
    pickMineTarget(pet, surfaces, actorW, actorH);
    setState(pet, "mine");
  } else if (choice === "jump") {
    startDirectionalJump(pet, surfaces, "auto", actorW, actorH);
  } else if (choice === "sneak" || choice === "crawl") {
    const bounds = getHorizontalBounds(pet, surfaces.sRect, actorW, 16);
    if (pet.x > bounds.minX && pet.x < bounds.maxX) {
      pet.facing = Math.random() < 0.5 ? 1 : -1;
    } else {
      pet.facing = pet.x <= bounds.minX ? 1 : -1;
    }
    setState(pet, choice);
  } else {
    setState(pet, choice as CompanionState);
  }
}

export function stepCompanionPhysics(
  pet: CompanionEntity,
  dt: number,
  surfaces: SurfaceSnapshot,
  opts: CompanionStepOptions,
): TetherRenderState {
  const { sRect, ledges, sidebarEdgeX, getScrollClipForElement } = surfaces;
  const actorW = opts.actorW ?? ACTOR_W;
  const actorH = opts.actorH ?? ACTOR_H;
  const behavior: CompanionBehavior = opts.behavior ?? "active";
  const lookAtCursor = opts.lookAtCursor ?? true;
  const scrollReact = opts.scrollReact ?? true;
  const floorY = Math.max(0, sRect.height - actorH);
  pet.stateTime += dt;

  if (opts.reducedMotion) {
    pet.anchorEl = null;
    pet.anchorTrackedEl = null;
    pet.anchorLastTop = null;
    pet.anchorScrollable = false;
    pet.scrollMoveAccum = 0;
    pet.ignoreLandingEl = null;
    pet.grabSwingAngle = 0;
    pet.grabSwingVel = 0;
    pet.wantClimbEdge = null;
    pet.surface = "floor";
    pet.x = Math.max(12, sRect.width - actorW - 20);
    pet.y = floorY;
    pet.springX = 0;
    pet.springY = 0;
    pet.springVx = 0;
    pet.springVy = 0;
    pet.resistTension = 0;
    pet.exitingProp = null;
    if (pet.state !== "idle") setState(pet, "idle");
    return HIDDEN_TETHER;
  }

  if (pet.exitingProp) {
    pet.exitingProp.appear = Math.max(0, pet.exitingProp.appear - pet.exitingProp.fadeRate * dt);
    if (pet.exitingProp.chestLidDeg > 0) {
      pet.exitingProp.chestLidDeg = Math.max(0, pet.exitingProp.chestLidDeg - 260 * dt);
    }
    if (pet.exitingProp.appear <= 0.01) {
      pet.exitingProp = null;
    }
  }

  if (pet.anchorEl && isAnchoredState(pet.state)) {
    if (!pet.anchorEl.isConnected) {
      detachToFall(pet, 0, 0);
      return HIDDEN_TETHER;
    }
    const r = pet.anchorEl.getBoundingClientRect();
    const clip = getScrollClipForElement(pet.anchorEl);
    if (pet.anchorTrackedEl !== pet.anchorEl) {
      pet.anchorTrackedEl = pet.anchorEl;
      pet.anchorLastTop = r.top;
      pet.scrollMoveAccum = 0;
      pet.anchorScrollable = clip !== null || pet.surface === "row";
    }
    const platformDy = pet.anchorLastTop !== null ? r.top - pet.anchorLastTop : 0;
    pet.anchorLastTop = r.top;
    pet.anchorScrollable = clip !== null || pet.surface === "row";

    if (clip && (r.top < clip.top - 4 || r.top > clip.bottom + 4)) {
      detachToFall(pet, pet.facing * 16, 0);
      return HIDDEN_TETHER;
    }

    if (scrollReact && clip !== null) {
      pet.scrollMoveAccum =
        Math.abs(platformDy) >= 0.5
          ? pet.scrollMoveAccum + Math.abs(platformDy)
          : Math.max(0, pet.scrollMoveAccum - 42 * dt);
      if (Math.abs(platformDy) >= 8 || pet.scrollMoveAccum >= 14) {
        detachToFall(pet, pet.facing * 16, 0);
        return HIDDEN_TETHER;
      }
    }

    pet.y = r.top - sRect.top - actorH;
  } else if (pet.surface === "floor" && isAnchoredState(pet.state)) {
    pet.y = floorY;
  }

  if (pet.state !== "resist_drag") {
    if (
      Math.abs(pet.springX) > 0.05 ||
      Math.abs(pet.springY) > 0.05 ||
      Math.abs(pet.springVx) > 0.5 ||
      Math.abs(pet.springVy) > 0.5
    ) {
      pet.springVx += (-pet.springX * 180 - pet.springVx * 18) * dt;
      pet.springVy += (-pet.springY * 180 - pet.springVy * 18) * dt;
      pet.springX += pet.springVx * dt;
      pet.springY += pet.springVy * dt;
    } else {
      pet.springX = 0;
      pet.springY = 0;
      pet.springVx = 0;
      pet.springVy = 0;
    }
  }

  if (pet.state === "resist_drag") {
    const dx = pet.pointerX - pet.dragStartX;
    const dy = pet.pointerY - pet.dragStartY;
    const dist = Math.hypot(dx, dy);

    if (dist > 14) {
      pet.resistTime += dt;
      const pullRatio = Math.min(1, (dist - 14) / 76);
      const timeRatio = Math.min(1, pet.resistTime / 0.72);
      pet.resistTension = Math.min(1, Math.max(pullRatio, timeRatio * 0.85));
    } else {
      pet.resistTime = Math.max(0, pet.resistTime - dt * 2);
      pet.resistTension = Math.max(0, pet.resistTension - dt * 3);
    }

    const maxSlip = 14 + pet.resistTension * 10;
    const targetX = dist > 1 ? Math.max(-maxSlip, Math.min(maxSlip, dx * 0.24)) : 0;
    const targetY = dist > 1 ? Math.max(-maxSlip * 0.75, Math.min(maxSlip * 0.5, dy * 0.2)) : 0;

    const stiffness = 210;
    const damping = 18;
    pet.springVx += ((targetX - pet.springX) * stiffness - pet.springVx * damping) * dt;
    pet.springVy += ((targetY - pet.springY) * stiffness - pet.springVy * damping) * dt;
    pet.springX += pet.springVx * dt;
    pet.springY += pet.springVy * dt;

    const anchorY = pet.surface.startsWith("wall") ? pet.dragStartY : pet.y + actorH - 4;

    if (pet.resistTension >= 1 || dist > 92) {
      pet.x = pet.x + pet.springX;
      pet.y = pet.y + pet.springY;
      pet.springX = 0;
      pet.springY = 0;
      pet.springVx = 0;
      pet.springVy = 0;
      pet.dragVx = (pet.pointerX - (pet.x + actorW / 2)) * 5.5;
      pet.dragVy = (pet.pointerY - (pet.y + actorH / 2)) * 5.5;
      pet.anchorEl = null;
      pet.wantClimbEdge = null;
      pet.surface = "air";
      pet.resistTension = 0;
      setState(pet, "dragged");
      return HIDDEN_TETHER;
    }

    return {
      visible: dist > 12,
      x1: pet.dragStartX,
      y1: anchorY,
      x2: pet.pointerX,
      y2: pet.pointerY,
      color: pet.resistTension > 0.72 ? "#f59e0b" : "#10b981",
      opacity: dist > 12 ? Number((0.25 + pet.resistTension * 0.55).toFixed(2)) : 0,
    };
  }

  if (pet.state === "dragged") {
    const tx = Math.max(0, Math.min(sRect.width - actorW, pet.pointerX - actorW / 2));
    const ty = Math.max(0, Math.min(floorY, pet.pointerY - actorH / 2));
    pet.dragVx += ((tx - pet.x) * 260 - pet.dragVx * 22) * dt;
    pet.dragVy += ((ty - pet.y) * 260 - pet.dragVy * 22) * dt;
    pet.x += pet.dragVx * dt;
    pet.y += pet.dragVy * dt;
    pet.x = Math.max(0, Math.min(sRect.width - actorW, pet.x));
    pet.y = Math.max(0, Math.min(floorY, pet.y));
    return HIDDEN_TETHER;
  }

  if (behavior === "still") {
    if (
      pet.state !== "fall" &&
      pet.state !== "land" &&
      pet.state !== "edge_grab" &&
      pet.state !== "climb_down" &&
      pet.state !== "mantle"
    ) {
      pet.wantClimbEdge = null;
      if (pet.surface.startsWith("wall")) {
        detachToFall(pet, 0, 0);
        return HIDDEN_TETHER;
      }
      if (pet.state !== "idle") {
        setState(pet, "idle");
      }
      return HIDDEN_TETHER;
    }
  }

  if (pet.state === "mount_wall" || pet.state === "mantle") {
    const t = Math.min(1, pet.stateTime / Math.max(0.05, pet.transDuration));
    const ease = t * t * (3 - 2 * t);
    let targetY = pet.transToY;
    if (pet.state === "mantle" && pet.transNextAnchor) {
      if (!pet.transNextAnchor.isConnected) {
        detachToFall(pet, pet.facing * 16, 0);
        return HIDDEN_TETHER;
      }
      const r = pet.transNextAnchor.getBoundingClientRect();
      const clip = getScrollClipForElement(pet.transNextAnchor);
      if (pet.anchorTrackedEl !== pet.transNextAnchor) {
        pet.anchorTrackedEl = pet.transNextAnchor;
        pet.anchorLastTop = r.top;
        pet.scrollMoveAccum = 0;
      }
      const platformDy = pet.anchorLastTop !== null ? r.top - pet.anchorLastTop : 0;
      pet.anchorLastTop = r.top;
      if (clip && (r.top < clip.top - 4 || r.top > clip.bottom + 4)) {
        detachToFall(pet, pet.facing * 16, 0);
        return HIDDEN_TETHER;
      }
      if (scrollReact && clip !== null && Math.abs(platformDy) >= 8) {
        detachToFall(pet, pet.facing * 16, 0);
        return HIDDEN_TETHER;
      }
      targetY = r.top - sRect.top - actorH;
    }
    pet.x = lerp(pet.transFromX, pet.transToX, ease);
    pet.y = lerp(pet.transFromY, targetY, ease) - Math.sin(t * Math.PI) * pet.transArc;

    if (t >= 1) {
      pet.x = pet.transToX;
      pet.y = targetY;
      if (pet.state === "mount_wall") {
        setState(pet, "climb", { lastMantleEl: pet.lastMantleEl });
      } else {
        pet.anchorEl = pet.transNextAnchor;
        pet.surface = pet.transNextSurface;
        pet.facing = pet.transNextFacing;
        pet.anchorTrackedEl = pet.anchorEl;
        pet.anchorLastTop = pet.anchorEl?.isConnected
          ? pet.anchorEl.getBoundingClientRect().top
          : null;
        pet.anchorScrollable = Boolean(
          pet.anchorEl && (getScrollClipForElement(pet.anchorEl) !== null || pet.surface === "row"),
        );
        pet.scrollMoveAccum = 0;
        if (behavior === "still") {
          setState(pet, "idle");
        } else {
          pickNextBehavior(pet, surfaces, behavior, actorW, actorH, ["climb_route", "mid_climb"]);
        }
      }
    }
    return HIDDEN_TETHER;
  }

  if (pet.state === "walk") {
    const rampInDuration = pet.transitionPostureShift ? 0.52 : 0.3;
    const rampIn = smoothstep(pet.stateTime / rampInDuration);
    const remaining = Math.max(0, pet.nextDecision - pet.stateTime);
    const rampOut = pet.wantClimbEdge ? 1 : smoothstep(remaining / 0.3);
    const speedRatio = Math.min(rampIn, rampOut);
    const speed = 54 * speedRatio;
    const bounds = getHorizontalBounds(pet, sRect, actorW, 2);

    if (bounds.narrow) {
      pet.x = bounds.minX;
      pet.animTime += dt * 0.25;
      if (pet.stateTime > pet.nextDecision) {
        pickNextBehavior(pet, surfaces, behavior, actorW, actorH);
      }
      return HIDDEN_TETHER;
    }

    pet.x += pet.facing * speed * dt;
    pet.animTime += dt * Math.max(0.15, speedRatio);

    if (pet.x <= bounds.minX || pet.x >= bounds.maxX) {
      const hitSide: "left" | "right" = pet.x <= bounds.minX ? "left" : "right";
      pet.x = clamp(pet.x, bounds.minX, bounds.maxX);

      if (behavior === "active" && (pet.wantClimbEdge === hitSide || Math.random() < 0.55)) {
        startClimbFromCurrentEdge(pet, surfaces, hitSide, null, null, actorW, actorH);
        return HIDDEN_TETHER;
      }
      pet.wantClimbEdge = null;
      pet.facing = pet.facing === 1 ? -1 : 1;
      if (Math.random() < 0.4) {
        if (Math.random() < 0.5) {
          const sitState: CompanionState = pet.surface === "floor" ? "sit_1" : "sit_2";
          pushRecentBehavior(pet, "walk");
          pet.lastMotion = sitState;
          setState(pet, sitState);
        } else {
          pickNextBehavior(pet, surfaces, behavior, actorW, actorH, ["walk", "climb_route"]);
        }
        return HIDDEN_TETHER;
      }
    }

    if (behavior === "active" && !pet.anchorEl && sidebarEdgeX !== null) {
      const nearSidebar =
        Math.abs(pet.x + actorW / 2 - Math.round(8 * (actorW / ACTOR_W)) - sidebarEdgeX) < 10;
      if (nearSidebar) {
        if (!pet.checkedSidebarEdge) {
          pet.checkedSidebarEdge = true;
          if (pet.wantClimbEdge || Math.random() < 0.25) {
            startClimbFromCurrentEdge(pet, surfaces, "left", -1, sidebarEdgeX, actorW, actorH);
            return HIDDEN_TETHER;
          }
        }
      } else {
        pet.checkedSidebarEdge = false;
      }
    }

    if (!pet.wantClimbEdge && pet.stateTime > pet.nextDecision) {
      pickNextBehavior(pet, surfaces, behavior, actorW, actorH);
    }
  } else if (pet.state === "sneak") {
    const rampInDuration = pet.transitionPostureShift ? 0.52 : 0.3;
    const rampIn = smoothstep(pet.stateTime / rampInDuration);
    const remaining = Math.max(0, pet.nextDecision - pet.stateTime);
    const rampOut = smoothstep(remaining / 0.3);
    const speedRatio = Math.min(rampIn, rampOut);
    const speed = 26 * speedRatio;
    const bounds = getHorizontalBounds(pet, sRect, actorW, 2);

    if (bounds.narrow) {
      pet.x = bounds.minX;
      pet.animTime += dt * 0.25;
    } else {
      pet.x += pet.facing * speed * dt;
      pet.animTime += dt * Math.max(0.15, speedRatio);
      if (pet.x <= bounds.minX || pet.x >= bounds.maxX) {
        pet.x = clamp(pet.x, bounds.minX, bounds.maxX);
        pet.facing = pet.facing === 1 ? -1 : 1;
      }
    }
    if (pet.stateTime > pet.nextDecision) {
      pickNextBehavior(pet, surfaces, behavior, actorW, actorH);
    }
  } else if (pet.state === "crawl") {
    const rampInDuration = pet.transitionPostureShift ? 0.48 : 0.36;
    const rampIn = smoothstep(pet.stateTime / rampInDuration);
    const remaining = Math.max(0, pet.nextDecision - pet.stateTime);
    const rampOut = smoothstep(remaining / 0.36);
    const speedRatio = Math.min(rampIn, rampOut);
    const inchFactor = 0.7 + 0.3 * Math.sin(pet.stateTime * 9);
    const inch = 18 * inchFactor * speedRatio;
    const bounds = getHorizontalBounds(pet, sRect, actorW, 2);

    if (bounds.narrow) {
      pet.x = bounds.minX;
      pet.animTime += dt * 0.25;
    } else {
      pet.x += pet.facing * inch * dt;
      pet.animTime += dt * Math.max(0.15, inchFactor * speedRatio);
      if (pet.x <= bounds.minX || pet.x >= bounds.maxX) {
        pet.x = clamp(pet.x, bounds.minX, bounds.maxX);
        pet.facing = pet.facing === 1 ? -1 : 1;
      }
    }
    if (pet.stateTime > pet.nextDecision) {
      pickNextBehavior(pet, surfaces, behavior, actorW, actorH);
    }
  } else if (pet.state === "jump") {
    pet.vy += GRAVITY * dt;
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;
    if (pet.x < 4) {
      pet.x = 4;
      pet.vx = Math.abs(pet.vx) * 0.4;
    } else if (pet.x > sRect.width - actorW - 4) {
      pet.x = sRect.width - actorW - 4;
      pet.vx = -Math.abs(pet.vx) * 0.4;
    }
    if (pet.vy >= 0) {
      setState(pet, "fall");
    }
  } else if (STATIONARY_STILL_STATES.has(pet.state)) {
    if (isDozingState(pet.state) && lookAtCursor) {
      const dCursor = Math.hypot(
        pet.hoverX - (pet.x + actorW / 2),
        pet.hoverY - (pet.y + actorH / 2),
      );
      if (dCursor < 56) {
        pushRecentBehavior(pet, resolveCompletedBehaviorId(pet));
        pet.lastMotion = "idle";
        setState(pet, "idle");
        return HIDDEN_TETHER;
      }
    }
    if (pet.stateTime > pet.nextDecision) {
      pickNextBehavior(pet, surfaces, behavior, actorW, actorH);
    }
  } else if (pet.state === "climb") {
    const rampIn = Math.min(1, pet.stateTime / 0.3);
    const climbSpeed = 48 * rampIn;
    const prevBottom = pet.y + actorH;
    pet.y += pet.climbDir * climbSpeed * dt;
    const currBottom = pet.y + actorH;

    pet.x += (pet.climbWallX - pet.x) * Math.min(1, dt * 8);

    if (pet.stateTime > 0.45) {
      const petCenterX = pet.x + actorW / 2;
      for (const l of ledges) {
        const nearHoriz = petCenterX >= l.left - 34 && petCenterX <= l.right + 34;
        if (!nearHoriz) continue;
        const crossed =
          (pet.climbDir < 0 && prevBottom >= l.top && currBottom <= l.top + 8) ||
          (pet.climbDir > 0 && prevBottom <= l.top + 8 && currBottom >= l.top);
        if (crossed && l.el !== pet.lastMantleEl) {
          pet.lastMantleEl = l.el;
          if (pet.stateTime > pet.nextDecision * 0.55 || Math.random() < 0.55) {
            let targetX = pet.x;
            let nextFacing: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
            if (pet.x < l.left + 6) {
              targetX = l.left + 8;
              nextFacing = 1;
            } else if (pet.x > l.right - actorW - 6) {
              targetX = l.right - actorW - 8;
              nextFacing = -1;
            }
            pet.transFromX = pet.x;
            pet.transFromY = pet.y;
            pet.transToX = targetX;
            pet.transToY = l.top - actorH;
            pet.transDuration = 0.42;
            pet.transArc = 7;
            pet.transNextAnchor = l.el;
            pet.transNextSurface = l.kind;
            pet.transNextFacing = nextFacing;
            setState(pet, "mantle");
            return HIDDEN_TETHER;
          }
        }
      }
    }

    if (pet.climbDir < 0 && pet.y <= MIN_CLIMB_Y) {
      pet.y = MIN_CLIMB_Y;
      pet.climbDir = 1;
    } else if (pet.y < 0) {
      pet.y = 0;
      pet.climbDir = 1;
    }
    if (pet.y >= floorY) {
      const wasLeft = pet.surface === "wall-left";
      const stepOffset = wasLeft ? 10 : -10;
      pet.transFromX = pet.x;
      pet.transFromY = floorY;
      pet.transToX = Math.max(6, Math.min(sRect.width - actorW - 6, pet.x + stepOffset));
      pet.transToY = floorY;
      pet.transDuration = 0.34;
      pet.transArc = 3;
      pet.transNextAnchor = null;
      pet.transNextSurface = "floor";
      pet.transNextFacing = wasLeft ? 1 : -1;
      setState(pet, "mantle");
    }
  } else if (pet.state === "edge_grab") {
    if (!pet.anchorEl?.isConnected) {
      detachToFall(pet, pet.facing * 16, 0);
      return HIDDEN_TETHER;
    }
    const r = pet.anchorEl.getBoundingClientRect();
    const clip = getScrollClipForElement(pet.anchorEl);
    if (pet.anchorTrackedEl !== pet.anchorEl) {
      pet.anchorTrackedEl = pet.anchorEl;
      pet.anchorLastTop = r.top;
      pet.anchorScrollable = clip !== null || pet.surface === "row";
    }
    const platformDy = pet.anchorLastTop !== null ? r.top - pet.anchorLastTop : 0;
    pet.anchorLastTop = r.top;

    if (
      (clip && (r.top < clip.top - 4 || r.top > clip.bottom + 4)) ||
      (scrollReact && clip !== null && Math.abs(platformDy) >= 8)
    ) {
      detachToFall(pet, pet.facing * 16, 0);
      return HIDDEN_TETHER;
    }

    const grabHandY = getGrabHandOffsetY(actorH);
    const liveHangY = clamp(r.top - sRect.top - grabHandY, 0, floorY);
    const t = clamp(pet.stateTime / Math.max(0.05, pet.transDuration), 0, 1);
    const ease = t * t * (3 - 2 * t);
    if (t < 1) {
      pet.x = lerp(pet.transFromX, pet.transToX, ease);
      const liftArc = liveHangY < pet.transFromY ? Math.sin(t * Math.PI) * 5 : 0;
      pet.y = lerp(pet.transFromY, liveHangY, ease) - liftArc;
    } else {
      pet.x = pet.transToX;
      pet.y = liveHangY;
    }

    const swingAccel = -34 * pet.grabSwingAngle - 5.2 * pet.grabSwingVel;
    pet.grabSwingVel += swingAccel * dt;
    pet.grabSwingAngle = clamp(pet.grabSwingAngle + pet.grabSwingVel * dt, -26, 26);

    if (pet.stateTime >= pet.nextDecision) {
      pet.transFromX = pet.x;
      pet.transFromY = pet.y;
      pet.transToX = clamp(
        pet.x,
        r.left - sRect.left + 8,
        Math.max(r.left - sRect.left + 8, r.right - sRect.left - actorW - 8),
      );
      pet.transToY = r.top - sRect.top - actorH;
      pet.transDuration = 0.42;
      pet.transArc = 5;
      pet.transNextAnchor = pet.anchorEl;
      pet.transNextSurface = pet.surface;
      pet.transNextFacing = pet.grabHand === "right" ? 1 : -1;
      setState(pet, "mantle");
      return HIDDEN_TETHER;
    }
  } else if (pet.state === "climb_down") {
    if (!pet.anchorEl?.isConnected) {
      detachToFall(pet, pet.facing * 16, 0);
      return HIDDEN_TETHER;
    }
    const r = pet.anchorEl.getBoundingClientRect();
    const clip = getScrollClipForElement(pet.anchorEl);
    if (pet.anchorTrackedEl !== pet.anchorEl) {
      pet.anchorTrackedEl = pet.anchorEl;
      pet.anchorLastTop = r.top;
      pet.anchorScrollable = clip !== null || pet.surface === "row";
    }
    const platformDy = pet.anchorLastTop !== null ? r.top - pet.anchorLastTop : 0;
    pet.anchorLastTop = r.top;

    if (
      (clip && (r.top < clip.top - 4 || r.top > clip.bottom + 4)) ||
      (scrollReact && clip !== null && Math.abs(platformDy) >= 8)
    ) {
      detachToFall(pet, pet.facing * 16, 0);
      return HIDDEN_TETHER;
    }

    const grabHandY = getGrabHandOffsetY(actorH);
    const liveUpperTop = r.top - sRect.top;
    const lowerTargetValid =
      pet.transNextSurface === "floor" ||
      Boolean(
        pet.transNextAnchor?.isConnected &&
          (() => {
            const lr = pet.transNextAnchor.getBoundingClientRect();
            const lClip = getScrollClipForElement(pet.transNextAnchor);
            return !lClip || (lr.top >= lClip.top - 4 && lr.top <= lClip.bottom + 4);
          })(),
      );
    const liveLowerTop = pet.transNextAnchor?.isConnected
      ? pet.transNextAnchor.getBoundingClientRect().top - sRect.top
      : pet.transNextSurface === "floor"
        ? sRect.height
        : pet.transToY + actorH;
    const liveEndY = clamp(Math.min(liveLowerTop - actorH, liveUpperTop - grabHandY), 0, floorY);

    const t = clamp(pet.stateTime / Math.max(0.05, pet.transDuration), 0, 1);
    const ease = t * t * (3 - 2 * t);
    pet.x = lerp(pet.transFromX, pet.transToX, ease);
    pet.y = lerp(pet.transFromY, liveEndY, ease);

    if (t >= 1) {
      if (lowerTargetValid && Math.abs(pet.y - (liveLowerTop - actorH)) <= 6) {
        pet.y = clamp(liveLowerTop - actorH, 0, floorY);
        pet.vx = 0;
        pet.vy = 0;
        pet.anchorEl = pet.transNextAnchor;
        pet.anchorTrackedEl = pet.transNextAnchor;
        pet.anchorLastTop = pet.transNextAnchor?.isConnected
          ? pet.transNextAnchor.getBoundingClientRect().top
          : null;
        pet.anchorScrollable = Boolean(
          pet.transNextAnchor &&
            (getScrollClipForElement(pet.transNextAnchor) !== null ||
              pet.transNextSurface === "row"),
        );
        pet.scrollMoveAccum = 0;
        pet.surface = pet.transNextSurface;
        pet.facing = pet.transNextFacing;
        setState(pet, "land");
      } else {
        const upperEl = pet.anchorEl;
        detachToFall(pet, 0, 15);
        pet.ignoreLandingEl = upperEl;
      }
      return HIDDEN_TETHER;
    }
  } else if (pet.state === "fall") {
    const prevBottom = pet.y + actorH;
    pet.vy += GRAVITY * dt;
    pet.x += pet.vx * dt;
    pet.y += pet.vy * dt;
    pet.vx *= Math.exp(-0.48 * dt);

    if (pet.x < 4) {
      pet.x = 4;
      pet.vx = Math.abs(pet.vx) * 0.4;
    } else if (pet.x > sRect.width - actorW - 4) {
      pet.x = sRect.width - actorW - 4;
      pet.vx = -Math.abs(pet.vx) * 0.4;
    }

    const currBottom = pet.y + actorH;
    const footCenterX = pet.x + actorW / 2;

    if (pet.vy > 0) {
      const footSnapTol = 4;
      for (const l of ledges) {
        if (l.el === pet.ignoreLandingEl) continue;
        if (
          footCenterX >= l.left + 6 &&
          footCenterX <= l.right - 6 &&
          prevBottom <= l.top + footSnapTol &&
          currBottom >= l.top
        ) {
          pet.y = l.top - actorH;
          pet.vx = 0;
          pet.vy = 0;
          pet.anchorEl = l.el;
          pet.anchorTrackedEl = l.el;
          pet.anchorLastTop = l.el.isConnected ? l.el.getBoundingClientRect().top : null;
          pet.anchorScrollable = getScrollClipForElement(l.el) !== null || l.kind === "row";
          pet.scrollMoveAccum = 0;
          pet.ignoreLandingEl = null;
          pet.surface = l.kind;
          setState(pet, "land");
          return HIDDEN_TETHER;
        }
      }
    }

    if (pet.y >= floorY) {
      pet.y = floorY;
      pet.vx = 0;
      pet.vy = 0;
      pet.anchorEl = null;
      pet.anchorTrackedEl = null;
      pet.anchorLastTop = null;
      pet.anchorScrollable = false;
      pet.scrollMoveAccum = 0;
      pet.ignoreLandingEl = null;
      pet.surface = "floor";
      setState(pet, "land");
    }
  } else if (pet.state === "land") {
    if (pet.stateTime > pet.nextDecision) {
      if (behavior === "still") {
        setState(pet, "idle");
      } else {
        pickNextBehavior(pet, surfaces, behavior, actorW, actorH);
      }
    }
  }

  return HIDDEN_TETHER;
}

export function computeTargetPose(
  pet: CompanionEntity,
  clips: AnimationPackMap,
  opts?: { lookAtCursor?: boolean; reducedMotion?: boolean; actorW?: number; actorH?: number },
): CompanionPose {
  const target: CompanionPose = {
    bodyX: 0,
    bodyZ: 0,
    bodyRy: (STATE_BASE_YAW[pet.state] ?? 54) * pet.facing,
    bodyRx: 0,
    bodyRz: 0,
    bobY: 0,
    scaleY: 1,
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

  if (opts?.reducedMotion) {
    target.bodyRy = 24 * pet.facing;
    return target;
  }

  const normalizedKey = pet.state.replace(/-/g, "_");
  const clip =
    clips[pet.state] ??
    clips[normalizedKey] ??
    clips[`animation.player.${pet.state}`] ??
    clips[`animation.player.${normalizedKey}`] ??
    clips.idle ??
    null;

  const activeTime =
    LOCOMOTION_STATES.has(pet.state) && pet.animTime > 0 ? pet.animTime : pet.stateTime;

  const sampleT = clip
    ? clip.loop
      ? activeTime % clip.length
      : Math.min(clip.length, activeTime)
    : 0;

  if (pet.state === "crawl") {
    target.bodyX = -26 * pet.facing;
    target.bobY = -2;
  } else if (pet.state === "mount_wall" || pet.state === "climb") {
    target.bodyRy = pet.surface === "wall-left" ? -84 : 84;
  } else if (pet.state === "mantle") {
    target.bodyRy = pet.transNextFacing === 1 ? 32 : -32;
  } else if (pet.state === "edge_grab") {
    target.bodyRy = pet.grabHand === "right" ? -18 : 18;
  } else if (pet.state === "climb_down") {
    target.bodyRy = pet.grabHand === "right" ? -22 : 22;
  } else if (pet.state === "resist_drag") {
    const pullDx = pet.pointerX - pet.dragStartX;
    target.bodyRy = pet.surface.startsWith("wall")
      ? pet.surface === "wall-left"
        ? -84
        : 84
      : pullDx >= 0
        ? -36
        : 36;
    target.bodyRz = clamp(-pullDx * 0.22, -18, 18);
  } else if (pet.state === "dragged") {
    target.bodyRy = 18;
    target.bodyRz = clamp(-pet.dragVx * 0.05, -24, 24);
  }

  if (clip?.bones) {
    const loop = clip.loop;
    const rPos = sampleChannel(clip.bones.root?.position, sampleT, loop);
    const rRot = sampleChannel(clip.bones.root?.rotation, sampleT, loop);
    if (rPos) {
      target.bodyX += rPos[0];
      target.bobY += rPos[1];
      target.bodyZ += rPos[2];
    }
    if (rRot) {
      target.bodyRx += rRot[0];
      target.bodyRy += rRot[1];
      target.bodyRz += rRot[2];
    }

    const hRot = sampleChannel(clip.bones.head?.rotation, sampleT, loop);
    const hPos = sampleChannel(clip.bones.head?.position, sampleT, loop);
    if (hRot) {
      target.headRx = hRot[0];
      target.headRy = hRot[1];
      target.headRz = hRot[2];
    }
    if (hPos) {
      target.headY = hPos[1];
      target.headZ = hPos[2];
    }

    const tRot = sampleChannel(clip.bones.torso?.rotation, sampleT, loop);
    const tPos = sampleChannel(clip.bones.torso?.position, sampleT, loop);
    if (tRot) {
      target.torsoRx = tRot[0];
      target.torsoRy = tRot[1];
      target.torsoRz = tRot[2];
    }
    if (tPos) target.torsoY = tPos[1];

    const laRot = sampleChannel(clip.bones.leftArm?.rotation, sampleT, loop);
    const laPos = sampleChannel(clip.bones.leftArm?.position, sampleT, loop);
    if (laRot) {
      target.lArmRx = laRot[0];
      target.lArmRy = laRot[1];
      target.lArmRz = laRot[2];
    }
    if (laPos) target.armY = laPos[1];

    const raRot = sampleChannel(clip.bones.rightArm?.rotation, sampleT, loop);
    const raPos = sampleChannel(clip.bones.rightArm?.position, sampleT, loop);
    if (raRot) {
      target.rArmRx = raRot[0];
      target.rArmRy = raRot[1];
      target.rArmRz = raRot[2];
    }
    if (raPos && !laPos) target.armY = raPos[1];

    const llRot = sampleChannel(clip.bones.leftLeg?.rotation, sampleT, loop);
    const rlRot = sampleChannel(clip.bones.rightLeg?.rotation, sampleT, loop);
    if (llRot) {
      target.lLegRx = llRot[0];
      target.lLegRy = llRot[1];
      target.lLegRz = llRot[2];
    }
    if (rlRot) {
      target.rLegRx = rlRot[0];
      target.rLegRy = rlRot[1];
      target.rLegRz = rlRot[2];
    }

    const lbRot = sampleChannel(clip.bones.leftLegBend?.rotation, sampleT, loop);
    const rbRot = sampleChannel(clip.bones.rightLegBend?.rotation, sampleT, loop);
    if (lbRot) target.lShinRx = lbRot[0];
    if (rbRot) target.rShinRx = rbRot[0];
  }

  if (pet.state === "edge_grab" || pet.state === "climb_down") {
    if (pet.grabHand === "left") {
      const prevLArmRx = target.lArmRx;
      const prevLArmRy = target.lArmRy;
      const prevLArmRz = target.lArmRz;
      target.lArmRx = target.rArmRx;
      target.lArmRy = -target.rArmRy;
      target.lArmRz = -target.rArmRz;
      target.rArmRx = prevLArmRx;
      target.rArmRy = -prevLArmRy;
      target.rArmRz = -prevLArmRz;

      const prevLLegRx = target.lLegRx;
      const prevLLegRy = target.lLegRy;
      const prevLLegRz = target.lLegRz;
      target.lLegRx = target.rLegRx;
      target.lLegRy = -target.rLegRy;
      target.lLegRz = -target.rLegRz;
      target.rLegRx = prevLLegRx;
      target.rLegRy = -prevLLegRy;
      target.rLegRz = -prevLLegRz;

      const prevLShinRx = target.lShinRx;
      target.lShinRx = target.rShinRx;
      target.rShinRx = prevLShinRx;

      target.bodyRz = -target.bodyRz;
      target.torsoRy = -target.torsoRy;
      target.torsoRz = -target.torsoRz;
      target.headRy = -target.headRy;
      target.headRz = -target.headRz;
    }
    if (pet.state === "edge_grab") {
      target.bodyRz = clamp(target.bodyRz + pet.grabSwingAngle, -32, 32);
    }
  }

  if (pet.state === "sleep") {
    const t = pet.stateTime;
    const end = Math.max(2.2, pet.nextDecision);
    const wakeStart = end - 0.55;
    let lieFactor = 0;
    if (t < 0.65) {
      lieFactor = 0;
    } else if (t < 1.15) {
      lieFactor = smoothstep((t - 0.65) / 0.5);
    } else if (t < wakeStart) {
      lieFactor = 1;
    } else {
      lieFactor = 1 - smoothstep((t - wakeStart) / 0.55);
    }
    target.bodyRx = 84 * lieFactor;
    target.bodyRy = lerp(pet.facing * 24, pet.facing * 104, lieFactor);
    target.bodyX = 23 * pet.facing * lieFactor;
    target.bodyZ = -5.7 * lieFactor;
    target.bobY = -16.5 * lieFactor + (lieFactor > 0.9 ? Math.sin(t * 2.1) * 0.6 : 0);
    if (lieFactor < 0.35) {
      target.lArmRx *= lieFactor / 0.35;
      target.rArmRx *= lieFactor / 0.35;
      target.lLegRx = 0;
      target.rLegRx = 0;
      target.lShinRx = 0;
      target.rShinRx = 0;
    }
  }

  const lookAtCursor = opts?.lookAtCursor ?? true;
  if (lookAtCursor) {
    const actorW = opts?.actorW ?? ACTOR_W;
    const actorH = opts?.actorH ?? ACTOR_H;
    const cx = pet.x + actorW / 2;
    const cy = pet.y + Math.round(14 * (actorH / ACTOR_H));
    const distCursor = Math.hypot(pet.hoverX - cx, pet.hoverY - cy);
    if (distCursor < 220 && LOOK_AT_CURSOR_STATES.has(pet.state)) {
      target.headRy = clamp((pet.hoverX - cx) * 0.2, -32, 32);
      target.headRx = clamp(-(pet.hoverY - cy) * 0.1, -16, 16);
    }
  }

  return target;
}

export function blendPose(pet: CompanionEntity, target: CompanionPose, dt: number): void {
  const keys = Object.keys(target) as Array<keyof CompanionPose>;
  if (pet.transitionFromPose) {
    if (!pet.transitionInitialized) {
      const from = pet.transitionFromPose;
      const duration = computeAdaptiveTransitionDuration(from, target, pet.state);
      pet.transitionDuration = duration;

      const fromProne = Math.abs(from.bodyRx) > 40;
      const toProne = Math.abs(target.bodyRx) > 40;
      const fromSit = from.bobY > 10 && !fromProne;
      const toSit = target.bobY > 10 && !toProne;
      const stageMode =
        fromProne && toSit ? "prone_to_sit" : fromSit && toProne ? "sit_to_prone" : "none";
      pet.transitionStageMode = stageMode;
      pet.transitionPostureShift =
        Math.abs(target.bobY - from.bobY) > 8 || Math.abs(target.bodyRx - from.bodyRx) > 25;

      const offsets = createZeroPose();
      const vels = createZeroPose();
      for (const k of keys) {
        const x0 = from[k] - target[k];
        offsets[k] = x0;
        const delayedByStage =
          (stageMode === "prone_to_sit" && HIP_STAGE_KEYS.has(k)) ||
          (stageMode === "sit_to_prone" && PITCH_STAGE_KEYS.has(k));
        if (duration <= 0.16 || k === "scaleY" || delayedByStage) {
          vels[k] = 0;
        } else {
          let vt = pet.poseVel[k] * duration;
          if (x0 * vt < 0) {
            const limit = 1.5 * Math.abs(x0);
            vt = clamp(vt, -limit, limit);
          } else {
            const maxFollow = POSITION_POSE_KEYS.has(k)
              ? Math.min(4, Math.abs(x0) * 0.25)
              : Math.min(20, Math.max(4, Math.abs(x0) * 0.3));
            vt = clamp(vt, -maxFollow, maxFollow);
          }
          vels[k] = vt / duration;
        }
      }
      pet.transitionOffsets = offsets;
      pet.transitionVels = vels;
      pet.transitionInitialized = true;
    }

    pet.transitionElapsed += dt;
    if (
      pet.transitionElapsed < pet.transitionDuration &&
      pet.transitionOffsets &&
      pet.transitionVels
    ) {
      const duration = Math.max(0.001, pet.transitionDuration);
      const u = clamp(pet.transitionElapsed / duration, 0, 1);
      const offsets = pet.transitionOffsets;
      const vels = pet.transitionVels;
      const stageMode = pet.transitionStageMode;
      for (const k of keys) {
        let uk = u;
        if (stageMode === "prone_to_sit") {
          if (PITCH_STAGE_KEYS.has(k)) uk = clamp(u / 0.72, 0, 1);
          else if (HIP_STAGE_KEYS.has(k)) uk = clamp((u - 0.22) / 0.78, 0, 1);
        } else if (stageMode === "sit_to_prone") {
          if (HIP_STAGE_KEYS.has(k)) uk = clamp(u / 0.68, 0, 1);
          else if (PITCH_STAGE_KEYS.has(k)) uk = clamp((u - 0.22) / 0.78, 0, 1);
        }
        const prev = pet.pose[k];
        const nextVal = target[k] + evalInertialOffset(offsets[k], vels[k], duration, uk);
        pet.pose[k] = nextVal;
        pet.poseVel[k] = dt > 0.0005 ? (nextVal - prev) / dt : 0;
      }
      return;
    }

    pet.transitionFromPose = null;
    pet.transitionInitialized = false;
    pet.transitionOffsets = null;
    pet.transitionVels = null;
    pet.transitionStageMode = "none";
    pet.transitionPostureShift = false;
  }

  const headAlpha = 1 - Math.exp(-8 * dt);
  const yawAlpha = 1 - Math.exp(-9 * dt);
  const smoothHead = LOOK_AT_CURSOR_STATES.has(pet.state);
  const smoothYaw = !REACTIVE_STATES.has(pet.state);
  for (const k of keys) {
    const prev = pet.pose[k];
    let nextVal = target[k];
    if (smoothHead && (k === "headRx" || k === "headRy")) {
      nextVal = lerp(prev, target[k], headAlpha);
    } else if (
      smoothYaw &&
      (k === "bodyRy" || k === "bodyX") &&
      Math.abs(target[k] - prev) > 0.05
    ) {
      nextVal = lerp(prev, target[k], yawAlpha);
    }
    pet.pose[k] = nextVal;
    pet.poseVel[k] = dt > 0.0005 ? (nextVal - prev) / dt : 0;
  }
}

export type EmoteDescriptor =
  | { kind: "none" }
  | { kind: "bubble"; key: "greet" | "shush" }
  | { kind: "doze"; count: 1 | 2 | 3 };

export function getEmoteDescriptor(pet: CompanionEntity, timeSec: number): EmoteDescriptor {
  if (pet.state === "wave" || pet.state === "greet") {
    return { kind: "bubble", key: "greet" };
  }
  if (pet.state === "shush") {
    return { kind: "bubble", key: "shush" };
  }
  if (pet.state === "doze" || pet.state === "snooze_1" || pet.state === "snooze_2") {
    const count = ((Math.floor(timeSec * 1.6) % 3) + 1) as 1 | 2 | 3;
    return { kind: "doze", count };
  }
  if (pet.state === "sleep") {
    const end = Math.max(2.2, pet.nextDecision);
    if (pet.stateTime >= 1.15 && pet.stateTime < end - 0.55) {
      const count = ((Math.floor(timeSec * 1.6) % 3) + 1) as 1 | 2 | 3;
      return { kind: "doze", count };
    }
    return { kind: "none" };
  }
  return { kind: "none" };
}

export type PropKind = "none" | "bed" | "grass" | "workbench" | "chest";
export type HandheldPropKind = "none" | "diamond_pickaxe";

export interface PropRenderState {
  kind: PropKind;
  handheld: HandheldPropKind;
  appear: number;
  side: -1 | 0 | 1;
  chestLidDeg: number;
  crackStage: -1 | 0 | 1 | 2 | 3;
  particlePhase: number;
  particleTheme: "grass" | "badge" | "wood";
  badgeParticleX: number;
  badgeParticleY: number;
}

function createBasePropRenderState(pet: CompanionEntity): PropRenderState {
  return {
    kind: "none",
    handheld: "none",
    appear: 0,
    side: 0,
    chestLidDeg: 0,
    crackStage: -1,
    particlePhase: 0,
    particleTheme: "grass",
    badgeParticleX: pet.mineTargetX,
    badgeParticleY: pet.mineTargetY,
  };
}

function computeActivePropRenderState(pet: CompanionEntity): PropRenderState {
  const base = createBasePropRenderState(pet);

  const t = pet.stateTime;
  const end = Math.max(0.6, pet.nextDecision);

  if (pet.state === "sleep") {
    const inP = smoothstep(t / 0.65);
    const outP = smoothstep((end - t) / 0.55);
    return {
      ...base,
      kind: "bed",
      appear: Math.min(inP, outP),
      side: 0,
    };
  }

  if (pet.state === "mine") {
    const inP = smoothstep(t / 0.35);
    const outP = smoothstep((end - t) / 0.35);
    const appear = Math.min(inP, outP);
    const swingPeriod = 0.72;
    const phase = (t % swingPeriod) / swingPeriod;
    // Sync burst with the 0.36s / 0.72s (0.50) downswing impact keyframe.
    const impactPhase = clamp((phase - 0.47) / 0.43, 0, 1);
    const showBurst = phase >= 0.47 && phase <= 0.9 ? impactPhase : 0;

    if (pet.mineTarget === "badge") {
      return {
        ...base,
        kind: "none",
        handheld: "diamond_pickaxe",
        appear,
        side: pet.facing,
        particlePhase: showBurst,
        particleTheme: "badge",
      };
    }

    const cycleProgress = Math.min(0.999, t / Math.max(0.5, end));
    const crackStage = Math.min(3, Math.floor(cycleProgress * 4)) as 0 | 1 | 2 | 3;
    return {
      ...base,
      kind: "grass",
      handheld: "diamond_pickaxe",
      appear,
      side: pet.facing,
      crackStage,
      particlePhase: showBurst,
      particleTheme: "grass",
    };
  }

  if (pet.state === "craft") {
    const inP = smoothstep(t / 0.38);
    const outP = smoothstep((end - t) / 0.38);
    const cycleT = t % 2.2;
    let particlePhase = 0;
    if (cycleT >= 1.2 && cycleT <= 1.46) {
      particlePhase = (cycleT - 1.2) / 0.26;
    } else if (cycleT >= 1.48 && cycleT <= 1.88) {
      particlePhase = (cycleT - 1.48) / 0.4;
    }
    return {
      ...base,
      kind: "workbench",
      appear: Math.min(inP, outP),
      side: pet.facing,
      particlePhase,
      particleTheme: "wood",
    };
  }

  if (pet.state === "chest") {
    const inP = smoothstep(t / 0.45);
    const outP = smoothstep((end - t) / 0.55);
    let lidOpen = 0;
    if (t < 0.55) lidOpen = 0;
    else if (t < 1.0) lidOpen = smoothstep((t - 0.55) / 0.45);
    else if (t < 2.9) lidOpen = 1;
    else if (t < 3.4) lidOpen = 1 - smoothstep((t - 2.9) / 0.5);
    else lidOpen = 0;

    return {
      ...base,
      kind: "chest",
      appear: Math.min(inP, outP),
      side: pet.facing,
      chestLidDeg: lidOpen === 0 ? 0 : 86 * lidOpen,
    };
  }

  return base;
}

export function computePropRenderState(pet: CompanionEntity): PropRenderState {
  const active = computeActivePropRenderState(pet);
  if (active.kind !== "none" || active.handheld !== "none") {
    return active;
  }
  if (pet.exitingProp && pet.exitingProp.appear > 0.01) {
    return {
      ...createBasePropRenderState(pet),
      kind: pet.exitingProp.kind,
      handheld: pet.exitingProp.handheld,
      appear: pet.exitingProp.appear,
      side: pet.exitingProp.side,
      chestLidDeg: pet.exitingProp.chestLidDeg,
      crackStage: pet.exitingProp.crackStage,
    };
  }
  return active;
}
