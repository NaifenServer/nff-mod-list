import type { CompanionBehavior } from "../../../domain/userSettings.js";
import { GRAVITY } from "../constants.js";
import type { CompanionEntity, LedgeSurface, RectLike, SurfaceSnapshot } from "../types.js";
import { resetAnchorTracking, trackAnchorElement } from "./anchor.js";
import { pickNextBehavior } from "./behavior.js";
import { setState } from "./state.js";

export function stepJump(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  sRect: RectLike,
): void {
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

export function stepFall(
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

export function stepLand(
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
