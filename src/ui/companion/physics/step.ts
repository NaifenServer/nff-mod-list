import type { CompanionBehavior } from "../../../domain/userSettings.js";
import {
  ACTOR_H,
  ACTOR_W,
  HIDDEN_TETHER,
  isAnchoredState,
  STATIONARY_STILL_STATES,
} from "../constants.js";
import type {
  CompanionEntity,
  CompanionStepOptions,
  SurfaceSnapshot,
  TetherRenderState,
} from "../types.js";
import { stepFall, stepJump, stepLand } from "./airModes.js";
import { resetAnchorTracking, syncAnchoredSurface } from "./anchor.js";
import { applyStillBehaviorGuard } from "./behavior.js";
import { stepClimb, stepClimbDown, stepEdgeGrab, stepMountOrMantle } from "./climbModes.js";
import { stepDragged, stepResistDrag, updateDragSpring } from "./dragModes.js";
import { stepCrawl, stepSneak, stepStationary, stepWalk } from "./groundModes.js";
import { setState } from "./state.js";

export function stepCompanionPhysics(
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
