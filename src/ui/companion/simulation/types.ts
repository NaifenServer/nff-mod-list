import type { CompanionBehavior, CompanionSize } from "../../../domain/userSettings.js";
import type { AnimationPackMap } from "../assets/animation.js";

export interface CompanionStepOptions {
  reducedMotion: boolean;
  behavior?: CompanionBehavior;
  actorW?: number;
  actorH?: number;
  lookAtCursor?: boolean;
  scrollReact?: boolean;
  hovered?: boolean;
  timeSec?: number;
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

export interface VerticalClimbTarget {
  el: AnchorHandle | null;
  kind: "ledge" | "row" | "floor";
  left: number;
  right: number;
  top: number;
}

export interface SurfaceSnapshot {
  sRect: RectLike;
  ledges: LedgeSurface[];
  badges?: BadgeTarget[];
  sidebarEdgeX: number | null;
  scrollEl?: AnchorHandle | null;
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

export type PropKind = "none" | "bed" | "grass" | "workbench" | "chest";
export type HandheldPropKind = "none" | "diamond_pickaxe";

export interface ExitingPropState {
  kind: PropKind;
  handheld: HandheldPropKind;
  appear: number;
  side: -1 | 0 | 1;
  chestLidDeg: number;
  crackStage: -1 | 0 | 1 | 2 | 3;
  fadeRate: number;
}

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

export type EmoteDescriptor =
  | { kind: "none" }
  | { kind: "bubble"; key: "greet" | "shush" }
  | { kind: "doze"; count: 1 | 2 | 3 };

export interface MoveTransitionState {
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  duration: number;
  arc: number;
  nextState: CompanionState;
  nextAnchor: AnchorHandle | null;
  nextSurface: CompanionSurfaceKind;
  nextFacing: 1 | -1;
}

export interface CompanionDragState {
  startX: number;
  startY: number;
  pointerX: number;
  pointerY: number;
  springX: number;
  springY: number;
  springVx: number;
  springVy: number;
  resistTime: number;
  resistTension: number;
  vx: number;
  vy: number;
}

export interface AnchorTrackingState {
  trackedEl: AnchorHandle | null;
  lastTop: number | null;
  scrollMoveAccum: number;
}

export interface PoseBlendState {
  fromPose: CompanionPose | null;
  elapsed: number;
  duration: number;
  initialized: boolean;
  offsets: CompanionPose | null;
  vels: CompanionPose | null;
  stageMode: "none" | "prone_to_sit" | "sit_to_prone";
  postureShift: boolean;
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
  hoverX: number;
  hoverY: number;
  lastMotion: BehaviorId;
  recentBehaviors: BehaviorId[];
  checkedSidebarEdge: boolean;
  lastMantleEl: AnchorHandle | null;
  grabHand: "left" | "right";
  grabSwingAngle: number;
  grabSwingVel: number;
  ignoreLandingEl: AnchorHandle | null;
  mineTarget: "grass" | "badge";
  mineTargetX: number;
  mineTargetY: number;
  exitingProp: ExitingPropState | null;
  moveTransition: MoveTransitionState;
  drag: CompanionDragState;
  anchorTracking: AnchorTrackingState;
  poseBlend: PoseBlendState;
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

export interface CompanionFrameResult {
  tether: TetherRenderState;
  pose: Readonly<CompanionPose>;
  prop: PropRenderState;
  emote: EmoteDescriptor;
}

export interface CompanionSimulation {
  readonly state: CompanionState;
  readonly surface: CompanionSurfaceKind;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facing: 1 | -1;
  readonly stateTime: number;
  readonly animTime: number;
  readonly anchorEl: AnchorHandle | null;
  readonly pose: Readonly<CompanionPose>;
  readonly drag: Readonly<CompanionDragState>;
  readonly mineTarget: "grass" | "badge";
  readonly mineTargetX: number;
  readonly mineTargetY: number;
  readonly isAirborne: boolean;
  readonly isMoving: boolean;
  placeOnInitialSurface(
    surfaces: SurfaceSnapshot,
    actorW: number,
    actorH: number,
    startIdle?: boolean,
  ): void;
  syncOnResize(surfaces: Pick<SurfaceSnapshot, "sRect">, actorW: number, actorH: number): void;
  detachOnViewChange(): void;
  setPointer(x: number, y: number): void;
  beginDrag(x: number, y: number, actorW: number, actorH: number): void;
  updateDrag(x: number, y: number): void;
  endDrag(): boolean;
  cancelDrag(): boolean;
  step(
    dt: number,
    surfaces: SurfaceSnapshot,
    clips: AnimationPackMap,
    opts: CompanionStepOptions,
  ): CompanionFrameResult;
}

export const ACTOR_W = 50;
export const ACTOR_H = 76;
export const GRAVITY = 880;
export const MIN_CLIMB_Y = 8;

const COMPANION_BASE_SCALE = 1.3;

const COMPANION_SIZE_SCALE: Record<CompanionSize, number> = {
  small: 0.75,
  medium: 1,
  large: 1.25,
  xlarge: 1.5,
};

export function getGrabHandOffsetY(actorH = ACTOR_H): number {
  return Math.round(9 * (actorH / ACTOR_H));
}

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

export const MOVEMENT_BEHAVIORS: readonly BehaviorId[] = [
  "walk",
  "climb_route",
  "mid_climb",
  "jump",
  "sneak",
  "crawl",
];

export const DOZING_BEHAVIORS: readonly BehaviorId[] = ["doze", "snooze_1", "snooze_2", "sleep"];

const DOZING_STATES: ReadonlySet<CompanionState> = new Set([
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

const AIRBORNE_STATES: ReadonlySet<CompanionState> = new Set([
  "fall",
  "jump",
  "dragged",
  "climb",
  "mount_wall",
  "mantle",
  "edge_grab",
  "climb_down",
]);

const MOVING_STATES: ReadonlySet<CompanionState> = new Set([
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
