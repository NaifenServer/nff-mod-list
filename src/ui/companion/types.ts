import type { CompanionBehavior } from "../../domain/userSettings.js";

export interface ActorBounds {
  actorW: number;
  actorH: number;
}
export interface CompanionStepOptions {
  reducedMotion: boolean;
  behavior?: CompanionBehavior;
  actorW?: number;
  actorH?: number;
  lookAtCursor?: boolean;
  scrollReact?: boolean;
  hovered?: boolean;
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
