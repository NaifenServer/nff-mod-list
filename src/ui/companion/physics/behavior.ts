import type { CompanionBehavior } from "../../../domain/userSettings.js";
import {
  findMidClimbDownTarget,
  findMidClimbUpTarget,
  getNextBehaviorCandidates,
  pickMineTarget,
  pushRecentBehavior,
  resolveCompletedBehaviorId,
} from "../behavior/context.js";
import { DOZING_BEHAVIORS, getHorizontalBounds, MOVEMENT_BEHAVIORS } from "../constants.js";
import type { BehaviorId, CompanionEntity, SurfaceSnapshot } from "../types.js";
import { detachToFall } from "./anchor.js";
import { setState } from "./state.js";
import {
  startDirectionalJump,
  startMidClimbDown,
  startMidClimbUp,
  walkToEdgeAndClimb,
} from "./transitions.js";

export function pickNextBehavior(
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

export function applyStillBehaviorGuard(companion: CompanionEntity): boolean {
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
