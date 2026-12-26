import {
  ACTOR_H,
  ACTOR_W,
  clamp,
  GRAVITY,
  getGrabHandOffsetY,
  getHorizontalBounds,
  MIN_CLIMB_Y,
} from "../constants.js";
import type {
  CompanionEntity,
  LedgeSurface,
  SurfaceSnapshot,
  VerticalClimbTarget,
} from "../types.js";
import { resetAnchorTracking, trackAnchorElement } from "./anchor.js";
import { setState } from "./state.js";

export function startMidClimbUp(
  companion: CompanionEntity,
  target: LedgeSurface,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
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

export function startMidClimbDown(
  companion: CompanionEntity,
  target: VerticalClimbTarget,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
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

export function startDirectionalJump(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  direction: "up" | "down" | "auto" = "auto",
  actorW = ACTOR_W,
  actorH = ACTOR_H,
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

export function startClimbFromCurrentEdge(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  edgeSide: "left" | "right",
  preferDir: 1 | -1 | null = null,
  explicitBorderX: number | null = null,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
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

export function walkToEdgeAndClimb(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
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
