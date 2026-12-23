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
  | "walk"
  | "sit"
  | "sleep"
  | "wave"
  | "sneak"
  | "mount_wall"
  | "climb"
  | "mantle"
  | "resist_drag"
  | "dragged"
  | "fall"
  | "land";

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

export interface WallSurface {
  el: AnchorHandle;
  side: "wall-left" | "wall-right";
  x: number;
  edgeX: number;
  top: number;
  bottom: number;
}

export interface SurfaceSnapshot {
  sRect: RectLike;
  ledges: LedgeSurface[];
  walls: WallSurface[];
  sidebarEdgeX: number | null;
  getScrollClipForElement: (el: AnchorHandle) => { top: number; bottom: number } | null;
}

export interface CompanionPose {
  bodyRy: number;
  bodyRx: number;
  bodyRz: number;
  bobY: number;
  scaleY: number;
  headRx: number;
  headRy: number;
  headY: number;
  headZ: number;
  torsoRx: number;
  torsoY: number;
  lArmRx: number;
  rArmRx: number;
  lArmRz: number;
  rArmRz: number;
  armY: number;
  lLegRx: number;
  rLegRx: number;
  lShinRx: number;
  rShinRx: number;
}

export interface CompanionEntity {
  state: CompanionState;
  stateTime: number;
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
  lastPointerX: number;
  lastPointerY: number;
  lastMotion: string;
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
    lastPointerX: 0,
    lastPointerY: 0,
    lastMotion: "idle",
    pose: {
      bodyRy: 24,
      bodyRx: 0,
      bodyRz: 0,
      bobY: 0,
      scaleY: 1,
      headRx: 0,
      headRy: 0,
      headY: 0,
      headZ: 0,
      torsoRx: 0,
      torsoY: 0,
      lArmRx: 0,
      rArmRx: 0,
      lArmRz: 0,
      rArmRz: 0,
      armY: 0,
      lLegRx: 0,
      rLegRx: 0,
      lShinRx: 0,
      rShinRx: 0,
    },
  };
}

export function setState(
  pet: CompanionEntity,
  next: CompanionState,
  extra?: Partial<CompanionEntity>,
): void {
  pet.state = next;
  pet.stateTime = 0;
  if (extra) {
    Object.assign(pet, extra);
  }
  if (next === "walk") {
    pet.nextDecision = 1.6 + Math.random() * 2.8;
  } else if (next === "idle") {
    pet.nextDecision = extra?.nextDecision ?? 1.4 + Math.random() * 2.8;
  } else if (next === "sit") {
    pet.nextDecision = 2.8 + Math.random() * 4.2;
  } else if (next === "sleep") {
    pet.nextDecision = 4.5 + Math.random() * 4.5;
  } else if (next === "wave") {
    pet.nextDecision = 1.6 + Math.random() * 0.8;
  } else if (next === "sneak") {
    pet.nextDecision = 1.5 + Math.random() * 0.9;
  } else if (next === "climb") {
    pet.nextDecision = 1.6 + Math.random() * 2.6;
  } else if (next === "mount_wall" || next === "mantle") {
    pet.nextDecision = pet.transDuration;
  } else if (next === "land") {
    pet.nextDecision = 0.28;
  }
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
): void {
  if (pet.state !== "idle") {
    enterCooldownIdle(pet, pet.state);
    return;
  }
  const allPool = [
    { id: "walk", w: 34 },
    { id: "climb_route", w: 26 },
    { id: "sit", w: 15 },
    { id: "wave", w: 10 },
    { id: "sneak", w: 9 },
    { id: "sleep", w: 8 },
  ];
  const pool = allPool.filter(
    (item) => item.id !== pet.lastMotion && (behavior !== "calm" || item.id !== "climb_route"),
  );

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

  const anchoredStates: CompanionState[] = ["walk", "idle", "sit", "sleep", "wave", "sneak"];
  if (pet.anchorEl && anchoredStates.includes(pet.state)) {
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
  } else if (pet.surface === "floor" && anchoredStates.includes(pet.state)) {
    pet.y = floorY;
  }

  if (
    pet.state !== "resist_drag" &&
    (Math.abs(pet.springX) > 0.05 || Math.abs(pet.springY) > 0.05)
  ) {
    pet.springVx += (-pet.springX * 180 - pet.springVx * 18) * dt;
    pet.springVy += (-pet.springY * 180 - pet.springVy * 18) * dt;
    pet.springX += pet.springVx * dt;
    pet.springY += pet.springVy * dt;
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
    const speed = 54 * Math.min(rampIn, rampOut);
    pet.x += pet.facing * speed * dt;

    let minX = 4;
    let maxX = sRect.width - actorW - 4;
    if (pet.anchorEl) {
      const r = pet.anchorEl.getBoundingClientRect();
      minX = r.left - sRect.left + 2;
      maxX = r.right - sRect.left - actorW - 2;
    }

    if (pet.x <= minX || pet.x >= maxX) {
      const hitSide: "left" | "right" = pet.x <= minX ? "left" : "right";
      pet.x = Math.max(minX, Math.min(maxX, pet.x));

      if (behavior === "active" && (pet.wantClimbEdge === hitSide || Math.random() < 0.55)) {
        startClimbFromCurrentEdge(pet, surfaces, hitSide, null, null, actorW, actorH);
        return HIDDEN_TETHER;
      }
      pet.wantClimbEdge = null;
      pet.facing = pet.facing === 1 ? -1 : 1;
      if (Math.random() < 0.4) {
        setState(pet, Math.random() < 0.5 ? "idle" : "sit");
        return HIDDEN_TETHER;
      }
    }

    if (
      behavior === "active" &&
      !pet.anchorEl &&
      sidebarEdgeX !== null &&
      Math.abs(pet.x + actorW / 2 - Math.round(8 * (actorW / ACTOR_W)) - sidebarEdgeX) < 10
    ) {
      if (pet.wantClimbEdge || Math.random() < 0.06) {
        startClimbFromCurrentEdge(pet, surfaces, "left", -1, sidebarEdgeX, actorW, actorH);
        return HIDDEN_TETHER;
      }
    }

    if (!pet.wantClimbEdge && pet.stateTime > pet.nextDecision) {
      enterCooldownIdle(pet, "walk");
    }
  } else if (["idle", "sit", "sleep", "wave", "sneak"].includes(pet.state)) {
    if (pet.state === "sleep" && lookAtCursor) {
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
      pickNextBehaviorFromStill(pet, surfaces, behavior, actorW);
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
        if (crossed && (pet.stateTime > pet.nextDecision * 0.55 || Math.random() < 0.45)) {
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
    pet.vx *= 0.992;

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
        else setState(pet, "sit");
      }
    }
  }

  return HIDDEN_TETHER;
}

export function computeTargetPose(
  pet: CompanionEntity,
  clips: AnimationPackMap,
  opts?: { lookAtCursor?: boolean; actorW?: number; actorH?: number },
): CompanionPose {
  const clip = clips[pet.state] ?? clips[`animation.player.${pet.state}`] ?? clips.idle ?? null;

  const sampleT = clip
    ? clip.loop
      ? pet.stateTime % clip.length
      : Math.min(clip.length, pet.stateTime)
    : 0;

  const target: CompanionPose = {
    bodyRy: pet.facing === 1 ? 54 : -54,
    bodyRx: 0,
    bodyRz: 0,
    bobY: 0,
    scaleY: 1,
    headRx: 0,
    headRy: 0,
    headY: 0,
    headZ: 0,
    torsoRx: 0,
    torsoY: 0,
    lArmRx: 0,
    rArmRx: 0,
    lArmRz: 0,
    rArmRz: 0,
    armY: 0,
    lLegRx: 0,
    rLegRx: 0,
    lShinRx: 0,
    rShinRx: 0,
  };

  if (pet.state === "idle") target.bodyRy = pet.facing === 1 ? 24 : -24;
  else if (pet.state === "sit") target.bodyRy = pet.facing === 1 ? 20 : -20;
  else if (pet.state === "sleep") target.bodyRy = pet.facing === 1 ? 14 : -14;
  else if (pet.state === "wave") target.bodyRy = 0;
  else if (pet.state === "sneak") target.bodyRy = 34 * pet.facing;
  else if (pet.state === "mount_wall" || pet.state === "climb")
    target.bodyRy = pet.surface === "wall-left" ? -84 : 84;
  else if (pet.state === "mantle") target.bodyRy = pet.transNextFacing === 1 ? 32 : -32;
  else if (pet.state === "resist_drag") {
    const pullDx = pet.pointerX - pet.dragStartX;
    target.bodyRy = pet.surface.startsWith("wall")
      ? pet.surface === "wall-left"
        ? -84
        : 84
      : pullDx >= 0
        ? -36
        : 36;
    target.bodyRz = Math.max(-18, Math.min(18, -pullDx * 0.22));
  } else if (pet.state === "dragged") {
    target.bodyRy = 18;
    target.bodyRz = Math.max(-24, Math.min(24, -pet.dragVx * 0.05));
  }

  if (clip?.bones) {
    const rPos = sampleChannel(clip.bones.root?.position, sampleT);
    const rRot = sampleChannel(clip.bones.root?.rotation, sampleT);
    if (rPos) target.bobY += rPos[1];
    if (rRot) {
      target.bodyRx += rRot[0];
      target.bodyRz += rRot[2];
    }

    const hRot = sampleChannel(clip.bones.head?.rotation, sampleT);
    const hPos = sampleChannel(clip.bones.head?.position, sampleT);
    if (hRot) {
      target.headRx = hRot[0];
      target.headRy = hRot[1];
    }
    if (hPos) {
      target.headY = hPos[1];
      target.headZ = hPos[2];
    }

    const tRot = sampleChannel(clip.bones.torso?.rotation, sampleT);
    const tPos = sampleChannel(clip.bones.torso?.position, sampleT);
    if (tRot) target.torsoRx = tRot[0];
    if (tPos) target.torsoY = tPos[1];

    const laRot = sampleChannel(clip.bones.leftArm?.rotation, sampleT);
    const laPos = sampleChannel(clip.bones.leftArm?.position, sampleT);
    if (laRot) {
      target.lArmRx = laRot[0];
      target.lArmRz = laRot[2];
    }
    if (laPos) target.armY = laPos[1];

    const raRot = sampleChannel(clip.bones.rightArm?.rotation, sampleT);
    const raPos = sampleChannel(clip.bones.rightArm?.position, sampleT);
    if (raRot) {
      target.rArmRx = raRot[0];
      target.rArmRz = raRot[2];
    }
    if (raPos && !laPos) target.armY = raPos[1];

    const llRot = sampleChannel(clip.bones.leftLeg?.rotation, sampleT);
    const rlRot = sampleChannel(clip.bones.rightLeg?.rotation, sampleT);
    if (llRot) target.lLegRx = llRot[0];
    if (rlRot) target.rLegRx = rlRot[0];

    const lbRot = sampleChannel(clip.bones.leftLegBend?.rotation, sampleT);
    const rbRot = sampleChannel(clip.bones.rightLegBend?.rotation, sampleT);
    if (lbRot) target.lShinRx = lbRot[0];
    if (rbRot) target.rShinRx = rbRot[0];
  }

  const lookAtCursor = opts?.lookAtCursor ?? true;
  if (lookAtCursor) {
    const actorW = opts?.actorW ?? ACTOR_W;
    const actorH = opts?.actorH ?? ACTOR_H;
    const cx = pet.x + actorW / 2;
    const cy = pet.y + Math.round(14 * (actorH / ACTOR_H));
    const distCursor = Math.hypot(pet.hoverX - cx, pet.hoverY - cy);
    if (distCursor < 220 && (pet.state === "idle" || pet.state === "sit")) {
      target.headRy = Math.max(-32, Math.min(32, (pet.hoverX - cx) * 0.2));
      target.headRx = Math.max(-16, Math.min(16, -(pet.hoverY - cy) * 0.1));
    }
  }

  return target;
}

export function blendPose(pet: CompanionEntity, target: CompanionPose, dt: number): void {
  const snappy = pet.state === "resist_drag" || pet.state === "dragged" || pet.state === "fall";
  const blend = Math.min(1, dt * (snappy ? 12 : 5.5));
  const keys = Object.keys(target) as Array<keyof CompanionPose>;
  for (const k of keys) {
    pet.pose[k] = lerp(pet.pose[k], target[k], blend);
  }
}

export function getEmoteText(pet: CompanionEntity, timeSec: number): string {
  if (pet.state === "sleep") {
    const zPhase = Math.floor(timeSec * 1.8) % 3;
    return zPhase === 0 ? "z" : zPhase === 1 ? "zZ" : "zZz";
  }
  if (pet.state === "wave") {
    return "hi!";
  }
  return "";
}
