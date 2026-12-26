import type { CompanionBehavior } from "../../../domain/userSettings.js";
import { clamp, getGrabHandOffsetY, lerp, MIN_CLIMB_Y } from "../constants.js";
import type { CompanionEntity, SurfaceSnapshot } from "../types.js";
import { detachToFall, syncAnchoredSurface, trackAnchorElement } from "./anchor.js";
import { pickNextBehavior } from "./behavior.js";
import { setState } from "./state.js";

export function stepMountOrMantle(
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
  return;
}

export function stepClimb(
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

export function stepEdgeGrab(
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
    return;
  }
}

export function stepClimbDown(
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
    return;
  }
}
