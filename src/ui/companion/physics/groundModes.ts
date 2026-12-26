import type { CompanionBehavior } from "../../../domain/userSettings.js";
import { pushRecentBehavior, resolveCompletedBehaviorId } from "../behavior/context.js";
import { ACTOR_W, clamp, getHorizontalBounds, isDozingState, smoothstep } from "../constants.js";
import type { BehaviorId, CompanionEntity, SurfaceSnapshot } from "../types.js";
import { pickNextBehavior } from "./behavior.js";
import { setState } from "./state.js";
import { startClimbFromCurrentEdge } from "./transitions.js";

export function stepWalk(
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

export function stepSneak(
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

export function stepCrawl(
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

export function stepStationary(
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
