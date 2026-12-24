import type { CompanionBehavior, CompanionSize } from "../../domain/schema.js";
import { type AnimationPackMap, sampleChannel } from "./animation.js";

export const ACTOR_W = 50;
export const ACTOR_H = 76;
export const GRAVITY = 880;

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
  const scale = COMPANION_SIZE_SCALE[size];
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

const SNAPPY_STATES: ReadonlySet<CompanionState> = new Set([
  "resist_drag",
  "dragged",
  "fall",
  "jump",
  "t_bag",
  "mine",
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
  checkedSidebarEdge: boolean;
  lastMantleEl: AnchorHandle | null;
  mineTarget: "grass" | "badge";
  mineTargetX: number;
  mineTargetY: number;
  transitionFromPose: CompanionPose | null;
  transitionElapsed: number;
  transitionDuration: number;
  pose: CompanionPose;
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
    checkedSidebarEdge: false,
    lastMantleEl: null,
    mineTarget: "grass",
    mineTargetX: 0,
    mineTargetY: 0,
    transitionFromPose: null,
    transitionElapsed: 0,
    transitionDuration: 0.18,
    pose: {
      bodyX: 0,
      bodyZ: 0,
      bodyRy: 24,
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
    },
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

export function setState(
  pet: CompanionEntity,
  next: CompanionState,
  extra?: Partial<CompanionEntity>,
): void {
  if (next !== pet.state) {
    pet.transitionFromPose = { ...pet.pose };
    pet.transitionElapsed = 0;
    pet.transitionDuration = SNAPPY_STATES.has(next) ? 0.08 : 0.18;
  }
  pet.state = next;
  pet.stateTime = 0;
  pet.animTime = 0;
  if (extra) {
    Object.assign(pet, extra);
  }
  if (next === "walk") {
    pet.checkedSidebarEdge = false;
  } else if (next === "climb" || next === "mount_wall" || next === "fall") {
    pet.lastMantleEl = null;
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

export function pickMineTarget(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): "grass" | "badge" {
  const badges = surfaces.badges;
  const petCenterX = pet.x + actorW / 2;
  const petMidY = pet.y + actorH * 0.55;
  const maxReachX = 72 * (actorW / ACTOR_W);
  const maxReachY = 56 * (actorH / ACTOR_H);
  if (badges?.length) {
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
    if (best) {
      pet.facing = best.centerX >= petCenterX ? 1 : -1;
      pet.mineTarget = "badge";
      pet.mineTargetX = best.centerX;
      pet.mineTargetY = best.centerY;
      return "badge";
    }
  }
  pet.mineTarget = "grass";
  pet.mineTargetX = 0;
  pet.mineTargetY = 0;
  return "grass";
}

export function detachToFall(pet: CompanionEntity, vx = 0, vy = -25): void {
  pet.anchorEl = null;
  pet.wantClimbEdge = null;
  pet.surface = "air";
  pet.vx = vx;
  pet.vy = vy;
  setState(pet, "fall");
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
  const floorY = sRect.height - actorH;
  const canGoUp = pet.y > actorH + 30;
  const canGoDown = pet.y < floorY - 30;
  let dir: 1 | -1;
  if (preferDir !== null) {
    dir = preferDir;
  } else if (canGoUp && canGoDown) {
    dir = Math.random() < 0.52 ? -1 : 1;
  } else {
    dir = canGoUp ? -1 : 1;
  }

  let borderX = explicitBorderX;
  if (borderX === null) {
    if (pet.anchorEl) {
      const r = pet.anchorEl.getBoundingClientRect();
      borderX = edgeSide === "left" ? r.left - sRect.left : r.right - sRect.left;
    } else {
      borderX = edgeSide === "left" ? pet.x : pet.x + actorW;
    }
  }

  const handReach = Math.round(8 * (actorW / ACTOR_W));
  pet.climbWallX =
    edgeSide === "left"
      ? Math.max(0, borderX - actorW / 2 + handReach)
      : Math.min(sRect.width - actorW, borderX - actorW / 2 - handReach);
  pet.climbDir = dir;
  pet.surface = edgeSide === "left" ? "wall-left" : "wall-right";
  pet.anchorEl = null;
  pet.wantClimbEdge = null;
  pet.transFromX = pet.x;
  pet.transFromY = pet.y;
  pet.transToX = pet.climbWallX;
  pet.transToY = pet.y;
  pet.transDuration = 0.34;
  pet.transArc = 0;
  pet.transNextState = "climb";
  setState(pet, "mount_wall");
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

function enterCooldownIdle(pet: CompanionEntity, fromState: CompanionState): void {
  pet.lastMotion = fromState;
  setState(pet, "idle", { nextDecision: 0.75 + Math.random() * 1.1 });
}

function pickNextBehaviorFromStill(
  pet: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
): void {
  if (pet.state !== "idle") {
    enterCooldownIdle(pet, pet.state);
    return;
  }
  const allPool = [
    { id: "walk", w: 22 },
    { id: "climb_route", w: 14 },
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
  const bounds = getHorizontalBounds(pet, surfaces.sRect, actorW, 16);
  const pool = allPool.filter((item) => {
    if (item.id === pet.lastMotion) return false;
    if (behavior === "calm" && (item.id === "climb_route" || item.id === "jump")) return false;
    // Prevent dangling-leg sits from clipping into the viewport floor.
    if (pet.surface === "floor" && (item.id === "sit_2" || item.id === "snooze_2")) return false;
    if (bounds.narrow && (item.id === "sneak" || item.id === "crawl")) return false;
    return true;
  });

  const total = pool.reduce((sum, item) => sum + item.w, 0);
  let r = Math.random() * total;
  let choice = pool[0].id;
  for (const item of pool) {
    r -= item.w;
    if (r <= 0) {
      choice = item.id;
      break;
    }
  }
  pet.lastMotion = choice;
  if (choice === "walk") {
    pet.wantClimbEdge = null;
    pet.facing = Math.random() < 0.5 ? 1 : -1;
    setState(pet, "walk");
  } else if (choice === "climb_route") {
    walkToEdgeAndClimb(pet, surfaces, actorW);
  } else if (choice === "mine") {
    pickMineTarget(pet, surfaces, actorW, actorH);
    setState(pet, "mine");
  } else if (choice === "sneak" || choice === "crawl") {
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
  const floorY = Math.max(0, sRect.height - actorH);
  pet.stateTime += dt;

  if (opts.reducedMotion) {
    pet.anchorEl = null;
    pet.wantClimbEdge = null;
    pet.surface = "floor";
    pet.x = Math.max(12, sRect.width - actorW - 20);
    pet.y = floorY;
    pet.springX = 0;
    pet.springY = 0;
    pet.springVx = 0;
    pet.springVy = 0;
    pet.resistTension = 0;
    if (pet.state !== "idle") setState(pet, "idle");
    return HIDDEN_TETHER;
  }

  if (pet.anchorEl && isAnchoredState(pet.state)) {
    if (!pet.anchorEl.isConnected) {
      detachToFall(pet, 0, 0);
      return HIDDEN_TETHER;
    }
    const r = pet.anchorEl.getBoundingClientRect();
    if (pet.surface === "row") {
      const clip = getScrollClipForElement(pet.anchorEl);
      if (clip && (r.top < clip.top || r.top > clip.bottom)) {
        detachToFall(pet, pet.facing * 25, 0);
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
    if (pet.state !== "fall" && pet.state !== "land") {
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
    if (pet.state === "mantle" && pet.transNextAnchor && pet.transNextAnchor.isConnected) {
      targetY = pet.transNextAnchor.getBoundingClientRect().top - sRect.top - actorH;
    }
    pet.x = lerp(pet.transFromX, pet.transToX, ease);
    pet.y = lerp(pet.transFromY, targetY, ease) - Math.sin(t * Math.PI) * pet.transArc;

    if (t >= 1) {
      pet.x = pet.transToX;
      pet.y = targetY;
      if (pet.state === "mount_wall") {
        setState(pet, "climb");
      } else {
        pet.anchorEl = pet.transNextAnchor;
        pet.surface = pet.transNextSurface;
        pet.facing = pet.transNextFacing;
        enterCooldownIdle(pet, "climb");
      }
    }
    return HIDDEN_TETHER;
  }

  if (pet.state === "walk") {
    const rampIn = Math.min(1, pet.stateTime / 0.28);
    const remaining = Math.max(0, pet.nextDecision - pet.stateTime);
    const rampOut = pet.wantClimbEdge ? 1 : Math.min(1, remaining / 0.28);
    const speedRatio = Math.min(rampIn, rampOut);
    const speed = 54 * speedRatio;
    const bounds = getHorizontalBounds(pet, sRect, actorW, 2);

    if (bounds.narrow) {
      pet.x = bounds.minX;
      pet.animTime += dt * 0.25;
      if (pet.stateTime > pet.nextDecision) {
        enterCooldownIdle(pet, "walk");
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
        const sitState: CompanionState = pet.surface === "floor" ? "sit_1" : "sit_2";
        setState(pet, Math.random() < 0.5 ? "idle" : sitState);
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
      enterCooldownIdle(pet, "walk");
    }
  } else if (pet.state === "sneak") {
    const rampIn = Math.min(1, pet.stateTime / 0.25);
    const remaining = Math.max(0, pet.nextDecision - pet.stateTime);
    const rampOut = Math.min(1, remaining / 0.25);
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
      enterCooldownIdle(pet, "sneak");
    }
  } else if (pet.state === "crawl") {
    const inchFactor = 0.7 + 0.3 * Math.sin(pet.stateTime * 9);
    const inch = 18 * inchFactor;
    const bounds = getHorizontalBounds(pet, sRect, actorW, 2);

    if (bounds.narrow) {
      pet.x = bounds.minX;
      pet.animTime += dt * 0.25;
    } else {
      pet.x += pet.facing * inch * dt;
      pet.animTime += dt * inchFactor;
      if (pet.x <= bounds.minX || pet.x >= bounds.maxX) {
        pet.x = clamp(pet.x, bounds.minX, bounds.maxX);
        pet.facing = pet.facing === 1 ? -1 : 1;
      }
    }
    if (pet.stateTime > pet.nextDecision) {
      enterCooldownIdle(pet, "crawl");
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
        setState(pet, "idle");
        return HIDDEN_TETHER;
      }
    }
    if (pet.stateTime > pet.nextDecision) {
      pickNextBehaviorFromStill(pet, surfaces, behavior, actorW, actorH);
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

    if (pet.y <= actorH + 8) {
      pet.y = actorH + 8;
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
      for (const l of ledges) {
        if (
          footCenterX >= l.left + 6 &&
          footCenterX <= l.right - 6 &&
          prevBottom <= l.top + 12 &&
          currBottom >= l.top
        ) {
          pet.y = l.top - actorH;
          pet.vx = 0;
          pet.vy = 0;
          pet.anchorEl = l.el;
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
      pet.surface = "floor";
      setState(pet, "land");
    }
  } else if (pet.state === "land") {
    if (pet.stateTime > pet.nextDecision) {
      if (behavior === "still") {
        setState(pet, "idle");
      } else {
        const r = Math.random();
        if (r < 0.45) setState(pet, "idle");
        else if (r < 0.78) setState(pet, "walk");
        else setState(pet, pet.surface === "floor" ? "sit_1" : "sit_2");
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
    pet.transitionElapsed += dt;
    if (pet.transitionElapsed < pet.transitionDuration) {
      const e = smoothstep(pet.transitionElapsed / Math.max(0.001, pet.transitionDuration));
      const from = pet.transitionFromPose;
      for (const k of keys) {
        pet.pose[k] = lerp(from[k], target[k], e);
      }
      return;
    }
    pet.transitionFromPose = null;
  }

  const headAlpha = 1 - Math.exp(-12 * dt);
  const yawAlpha = 1 - Math.exp(-14 * dt);
  const smoothHead = LOOK_AT_CURSOR_STATES.has(pet.state);
  const smoothYaw = !SNAPPY_STATES.has(pet.state);
  for (const k of keys) {
    if (smoothHead && (k === "headRx" || k === "headRy")) {
      pet.pose[k] = lerp(pet.pose[k], target[k], headAlpha);
    } else if (smoothYaw && k === "bodyRy" && Math.abs(target.bodyRy - pet.pose.bodyRy) > 0.05) {
      pet.pose.bodyRy = lerp(pet.pose.bodyRy, target.bodyRy, yawAlpha);
    } else {
      pet.pose[k] = target[k];
    }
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

export function computePropRenderState(pet: CompanionEntity): PropRenderState {
  const base: PropRenderState = {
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
    const inP = smoothstep(t / 0.25);
    const outP = smoothstep((end - t) / 0.25);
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
    const inP = smoothstep(t / 0.28);
    const outP = smoothstep((end - t) / 0.28);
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
