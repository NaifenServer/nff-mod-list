import type { CompanionBehavior } from "../../../domain/userSettings.js";
import type { AnimationPackMap } from "../assets/animation.js";
import {
  findMidClimbDownTarget,
  findMidClimbUpTarget,
  getNextBehaviorCandidates,
  pickMineTarget,
  pushRecentBehavior,
  resolveCompletedBehaviorId,
} from "./behavior.js";
import {
  blendPose,
  computeActivePropRenderState,
  computePropRenderState,
  computeTargetPose,
  getEmoteDescriptor,
  resetPoseTransition,
} from "./pose.js";
import {
  ACTOR_H,
  ACTOR_W,
  type AnchorHandle,
  type BehaviorId,
  type CompanionEntity,
  type CompanionFrameResult,
  type CompanionSimulation,
  type CompanionState,
  type CompanionStepOptions,
  clamp,
  createZeroPose,
  DOZING_BEHAVIORS,
  GRAVITY,
  getGrabHandOffsetY,
  getHorizontalBounds,
  HIDDEN_TETHER,
  isAirborneState,
  isAnchoredState,
  isDozingState,
  isMovingState,
  type LedgeSurface,
  lerp,
  MIN_CLIMB_Y,
  MOVEMENT_BEHAVIORS,
  REACTIVE_STATES,
  type RectLike,
  STATIONARY_STILL_STATES,
  type SurfaceSnapshot,
  smoothstep,
  type TetherRenderState,
  type VerticalClimbTarget,
} from "./types.js";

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

function createInitialCompanion(x = 310, y = 120): CompanionEntity {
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

function setState(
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

function resetAnchorTracking(companion: CompanionEntity): void {
  companion.anchorTracking.trackedEl = null;
  companion.anchorTracking.lastTop = null;
  companion.anchorTracking.scrollMoveAccum = 0;
}

function trackAnchorElement(companion: CompanionEntity, el: AnchorHandle | null): void {
  companion.anchorTracking.trackedEl = el;
  companion.anchorTracking.lastTop = el?.isConnected ? el.getBoundingClientRect().top : null;
  companion.anchorTracking.scrollMoveAccum = 0;
}

function detachToFall(companion: CompanionEntity, vx = 0, vy = -25): void {
  companion.anchorEl = null;
  resetAnchorTracking(companion);
  companion.ignoreLandingEl = null;
  companion.wantClimbEdge = null;
  companion.surface = "air";
  companion.vx = vx;
  companion.vy = vy;
  setState(companion, "fall");
}

function syncAnchoredSurface(
  companion: CompanionEntity,
  opts: {
    anchor: AnchorHandle | null;
    surfaces: SurfaceSnapshot;
    scrollReact: boolean;
    dt: number;
    accumulateScroll: boolean;
    disconnectDetachVx: number;
  },
): RectLike | null {
  const { anchor, surfaces, scrollReact, dt, accumulateScroll, disconnectDetachVx } = opts;
  if (!anchor?.isConnected) {
    detachToFall(companion, disconnectDetachVx, 0);
    return null;
  }
  const r = anchor.getBoundingClientRect();
  const clip = surfaces.getScrollClipForElement(anchor);
  const tracking = companion.anchorTracking;
  if (tracking.trackedEl !== anchor) {
    tracking.trackedEl = anchor;
    tracking.lastTop = r.top;
    tracking.scrollMoveAccum = 0;
  }
  const platformDy = tracking.lastTop !== null ? r.top - tracking.lastTop : 0;
  tracking.lastTop = r.top;

  if (clip && (r.top < clip.top - 4 || r.top > clip.bottom + 4)) {
    detachToFall(companion, companion.facing * 16, 0);
    return null;
  }

  if (scrollReact && clip !== null) {
    if (accumulateScroll) {
      tracking.scrollMoveAccum =
        Math.abs(platformDy) >= 0.5
          ? tracking.scrollMoveAccum + Math.abs(platformDy)
          : Math.max(0, tracking.scrollMoveAccum - 42 * dt);
    }
    if (Math.abs(platformDy) >= 8 || (accumulateScroll && tracking.scrollMoveAccum >= 14)) {
      detachToFall(companion, companion.facing * 16, 0);
      return null;
    }
  }

  return r;
}

function startMidClimbUp(
  companion: CompanionEntity,
  target: LedgeSurface,
  surfaces: SurfaceSnapshot,
  actorW: number,
  actorH: number,
): void {
  const grabHandY = getGrabHandOffsetY(actorH);
  const floorY = Math.max(0, surfaces.sRect.height - actorH);
  companion.anchorEl = target.el;
  trackAnchorElement(companion, target.el);
  companion.surface = target.kind;
  companion.wantClimbEdge = null;
  companion.grabHand = companion.facing === 1 ? "right" : "left";
  const trans = companion.moveTransition;
  trans.fromX = companion.x;
  trans.fromY = companion.y;
  trans.toX = clamp(
    companion.x,
    target.left + 8,
    Math.max(target.left + 8, target.right - actorW - 8),
  );
  trans.toY = clamp(target.top - grabHandY, 0, floorY);
  trans.duration = clamp(0.18 + Math.abs(trans.toY - trans.fromY) / 260, 0.2, 0.36);
  companion.grabSwingAngle = 0;
  companion.grabSwingVel = (companion.grabHand === "right" ? 1 : -1) * 95;
  setState(companion, "edge_grab", { nextDecision: trans.duration + 0.26 });
}

function startMidClimbDown(
  companion: CompanionEntity,
  target: VerticalClimbTarget,
  surfaces: SurfaceSnapshot,
  actorW: number,
  actorH: number,
): void {
  if (!companion.anchorEl?.isConnected) return;
  const grabHandY = getGrabHandOffsetY(actorH);
  const floorY = Math.max(0, surfaces.sRect.height - actorH);
  const upperTop = companion.anchorEl.getBoundingClientRect().top - surfaces.sRect.top;
  companion.wantClimbEdge = null;
  companion.anchorTracking.scrollMoveAccum = 0;
  companion.grabHand = companion.facing === 1 ? "right" : "left";
  const trans = companion.moveTransition;
  trans.fromX = companion.x;
  trans.fromY = companion.y;
  trans.toX = clamp(
    companion.x,
    target.left + 8,
    Math.max(target.left + 8, target.right - actorW - 8),
  );
  const maxBraceY = upperTop - grabHandY;
  const targetStandY = target.top - actorH;
  trans.toY = clamp(Math.min(targetStandY, maxBraceY), 0, floorY);
  trans.duration = clamp(0.38 + Math.abs(trans.toY - trans.fromY) / 220, 0.42, 0.62);
  trans.nextAnchor = target.el;
  trans.nextSurface = target.kind;
  trans.nextFacing = companion.grabHand === "right" ? 1 : -1;
  setState(companion, "climb_down");
}

function startDirectionalJump(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  direction: "up" | "down" | "auto",
  actorW: number,
  actorH: number,
): void {
  const scale = actorH / ACTOR_H;
  const currBottom = companion.y + actorH;
  const companionCenterX = companion.x + actorW / 2;
  const minUpDh = 28 * scale;
  const maxUpDh = 135 * scale;
  const maxApex = Math.max(24, companion.y - 4);

  let upTarget: LedgeSurface | null = null;
  let bestUpDh = Number.POSITIVE_INFINITY;
  for (const l of surfaces.ledges) {
    if (l.el === companion.anchorEl) continue;
    if (companionCenterX < l.left + 12 || companionCenterX > l.right - 12) continue;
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
  if (companion.surface !== "floor") {
    const minDownTop = currBottom + 28 * scale;
    let bestDownTop = Number.POSITIVE_INFINITY;
    for (const l of surfaces.ledges) {
      if (l.el === companion.anchorEl) continue;
      if (companionCenterX < l.left + 12 || companionCenterX > l.right - 12) continue;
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
    const targetLandX = clamp(companion.x + companion.facing * 24, minLandX, maxLandX);
    const vx = clamp((targetLandX - companion.x) / Math.max(0.25, flightTime * 0.72), -110, 110);
    if (Math.abs(vx) > 2) companion.facing = vx >= 0 ? 1 : -1;
    setState(companion, "jump", { vx, vy, ignoreLandingEl: null });
    return;
  }

  if (mode === "down" && downTarget) {
    const prevAnchor = companion.anchorEl;
    if (companion.x < 48) companion.facing = 1;
    else if (companion.x > surfaces.sRect.width - actorW - 48) companion.facing = -1;
    setState(companion, "jump", {
      vx: companion.facing * 45,
      vy: -175,
      ignoreLandingEl: prevAnchor,
    });
    return;
  }

  if (companion.x < 48) companion.facing = 1;
  else if (companion.x > surfaces.sRect.width - actorW - 48) companion.facing = -1;
  setState(companion, "jump", { vx: companion.facing * 50, vy: -275, ignoreLandingEl: null });
}

function startClimbFromCurrentEdge(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  edgeSide: "left" | "right",
  preferDir: 1 | -1 | null,
  explicitBorderX: number | null,
  actorW: number,
  actorH: number,
): void {
  const { sRect } = surfaces;
  const floorY = Math.max(0, sRect.height - actorH);
  const sourceAnchor = companion.anchorEl;
  const sourceSurface = companion.surface;
  const anchorRect = sourceAnchor?.isConnected ? sourceAnchor.getBoundingClientRect() : null;

  let borderX = explicitBorderX;
  if (borderX === null) {
    if (anchorRect) {
      borderX = edgeSide === "left" ? anchorRect.left - sRect.left : anchorRect.right - sRect.left;
    } else {
      borderX = edgeSide === "left" ? companion.x : companion.x + actorW;
    }
  }
  borderX = clamp(borderX, 0, sRect.width);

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

  const canGoUp = hasWallAbove && companion.y > MIN_CLIMB_Y + 30;
  const canGoDown = companion.y < floorY - 30;
  let dir: 1 | -1;
  if (preferDir !== null) {
    dir = preferDir;
  } else if (canGoUp && canGoDown) {
    dir = Math.random() < 0.52 ? -1 : 1;
  } else {
    dir = canGoUp ? -1 : 1;
  }

  const handReach = Math.round(8 * (actorW / ACTOR_W));
  const maxWallX = Math.max(0, sRect.width - actorW);
  companion.climbWallX =
    edgeSide === "left"
      ? clamp(borderX - actorW / 2 + handReach, 0, maxWallX)
      : clamp(borderX - actorW / 2 - handReach, 0, maxWallX);
  companion.climbDir = dir;
  companion.surface = edgeSide === "left" ? "wall-left" : "wall-right";
  companion.anchorEl = null;
  resetAnchorTracking(companion);
  companion.wantClimbEdge = null;
  const trans = companion.moveTransition;
  trans.fromX = companion.x;
  trans.fromY = companion.y;
  trans.toX = companion.climbWallX;
  const descendingOffLedge = sourceSurface === "ledge" && anchorRect !== null && dir === 1;
  trans.toY = descendingOffLedge
    ? Math.min(
        floorY,
        Math.max(companion.y, anchorRect.top - sRect.top - Math.round(actorH * 0.24)),
      )
    : companion.y;
  trans.duration = descendingOffLedge ? 0.42 : 0.34;
  trans.arc = descendingOffLedge ? 6 : 0;
  trans.nextState = "climb";
  setState(companion, "mount_wall", {
    lastMantleEl: sourceSurface === "ledge" ? sourceAnchor : null,
  });
}

function walkToEdgeAndClimb(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW: number,
): void {
  if (companion.state === "climb") {
    companion.climbDir = companion.climbDir === 1 ? -1 : 1;
    companion.stateTime = 0;
    return;
  }
  if (companion.state === "fall" || companion.state === "dragged") return;

  const { sRect } = surfaces;
  const { minX, maxX } = getHorizontalBounds(companion, sRect, actorW, 4);
  const distLeft = Math.abs(companion.x - minX);
  const distRight = Math.abs(maxX - companion.x);
  const goLeft = distLeft < distRight;
  companion.facing = goLeft ? -1 : 1;
  companion.wantClimbEdge = goLeft ? "left" : "right";
  setState(companion, "walk");
}

function pickNextBehavior(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  excludeIds?: readonly BehaviorId[],
  hovered = false,
  lookAtCursor = true,
): void {
  const effectiveExclude = hovered
    ? [...(excludeIds ?? []), ...MOVEMENT_BEHAVIORS, ...(lookAtCursor ? DOZING_BEHAVIORS : [])]
    : excludeIds;
  const candidates = getNextBehaviorCandidates(
    companion,
    surfaces,
    behavior,
    actorW,
    actorH,
    effectiveExclude,
  );
  const total = candidates.reduce((sum, item) => sum + item.weight, 0);
  let r = Math.random() * total;
  let choice: BehaviorId = candidates[0].id;
  for (const item of candidates) {
    r -= item.weight;
    if (r <= 0) {
      choice = item.id;
      break;
    }
  }
  pushRecentBehavior(companion, resolveCompletedBehaviorId(companion));
  companion.lastMotion = choice;
  if (choice === "walk") {
    companion.wantClimbEdge = null;
    companion.facing = Math.random() < 0.5 ? 1 : -1;
    setState(companion, "walk");
  } else if (choice === "climb_route") {
    walkToEdgeAndClimb(companion, surfaces, actorW);
  } else if (choice === "mid_climb") {
    const upTarget = findMidClimbUpTarget(companion, surfaces, actorW, actorH);
    const downTarget = findMidClimbDownTarget(companion, surfaces, actorW, actorH);
    if (upTarget && downTarget) {
      if (Math.random() < 0.5) startMidClimbUp(companion, upTarget, surfaces, actorW, actorH);
      else startMidClimbDown(companion, downTarget, surfaces, actorW, actorH);
    } else if (upTarget) {
      startMidClimbUp(companion, upTarget, surfaces, actorW, actorH);
    } else if (downTarget) {
      startMidClimbDown(companion, downTarget, surfaces, actorW, actorH);
    } else {
      setState(companion, "idle");
    }
  } else if (choice === "mine") {
    pickMineTarget(companion, surfaces, actorW, actorH, !hovered);
    setState(companion, "mine");
  } else if (choice === "jump") {
    startDirectionalJump(companion, surfaces, "auto", actorW, actorH);
  } else if (choice === "sneak" || choice === "crawl") {
    const bounds = getHorizontalBounds(companion, surfaces.sRect, actorW, 16);
    if (companion.x > bounds.minX && companion.x < bounds.maxX) {
      companion.facing = Math.random() < 0.5 ? 1 : -1;
    } else {
      companion.facing = companion.x <= bounds.minX ? 1 : -1;
    }
    setState(companion, choice);
  } else {
    setState(companion, choice);
  }
}

function applyStillBehaviorGuard(companion: CompanionEntity): boolean {
  if (
    companion.state !== "fall" &&
    companion.state !== "jump" &&
    companion.state !== "land" &&
    companion.state !== "edge_grab" &&
    companion.state !== "climb_down" &&
    companion.state !== "mantle"
  ) {
    companion.wantClimbEdge = null;
    if (companion.surface.startsWith("wall")) {
      detachToFall(companion, 0, 0);
      return true;
    }
    if (companion.state !== "idle") {
      setState(companion, "idle");
    }
    return true;
  }
  return false;
}

function updateDragSpring(companion: CompanionEntity, dt: number): void {
  const drag = companion.drag;
  if (companion.state !== "resist_drag") {
    if (
      Math.abs(drag.springX) > 0.05 ||
      Math.abs(drag.springY) > 0.05 ||
      Math.abs(drag.springVx) > 0.5 ||
      Math.abs(drag.springVy) > 0.5
    ) {
      drag.springVx += (-drag.springX * 180 - drag.springVx * 18) * dt;
      drag.springVy += (-drag.springY * 180 - drag.springVy * 18) * dt;
      drag.springX += drag.springVx * dt;
      drag.springY += drag.springVy * dt;
    } else {
      drag.springX = 0;
      drag.springY = 0;
      drag.springVx = 0;
      drag.springVy = 0;
    }
  }
}

function stepResistDrag(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
): TetherRenderState {
  const drag = companion.drag;
  const dx = drag.pointerX - drag.startX;
  const dy = drag.pointerY - drag.startY;
  const dist = Math.hypot(dx, dy);

  if (dist > 14) {
    drag.resistTime += dt;
    const pullRatio = Math.min(1, (dist - 14) / 76);
    const timeRatio = Math.min(1, drag.resistTime / 0.72);
    drag.resistTension = Math.min(1, Math.max(pullRatio, timeRatio * 0.85));
  } else {
    drag.resistTime = Math.max(0, drag.resistTime - dt * 2);
    drag.resistTension = Math.max(0, drag.resistTension - dt * 3);
  }

  const maxSlip = 14 + drag.resistTension * 10;
  const targetX = dist > 1 ? Math.max(-maxSlip, Math.min(maxSlip, dx * 0.24)) : 0;
  const targetY = dist > 1 ? Math.max(-maxSlip * 0.75, Math.min(maxSlip * 0.5, dy * 0.2)) : 0;

  const stiffness = 210;
  const damping = 18;
  drag.springVx += ((targetX - drag.springX) * stiffness - drag.springVx * damping) * dt;
  drag.springVy += ((targetY - drag.springY) * stiffness - drag.springVy * damping) * dt;
  drag.springX += drag.springVx * dt;
  drag.springY += drag.springVy * dt;

  const anchorY = companion.surface.startsWith("wall") ? drag.startY : companion.y + actorH - 4;

  if (drag.resistTension >= 1 || dist > 92) {
    companion.x = companion.x + drag.springX;
    companion.y = companion.y + drag.springY;
    drag.springX = 0;
    drag.springY = 0;
    drag.springVx = 0;
    drag.springVy = 0;
    drag.vx = (drag.pointerX - (companion.x + actorW / 2)) * 5.5;
    drag.vy = (drag.pointerY - (companion.y + actorH / 2)) * 5.5;
    companion.anchorEl = null;
    companion.wantClimbEdge = null;
    companion.surface = "air";
    drag.resistTension = 0;
    setState(companion, "dragged");
    return HIDDEN_TETHER;
  }

  return {
    visible: dist > 12,
    x1: drag.startX,
    y1: anchorY,
    x2: drag.pointerX,
    y2: drag.pointerY,
    color: drag.resistTension > 0.72 ? "var(--companion-tether-warn)" : "var(--companion-tether)",
    opacity: dist > 12 ? Number((0.25 + drag.resistTension * 0.55).toFixed(2)) : 0,
  };
}

function stepDragged(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
  sRect: RectLike,
  floorY: number,
): TetherRenderState {
  const drag = companion.drag;
  const tx = Math.max(0, Math.min(sRect.width - actorW, drag.pointerX - actorW / 2));
  const ty = Math.max(0, Math.min(floorY, drag.pointerY - actorH / 2));
  drag.vx += ((tx - companion.x) * 260 - drag.vx * 22) * dt;
  drag.vy += ((ty - companion.y) * 260 - drag.vy * 22) * dt;
  companion.x += drag.vx * dt;
  companion.y += drag.vy * dt;
  companion.x = Math.max(0, Math.min(sRect.width - actorW, companion.x));
  companion.y = Math.max(0, Math.min(floorY, companion.y));
  return HIDDEN_TETHER;
}

function stepWalk(
  companion: CompanionEntity,
  dt: number,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  hovered: boolean,
): void {
  const { sRect, sidebarEdgeX } = surfaces;
  if (hovered) {
    companion.wantClimbEdge = null;
    pushRecentBehavior(companion, resolveCompletedBehaviorId(companion));
    companion.lastMotion = "idle";
    setState(companion, "idle");
    return;
  }
  const rampInDuration = companion.poseBlend.postureShift ? 0.52 : 0.3;
  const rampIn = smoothstep(companion.stateTime / rampInDuration);
  const remaining = Math.max(0, companion.nextDecision - companion.stateTime);
  const rampOut = companion.wantClimbEdge ? 1 : smoothstep(remaining / 0.3);
  const speedRatio = Math.min(rampIn, rampOut);
  const speed = 54 * speedRatio;
  const bounds = getHorizontalBounds(companion, sRect, actorW, 2);

  if (bounds.narrow) {
    companion.x = bounds.minX;
    companion.animTime += dt * 0.25;
    if (companion.stateTime > companion.nextDecision) {
      pickNextBehavior(companion, surfaces, behavior, actorW, actorH);
    }
    return;
  }

  companion.x += companion.facing * speed * dt;
  companion.animTime += dt * Math.max(0.15, speedRatio);

  if (companion.x <= bounds.minX || companion.x >= bounds.maxX) {
    const hitSide: "left" | "right" = companion.x <= bounds.minX ? "left" : "right";
    companion.x = clamp(companion.x, bounds.minX, bounds.maxX);

    if (behavior === "active" && (companion.wantClimbEdge === hitSide || Math.random() < 0.55)) {
      startClimbFromCurrentEdge(companion, surfaces, hitSide, null, null, actorW, actorH);
      return;
    }
    companion.wantClimbEdge = null;
    companion.facing = companion.facing === 1 ? -1 : 1;
    if (Math.random() < 0.4) {
      if (Math.random() < 0.5) {
        const sitState: BehaviorId = companion.surface === "floor" ? "sit_1" : "sit_2";
        pushRecentBehavior(companion, "walk");
        companion.lastMotion = sitState;
        setState(companion, sitState);
      } else {
        pickNextBehavior(companion, surfaces, behavior, actorW, actorH, ["walk", "climb_route"]);
      }
      return;
    }
  }

  if (behavior === "active" && !companion.anchorEl && sidebarEdgeX !== null) {
    const nearSidebar =
      Math.abs(companion.x + actorW / 2 - Math.round(8 * (actorW / ACTOR_W)) - sidebarEdgeX) < 10;
    if (nearSidebar) {
      if (!companion.checkedSidebarEdge) {
        companion.checkedSidebarEdge = true;
        if (companion.wantClimbEdge || Math.random() < 0.25) {
          startClimbFromCurrentEdge(companion, surfaces, "left", -1, sidebarEdgeX, actorW, actorH);
          return;
        }
      }
    } else {
      companion.checkedSidebarEdge = false;
    }
  }

  if (!companion.wantClimbEdge && companion.stateTime > companion.nextDecision) {
    pickNextBehavior(companion, surfaces, behavior, actorW, actorH);
  }
}

function stepSneak(
  companion: CompanionEntity,
  dt: number,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  hovered: boolean,
): void {
  const { sRect } = surfaces;
  if (hovered) {
    companion.wantClimbEdge = null;
    pushRecentBehavior(companion, resolveCompletedBehaviorId(companion));
    companion.lastMotion = "idle";
    setState(companion, "idle");
    return;
  }
  const rampInDuration = companion.poseBlend.postureShift ? 0.52 : 0.3;
  const rampIn = smoothstep(companion.stateTime / rampInDuration);
  const remaining = Math.max(0, companion.nextDecision - companion.stateTime);
  const rampOut = smoothstep(remaining / 0.3);
  const speedRatio = Math.min(rampIn, rampOut);
  const speed = 26 * speedRatio;
  const bounds = getHorizontalBounds(companion, sRect, actorW, 2);

  if (bounds.narrow) {
    companion.x = bounds.minX;
    companion.animTime += dt * 0.25;
  } else {
    companion.x += companion.facing * speed * dt;
    companion.animTime += dt * Math.max(0.15, speedRatio);
    if (companion.x <= bounds.minX || companion.x >= bounds.maxX) {
      companion.x = clamp(companion.x, bounds.minX, bounds.maxX);
      companion.facing = companion.facing === 1 ? -1 : 1;
    }
  }
  if (companion.stateTime > companion.nextDecision) {
    pickNextBehavior(companion, surfaces, behavior, actorW, actorH);
  }
}

function stepCrawl(
  companion: CompanionEntity,
  dt: number,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  hovered: boolean,
): void {
  const { sRect } = surfaces;
  if (hovered) {
    companion.wantClimbEdge = null;
    pushRecentBehavior(companion, resolveCompletedBehaviorId(companion));
    companion.lastMotion = "idle";
    setState(companion, "idle");
    return;
  }
  const rampInDuration = companion.poseBlend.postureShift ? 0.48 : 0.36;
  const rampIn = smoothstep(companion.stateTime / rampInDuration);
  const remaining = Math.max(0, companion.nextDecision - companion.stateTime);
  const rampOut = smoothstep(remaining / 0.36);
  const speedRatio = Math.min(rampIn, rampOut);
  const inchFactor = 0.7 + 0.3 * Math.sin(companion.stateTime * 9);
  const inch = 18 * inchFactor * speedRatio;
  const bounds = getHorizontalBounds(companion, sRect, actorW, 2);

  if (bounds.narrow) {
    companion.x = bounds.minX;
    companion.animTime += dt * 0.25;
  } else {
    companion.x += companion.facing * inch * dt;
    companion.animTime += dt * Math.max(0.15, inchFactor * speedRatio);
    if (companion.x <= bounds.minX || companion.x >= bounds.maxX) {
      companion.x = clamp(companion.x, bounds.minX, bounds.maxX);
      companion.facing = companion.facing === 1 ? -1 : 1;
    }
  }
  if (companion.stateTime > companion.nextDecision) {
    pickNextBehavior(companion, surfaces, behavior, actorW, actorH);
  }
}

function stepStationary(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  hovered: boolean,
  lookAtCursor: boolean,
): void {
  if (isDozingState(companion.state) && lookAtCursor) {
    const dCursor = Math.hypot(
      companion.hoverX - (companion.x + actorW / 2),
      companion.hoverY - (companion.y + actorH / 2),
    );
    if (dCursor < 56) {
      pushRecentBehavior(companion, resolveCompletedBehaviorId(companion));
      companion.lastMotion = "idle";
      setState(companion, "idle");
      return;
    }
  }
  if (companion.stateTime > companion.nextDecision) {
    pickNextBehavior(
      companion,
      surfaces,
      behavior,
      actorW,
      actorH,
      undefined,
      hovered,
      lookAtCursor,
    );
  }
}

function stepJump(companion: CompanionEntity, dt: number, actorW: number, sRect: RectLike): void {
  companion.vy += GRAVITY * dt;
  companion.x += companion.vx * dt;
  companion.y += companion.vy * dt;
  if (companion.x < 4) {
    companion.x = 4;
    companion.vx = Math.abs(companion.vx) * 0.4;
  } else if (companion.x > sRect.width - actorW - 4) {
    companion.x = sRect.width - actorW - 4;
    companion.vx = -Math.abs(companion.vx) * 0.4;
  }
  if (companion.vy >= 0) {
    setState(companion, "fall");
  }
}

function stepFall(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
  sRect: RectLike,
  floorY: number,
  ledges: LedgeSurface[],
): void {
  const prevBottom = companion.y + actorH;
  companion.vy += GRAVITY * dt;
  companion.x += companion.vx * dt;
  companion.y += companion.vy * dt;
  companion.vx *= Math.exp(-0.48 * dt);

  if (companion.x < 4) {
    companion.x = 4;
    companion.vx = Math.abs(companion.vx) * 0.4;
  } else if (companion.x > sRect.width - actorW - 4) {
    companion.x = sRect.width - actorW - 4;
    companion.vx = -Math.abs(companion.vx) * 0.4;
  }

  const currBottom = companion.y + actorH;
  const footCenterX = companion.x + actorW / 2;

  if (companion.vy > 0) {
    const footSnapTol = 4;
    for (const l of ledges) {
      if (l.el === companion.ignoreLandingEl) continue;
      if (
        footCenterX >= l.left + 6 &&
        footCenterX <= l.right - 6 &&
        prevBottom <= l.top + footSnapTol &&
        currBottom >= l.top
      ) {
        companion.y = l.top - actorH;
        companion.vx = 0;
        companion.vy = 0;
        companion.anchorEl = l.el;
        trackAnchorElement(companion, l.el);
        companion.ignoreLandingEl = null;
        companion.surface = l.kind;
        setState(companion, "land");
        return;
      }
    }
  }

  if (companion.y >= floorY) {
    companion.y = floorY;
    companion.vx = 0;
    companion.vy = 0;
    companion.anchorEl = null;
    resetAnchorTracking(companion);
    companion.ignoreLandingEl = null;
    companion.surface = "floor";
    setState(companion, "land");
  }
}

function stepLand(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  hovered: boolean,
): void {
  if (companion.stateTime > companion.nextDecision) {
    if (behavior === "still" || hovered) {
      setState(companion, "idle");
    } else {
      pickNextBehavior(companion, surfaces, behavior, actorW, actorH);
    }
  }
}

function stepMountOrMantle(
  companion: CompanionEntity,
  dt: number,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW: number,
  actorH: number,
  hovered: boolean,
  scrollReact: boolean,
): void {
  const { sRect } = surfaces;
  const trans = companion.moveTransition;
  const t = Math.min(1, companion.stateTime / Math.max(0.05, trans.duration));
  const ease = t * t * (3 - 2 * t);
  let targetY = trans.toY;
  if (companion.state === "mantle" && trans.nextAnchor) {
    const r = syncAnchoredSurface(companion, {
      anchor: trans.nextAnchor,
      surfaces,
      scrollReact,
      dt,
      accumulateScroll: false,
      disconnectDetachVx: companion.facing * 16,
    });
    if (!r) return;
    targetY = r.top - sRect.top - actorH;
  }
  companion.x = lerp(trans.fromX, trans.toX, ease);
  companion.y = lerp(trans.fromY, targetY, ease) - Math.sin(t * Math.PI) * trans.arc;

  if (t >= 1) {
    companion.x = trans.toX;
    companion.y = targetY;
    if (companion.state === "mount_wall") {
      setState(companion, "climb", { lastMantleEl: companion.lastMantleEl });
    } else {
      companion.anchorEl = trans.nextAnchor;
      companion.surface = trans.nextSurface;
      companion.facing = trans.nextFacing;
      trackAnchorElement(companion, companion.anchorEl);
      if (behavior === "still" || hovered) {
        setState(companion, "idle");
      } else {
        pickNextBehavior(companion, surfaces, behavior, actorW, actorH, [
          "climb_route",
          "mid_climb",
        ]);
      }
    }
  }
}

function stepClimb(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
  surfaces: SurfaceSnapshot,
  hovered: boolean,
  floorY: number,
): void {
  const { sRect, ledges } = surfaces;
  const trans = companion.moveTransition;
  if (hovered) {
    companion.stateTime = Math.max(0, companion.stateTime - dt);
    return;
  }
  const rampIn = Math.min(1, companion.stateTime / 0.3);
  const climbSpeed = 48 * rampIn;
  const prevBottom = companion.y + actorH;
  companion.y += companion.climbDir * climbSpeed * dt;
  const currBottom = companion.y + actorH;

  companion.x += (companion.climbWallX - companion.x) * Math.min(1, dt * 8);

  if (companion.stateTime > 0.45) {
    const companionCenterX = companion.x + actorW / 2;
    for (const l of ledges) {
      const nearHoriz = companionCenterX >= l.left - 34 && companionCenterX <= l.right + 34;
      if (!nearHoriz) continue;
      const crossed =
        (companion.climbDir < 0 && prevBottom >= l.top && currBottom <= l.top + 8) ||
        (companion.climbDir > 0 && prevBottom <= l.top + 8 && currBottom >= l.top);
      if (crossed && l.el !== companion.lastMantleEl) {
        companion.lastMantleEl = l.el;
        if (companion.stateTime > companion.nextDecision * 0.55 || Math.random() < 0.55) {
          let targetX = companion.x;
          let nextFacing: 1 | -1 = Math.random() < 0.5 ? 1 : -1;
          if (companion.x < l.left + 6) {
            targetX = l.left + 8;
            nextFacing = 1;
          } else if (companion.x > l.right - actorW - 6) {
            targetX = l.right - actorW - 8;
            nextFacing = -1;
          }
          trans.fromX = companion.x;
          trans.fromY = companion.y;
          trans.toX = targetX;
          trans.toY = l.top - actorH;
          trans.duration = 0.42;
          trans.arc = 7;
          trans.nextAnchor = l.el;
          trans.nextSurface = l.kind;
          trans.nextFacing = nextFacing;
          setState(companion, "mantle");
          return;
        }
      }
    }
  }

  if (companion.climbDir < 0 && companion.y <= MIN_CLIMB_Y) {
    companion.y = MIN_CLIMB_Y;
    companion.climbDir = 1;
  } else if (companion.y < 0) {
    companion.y = 0;
    companion.climbDir = 1;
  }
  if (companion.y >= floorY) {
    const wasLeft = companion.surface === "wall-left";
    const stepOffset = wasLeft ? 10 : -10;
    trans.fromX = companion.x;
    trans.fromY = floorY;
    trans.toX = Math.max(6, Math.min(sRect.width - actorW - 6, companion.x + stepOffset));
    trans.toY = floorY;
    trans.duration = 0.34;
    trans.arc = 3;
    trans.nextAnchor = null;
    trans.nextSurface = "floor";
    trans.nextFacing = wasLeft ? 1 : -1;
    setState(companion, "mantle");
  }
}

function stepEdgeGrab(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
  surfaces: SurfaceSnapshot,
  scrollReact: boolean,
  floorY: number,
): void {
  const { sRect } = surfaces;
  const trans = companion.moveTransition;
  const r = syncAnchoredSurface(companion, {
    anchor: companion.anchorEl,
    surfaces,
    scrollReact,
    dt,
    accumulateScroll: false,
    disconnectDetachVx: companion.facing * 16,
  });
  if (!r) return;

  const grabHandY = getGrabHandOffsetY(actorH);
  const liveHangY = clamp(r.top - sRect.top - grabHandY, 0, floorY);
  const t = clamp(companion.stateTime / Math.max(0.05, trans.duration), 0, 1);
  const ease = t * t * (3 - 2 * t);
  if (t < 1) {
    companion.x = lerp(trans.fromX, trans.toX, ease);
    const liftArc = liveHangY < trans.fromY ? Math.sin(t * Math.PI) * 5 : 0;
    companion.y = lerp(trans.fromY, liveHangY, ease) - liftArc;
  } else {
    companion.x = trans.toX;
    companion.y = liveHangY;
  }

  const swingAccel = -34 * companion.grabSwingAngle - 5.2 * companion.grabSwingVel;
  companion.grabSwingVel += swingAccel * dt;
  companion.grabSwingAngle = clamp(companion.grabSwingAngle + companion.grabSwingVel * dt, -26, 26);

  if (companion.stateTime >= companion.nextDecision) {
    trans.fromX = companion.x;
    trans.fromY = companion.y;
    trans.toX = clamp(
      companion.x,
      r.left - sRect.left + 8,
      Math.max(r.left - sRect.left + 8, r.right - sRect.left - actorW - 8),
    );
    trans.toY = r.top - sRect.top - actorH;
    trans.duration = 0.42;
    trans.arc = 5;
    trans.nextAnchor = companion.anchorEl;
    trans.nextSurface = companion.surface;
    trans.nextFacing = companion.grabHand === "right" ? 1 : -1;
    setState(companion, "mantle");
  }
}

function stepClimbDown(
  companion: CompanionEntity,
  dt: number,
  actorH: number,
  surfaces: SurfaceSnapshot,
  scrollReact: boolean,
  floorY: number,
): void {
  const { sRect, getScrollClipForElement } = surfaces;
  const trans = companion.moveTransition;
  const r = syncAnchoredSurface(companion, {
    anchor: companion.anchorEl,
    surfaces,
    scrollReact,
    dt,
    accumulateScroll: false,
    disconnectDetachVx: companion.facing * 16,
  });
  if (!r) return;

  const grabHandY = getGrabHandOffsetY(actorH);
  const liveUpperTop = r.top - sRect.top;
  const lowerTargetValid =
    trans.nextSurface === "floor" ||
    Boolean(
      trans.nextAnchor?.isConnected &&
        (() => {
          const lr = trans.nextAnchor.getBoundingClientRect();
          const lClip = getScrollClipForElement(trans.nextAnchor);
          return !lClip || (lr.top >= lClip.top - 4 && lr.top <= lClip.bottom + 4);
        })(),
    );
  const liveLowerTop = trans.nextAnchor?.isConnected
    ? trans.nextAnchor.getBoundingClientRect().top - sRect.top
    : trans.nextSurface === "floor"
      ? sRect.height
      : trans.toY + actorH;
  const liveEndY = clamp(Math.min(liveLowerTop - actorH, liveUpperTop - grabHandY), 0, floorY);

  const t = clamp(companion.stateTime / Math.max(0.05, trans.duration), 0, 1);
  const ease = t * t * (3 - 2 * t);
  companion.x = lerp(trans.fromX, trans.toX, ease);
  companion.y = lerp(trans.fromY, liveEndY, ease);

  if (t >= 1) {
    if (lowerTargetValid && Math.abs(companion.y - (liveLowerTop - actorH)) <= 6) {
      companion.y = clamp(liveLowerTop - actorH, 0, floorY);
      companion.vx = 0;
      companion.vy = 0;
      companion.anchorEl = trans.nextAnchor;
      trackAnchorElement(companion, trans.nextAnchor);
      companion.surface = trans.nextSurface;
      companion.facing = trans.nextFacing;
      setState(companion, "land");
    } else {
      const upperEl = companion.anchorEl;
      detachToFall(companion, 0, 15);
      companion.ignoreLandingEl = upperEl;
    }
  }
}

function stepPhysics(
  companion: CompanionEntity,
  dt: number,
  surfaces: SurfaceSnapshot,
  opts: CompanionStepOptions,
): TetherRenderState {
  const { sRect } = surfaces;
  const actorW = opts.actorW ?? ACTOR_W;
  const actorH = opts.actorH ?? ACTOR_H;
  const behavior: CompanionBehavior = opts.behavior ?? "active";
  const lookAtCursor = opts.lookAtCursor ?? true;
  const scrollReact = opts.scrollReact ?? true;
  const hovered = opts.hovered ?? false;
  const floorY = Math.max(0, sRect.height - actorH);
  const drag = companion.drag;
  companion.stateTime += dt;

  if (opts.reducedMotion) {
    companion.anchorEl = null;
    resetAnchorTracking(companion);
    companion.ignoreLandingEl = null;
    companion.grabSwingAngle = 0;
    companion.grabSwingVel = 0;
    companion.wantClimbEdge = null;
    companion.surface = "floor";
    companion.x = Math.max(12, sRect.width - actorW - 20);
    companion.y = floorY;
    drag.springX = 0;
    drag.springY = 0;
    drag.springVx = 0;
    drag.springVy = 0;
    drag.resistTension = 0;
    companion.exitingProp = null;
    if (companion.state !== "idle") setState(companion, "idle");
    return HIDDEN_TETHER;
  }

  if (companion.exitingProp) {
    companion.exitingProp.appear = Math.max(
      0,
      companion.exitingProp.appear - companion.exitingProp.fadeRate * dt,
    );
    if (companion.exitingProp.chestLidDeg > 0) {
      companion.exitingProp.chestLidDeg = Math.max(0, companion.exitingProp.chestLidDeg - 260 * dt);
    }
    if (companion.exitingProp.appear <= 0.01) {
      companion.exitingProp = null;
    }
  }

  if (companion.anchorEl && isAnchoredState(companion.state)) {
    const r = syncAnchoredSurface(companion, {
      anchor: companion.anchorEl,
      surfaces,
      scrollReact,
      dt,
      accumulateScroll: true,
      disconnectDetachVx: 0,
    });
    if (!r) return HIDDEN_TETHER;
    companion.y = r.top - sRect.top - actorH;
  } else if (companion.surface === "floor" && isAnchoredState(companion.state)) {
    companion.y = floorY;
  }

  updateDragSpring(companion, dt);

  if (companion.state === "resist_drag") {
    return stepResistDrag(companion, dt, actorW, actorH);
  }
  if (companion.state === "dragged") {
    return stepDragged(companion, dt, actorW, actorH, sRect, floorY);
  }

  if (behavior === "still" && applyStillBehaviorGuard(companion)) {
    return HIDDEN_TETHER;
  }

  if (companion.state === "mount_wall" || companion.state === "mantle") {
    stepMountOrMantle(companion, dt, surfaces, behavior, actorW, actorH, hovered, scrollReact);
    return HIDDEN_TETHER;
  }

  if (companion.state === "walk") {
    stepWalk(companion, dt, surfaces, behavior, actorW, actorH, hovered);
  } else if (companion.state === "sneak") {
    stepSneak(companion, dt, surfaces, behavior, actorW, actorH, hovered);
  } else if (companion.state === "crawl") {
    stepCrawl(companion, dt, surfaces, behavior, actorW, actorH, hovered);
  } else if (companion.state === "jump") {
    stepJump(companion, dt, actorW, sRect);
  } else if (STATIONARY_STILL_STATES.has(companion.state)) {
    stepStationary(companion, surfaces, behavior, actorW, actorH, hovered, lookAtCursor);
  } else if (companion.state === "climb") {
    stepClimb(companion, dt, actorW, actorH, surfaces, hovered, floorY);
  } else if (companion.state === "edge_grab") {
    stepEdgeGrab(companion, dt, actorW, actorH, surfaces, scrollReact, floorY);
  } else if (companion.state === "climb_down") {
    stepClimbDown(companion, dt, actorH, surfaces, scrollReact, floorY);
  } else if (companion.state === "fall") {
    stepFall(companion, dt, actorW, actorH, sRect, floorY, surfaces.ledges);
  } else if (companion.state === "land") {
    stepLand(companion, surfaces, behavior, actorW, actorH, hovered);
  }

  return HIDDEN_TETHER;
}

export function createCompanionSimulation(options?: {
  x?: number;
  y?: number;
}): CompanionSimulation {
  const companion = createInitialCompanion(options?.x ?? 310, options?.y ?? 120);
  let totalTime = 0;

  return {
    get state() {
      return companion.state;
    },
    get surface() {
      return companion.surface;
    },
    get x() {
      return companion.x;
    },
    get y() {
      return companion.y;
    },
    get vx() {
      return companion.vx;
    },
    get vy() {
      return companion.vy;
    },
    get facing() {
      return companion.facing;
    },
    get stateTime() {
      return companion.stateTime;
    },
    get animTime() {
      return companion.animTime;
    },
    get anchorEl() {
      return companion.anchorEl;
    },
    get pose() {
      return companion.pose;
    },
    get drag() {
      return companion.drag;
    },
    get mineTarget() {
      return companion.mineTarget;
    },
    get mineTargetX() {
      return companion.mineTargetX;
    },
    get mineTargetY() {
      return companion.mineTargetY;
    },
    get isAirborne() {
      return isAirborneState(companion.state);
    },
    get isMoving() {
      return isMovingState(companion.state);
    },
    placeOnInitialSurface(
      surfaces: SurfaceSnapshot,
      actorW: number,
      actorH: number,
      startIdle = false,
    ): void {
      const { sRect } = surfaces;
      const scrollEl = surfaces.scrollEl ?? null;
      const scrollRect = scrollEl?.getBoundingClientRect() ?? null;
      if (scrollEl && scrollRect) {
        const top = scrollRect.top - sRect.top;
        if (top >= actorH + 6 && scrollRect.width > 80) {
          companion.anchorEl = scrollEl;
          companion.surface = "ledge";
          companion.x = Math.min(
            sRect.width - actorW - 8,
            scrollRect.left - sRect.left + Math.min(scrollRect.width - actorW - 16, 120),
          );
          companion.y = top - actorH;
          setState(companion, startIdle ? "idle" : "walk");
          return;
        }
      }
      companion.anchorEl = null;
      companion.surface = "floor";
      companion.x = Math.max(12, sRect.width - actorW - 20);
      companion.y = Math.max(0, sRect.height - actorH);
      setState(companion, startIdle ? "idle" : "walk");
    },
    syncOnResize(surfaces: Pick<SurfaceSnapshot, "sRect">, actorW: number, actorH: number): void {
      const { sRect } = surfaces;
      if (companion.anchorEl?.isConnected) {
        const top = companion.anchorEl.getBoundingClientRect().top - sRect.top;
        if (companion.state === "edge_grab") {
          companion.y = clamp(
            top - getGrabHandOffsetY(actorH),
            0,
            Math.max(0, sRect.height - actorH),
          );
        } else if (companion.state === "climb_down") {
          companion.y = clamp(companion.y, 0, Math.max(0, sRect.height - actorH));
        } else {
          companion.y = top - actorH;
        }
      } else if (companion.surface === "floor") {
        companion.y = Math.max(0, sRect.height - actorH);
      }
      const maxX = Math.max(0, sRect.width - actorW);
      const maxY = Math.max(0, sRect.height - actorH);
      companion.x = clamp(companion.x, 0, maxX);
      if (companion.y > maxY) {
        companion.y = maxY;
        if (companion.surface === "air") {
          companion.anchorEl = null;
          companion.surface = "floor";
          companion.vy = 0;
        }
      }
      if (companion.y < 0) companion.y = 0;
    },
    detachOnViewChange(): void {
      if (companion.anchorEl) {
        companion.anchorEl = null;
        if (companion.surface !== "floor") {
          detachToFall(companion, 0, -10);
        }
      }
    },
    setPointer(x: number, y: number): void {
      companion.hoverX = x;
      companion.hoverY = y;
    },
    beginDrag(x: number, y: number, actorW: number, actorH: number): void {
      companion.drag.pointerX = x;
      companion.drag.pointerY = y;
      if (
        companion.state === "fall" ||
        companion.state === "land" ||
        companion.state === "edge_grab" ||
        companion.state === "climb_down"
      ) {
        companion.anchorEl = null;
        companion.surface = "air";
        setState(companion, "dragged");
      } else {
        companion.drag.startX = companion.x + actorW / 2;
        companion.drag.startY = companion.y + actorH / 2;
        companion.drag.springX = 0;
        companion.drag.springY = 0;
        companion.drag.springVx = 0;
        companion.drag.springVy = 0;
        companion.drag.resistTime = 0;
        companion.drag.resistTension = 0;
        setState(companion, "resist_drag");
      }
    },
    updateDrag(x: number, y: number): void {
      if (companion.state !== "resist_drag" && companion.state !== "dragged") return;
      companion.drag.pointerX = x;
      companion.drag.pointerY = y;
    },
    endDrag(): boolean {
      if (companion.state === "resist_drag") {
        companion.drag.resistTension = 0;
        setState(companion, companion.surface.startsWith("wall") ? "climb" : "idle");
        return true;
      }
      if (companion.state === "dragged") {
        const flingVx = clamp(companion.drag.vx * 0.75, -420, 420);
        const flingVy = clamp(companion.drag.vy * 0.75, -360, 240);
        detachToFall(companion, flingVx, flingVy);
      }
      return false;
    },
    cancelDrag(): boolean {
      if (companion.state === "resist_drag") {
        companion.drag.resistTension = 0;
        setState(companion, companion.surface.startsWith("wall") ? "climb" : "idle");
        return true;
      }
      if (companion.state === "dragged") {
        detachToFall(companion, 0, 0);
      }
      return false;
    },
    step(
      dt: number,
      surfaces: SurfaceSnapshot,
      clips: AnimationPackMap,
      opts: CompanionStepOptions,
    ): CompanionFrameResult {
      if (!opts.reducedMotion) {
        totalTime += dt;
      }
      const tether = stepPhysics(companion, dt, surfaces, opts);
      const target = computeTargetPose(companion, clips, {
        reducedMotion: opts.reducedMotion,
        lookAtCursor: opts.lookAtCursor,
        actorW: opts.actorW,
        actorH: opts.actorH,
      });
      if (opts.reducedMotion) {
        resetPoseTransition(companion, target);
      } else {
        blendPose(companion, target, dt);
      }
      return {
        tether,
        pose: companion.pose,
        prop: computePropRenderState(companion),
        emote: getEmoteDescriptor(companion, opts.timeSec ?? (opts.reducedMotion ? 0 : totalTime)),
      };
    },
  };
}
