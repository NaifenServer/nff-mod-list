import type { CompanionBehavior } from "../../../domain/userSettings.js";
import { ACTOR_H, ACTOR_W, clamp, getHorizontalBounds } from "../constants.js";
import type {
  BadgeTarget,
  BehaviorCandidate,
  BehaviorId,
  CompanionEntity,
  LedgeSurface,
  SurfaceSnapshot,
  VerticalClimbTarget,
} from "../types.js";
import {
  BASE_BEHAVIOR_POOL,
  BEHAVIOR_CATEGORY,
  isBehaviorId,
  LOCOMOTION_BEHAVIORS,
  MAX_RECENT_BEHAVIORS,
  resolveTransitionSourceId,
  TRANSITION_RULES,
} from "./tables.js";

export function resolveCompletedBehaviorId(companion: CompanionEntity): BehaviorId | null {
  if (companion.state === "mantle") return "climb_route";
  if (companion.state === "climb_down") return "mid_climb";
  if (companion.state === "land") return companion.lastMotion === "jump" ? "jump" : null;
  if (companion.state === "wave") return "greet";
  if (companion.state === "sit") return "sit_2";
  if (isBehaviorId(companion.state)) return companion.state;
  return null;
}

export function pushRecentBehavior(companion: CompanionEntity, id: BehaviorId | null): void {
  if (!id) return;
  companion.recentBehaviors.push(id);
  while (companion.recentBehaviors.length > MAX_RECENT_BEHAVIORS) {
    companion.recentBehaviors.shift();
  }
}

export function findMidClimbUpTarget(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): LedgeSurface | null {
  const scale = actorH / ACTOR_H;
  const currBottom = companion.y + actorH;
  const companionCenterX = companion.x + actorW / 2;
  const minDh = 28 * scale;
  const maxDh = 125 * scale;
  let best: LedgeSurface | null = null;
  let bestDh = Number.POSITIVE_INFINITY;
  for (const l of surfaces.ledges) {
    if (l.el === companion.anchorEl) continue;
    if (companionCenterX < l.left + 12 || companionCenterX > l.right - 12) continue;
    if (l.top < actorH + 6) continue;
    const dh = currBottom - l.top;
    if (dh < minDh || dh > maxDh) continue;
    if (dh < bestDh) {
      bestDh = dh;
      best = l;
    }
  }
  return best;
}

export function findMidClimbDownTarget(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): VerticalClimbTarget | null {
  if (companion.surface === "floor") return null;
  const scale = actorH / ACTOR_H;
  const currBottom = companion.y + actorH;
  const companionCenterX = companion.x + actorW / 2;
  const minDh = 28 * scale;
  const maxDh = 160 * scale;
  let best: VerticalClimbTarget | null = null;
  let bestDh = Number.POSITIVE_INFINITY;
  for (const l of surfaces.ledges) {
    if (l.el === companion.anchorEl) continue;
    if (companionCenterX < l.left + 12 || companionCenterX > l.right - 12) continue;
    const dh = l.top - currBottom;
    if (dh < minDh || dh > maxDh) continue;
    if (dh < bestDh) {
      bestDh = dh;
      best = { el: l.el, kind: l.kind, left: l.left, right: l.right, top: l.top };
    }
  }
  if (!best) {
    const floorTop = surfaces.sRect.height;
    const dh = floorTop - currBottom;
    if (dh >= minDh && dh <= maxDh) {
      best = {
        el: null,
        kind: "floor",
        left: 0,
        right: surfaces.sRect.width,
        top: floorTop,
      };
    }
  }
  return best;
}

function findNearestBadgeTarget(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
): BadgeTarget | null {
  const badges = surfaces.badges;
  if (!badges?.length) return null;
  const companionCenterX = companion.x + actorW / 2;
  const companionMidY = companion.y + actorH * 0.55;
  const maxReachX = 72 * (actorW / ACTOR_W);
  const maxReachY = 56 * (actorH / ACTOR_H);
  let best: BadgeTarget | null = null;
  let bestDist = Number.POSITIVE_INFINITY;
  for (const b of badges) {
    const dx = b.centerX - companionCenterX;
    const dy = b.centerY - companionMidY;
    if (Math.abs(dx) > maxReachX || Math.abs(dy) > maxReachY) continue;
    const dist = Math.hypot(dx, dy);
    if (dist < bestDist) {
      bestDist = dist;
      best = b;
    }
  }
  return best;
}

export function pickMineTarget(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
  allowReposition = true,
): "grass" | "badge" {
  const best = findNearestBadgeTarget(companion, surfaces, actorW, actorH);
  if (best) {
    const companionCenterX = companion.x + actorW / 2;
    const facing: 1 | -1 = best.centerX >= companionCenterX ? 1 : -1;
    const strikeOffset = 36 * (actorW / ACTOR_W);
    if (Math.abs(best.centerX - companionCenterX) > 42 * (actorW / ACTOR_W)) {
      if (!allowReposition) {
        companion.mineTarget = "grass";
        companion.mineTargetX = 0;
        companion.mineTargetY = 0;
        return "grass";
      }
      const desiredCenterX = best.centerX - facing * strikeOffset;
      const bounds = getHorizontalBounds(companion, surfaces.sRect, actorW, 4);
      companion.x = clamp(desiredCenterX - actorW / 2, bounds.minX, bounds.maxX);
      companion.facing = best.centerX >= companion.x + actorW / 2 ? 1 : -1;
    } else {
      companion.facing = facing;
    }
    companion.mineTarget = "badge";
    companion.mineTargetX = best.centerX;
    companion.mineTargetY = best.centerY;
    return "badge";
  }
  companion.mineTarget = "grass";
  companion.mineTargetX = 0;
  companion.mineTargetY = 0;
  return "grass";
}

export function getNextBehaviorCandidates(
  companion: CompanionEntity,
  surfaces: SurfaceSnapshot,
  behavior: CompanionBehavior,
  actorW = ACTOR_W,
  actorH = ACTOR_H,
  excludeIds?: readonly BehaviorId[],
): BehaviorCandidate[] {
  const sourceId = resolveTransitionSourceId(companion);
  const rule = TRANSITION_RULES[sourceId];
  const bounds = getHorizontalBounds(companion, surfaces.sRect, actorW, 16);
  const hasNearbyBadge = findNearestBadgeTarget(companion, surfaces, actorW, actorH) !== null;

  const physicallyValid = BASE_BEHAVIOR_POOL.filter((item) => {
    if (item.id === sourceId) return false;
    if (excludeIds?.includes(item.id)) return false;
    if (
      behavior === "calm" &&
      (item.id === "climb_route" || item.id === "mid_climb" || item.id === "jump")
    ) {
      return false;
    }
    if (
      item.id === "mid_climb" &&
      findMidClimbUpTarget(companion, surfaces, actorW, actorH) === null &&
      findMidClimbDownTarget(companion, surfaces, actorW, actorH) === null
    ) {
      return false;
    }
    // Prevent dangling-leg sits from clipping into the viewport floor.
    if (companion.surface === "floor" && (item.id === "sit_2" || item.id === "snooze_2")) {
      return false;
    }
    if (bounds.narrow && (item.id === "sneak" || item.id === "crawl")) return false;
    return true;
  });

  const compatible = physicallyValid.filter((item) => !rule.avoid?.includes(item.id));
  const pool = compatible.length > 0 ? compatible : physicallyValid;
  if (pool.length === 0) {
    return [{ id: "idle", weight: 1 }];
  }

  const recent = companion.recentBehaviors;
  const recentHasFullSleep = recent.slice(-3).includes("sleep");
  const recentHasSleepy = recent.slice(-2).some((id) => BEHAVIOR_CATEGORY[id] === "sleep");

  let workStreak = 0;
  if (isBehaviorId(sourceId) && BEHAVIOR_CATEGORY[sourceId] === "work") {
    workStreak = 1;
    for (let i = recent.length - 1; i >= 0; i--) {
      if (BEHAVIOR_CATEGORY[recent[i]] === "work") workStreak++;
      else break;
    }
  }

  let stationaryStreak = 0;
  if (!LOCOMOTION_BEHAVIORS.has(sourceId)) {
    stationaryStreak = 1;
    for (let i = recent.length - 1; i >= 0; i--) {
      if (!LOCOMOTION_BEHAVIORS.has(recent[i])) stationaryStreak++;
      else break;
    }
  }

  let moveStreak = 0;
  if (LOCOMOTION_BEHAVIORS.has(sourceId)) {
    moveStreak = 1;
    for (let i = recent.length - 1; i >= 0; i--) {
      if (LOCOMOTION_BEHAVIORS.has(recent[i])) moveStreak++;
      else break;
    }
  }

  return pool.map((item) => {
    let weight = item.w * (rule.preferred?.[item.id] ?? 1);

    const lastIdx = recent.lastIndexOf(item.id);
    if (lastIdx !== -1) {
      const age = recent.length - lastIdx;
      if (age === 1) weight *= 0.32;
      else if (age === 2) weight *= 0.55;
      else if (age === 3) weight *= 0.78;
      let count = 0;
      for (const prev of recent) {
        if (prev === item.id) count++;
      }
      if (count >= 2) weight *= 0.25;
    }

    const cat = BEHAVIOR_CATEGORY[item.id];
    if (cat === "sleep") {
      if (recentHasFullSleep && sourceId !== "doze" && sourceId !== "snooze_1") {
        weight *= 0.25;
      } else if (
        recentHasSleepy &&
        sourceId !== "sit_1" &&
        sourceId !== "sit_2" &&
        sourceId !== "doze" &&
        sourceId !== "snooze_1"
      ) {
        weight *= 0.4;
      }
    }

    if (workStreak >= 2) {
      if (cat === "work") {
        weight *= 0.28;
      } else if (cat === "move" || item.id === "stand" || item.id === "idle") {
        weight *= 1.35;
      }
    }

    if (stationaryStreak >= 3 && LOCOMOTION_BEHAVIORS.has(item.id)) {
      weight *= Math.min(2.0, 1.35 + (stationaryStreak - 3) * 0.2);
    }

    if (moveStreak >= 2) {
      if (LOCOMOTION_BEHAVIORS.has(item.id)) {
        weight *= 0.65;
      } else {
        weight *= 1.2;
      }
    }

    if (hasNearbyBadge && item.id === "mine") {
      weight *= 1.8;
    }

    if (companion.surface === "ledge" || companion.surface === "row") {
      if (item.id === "sit_2") weight *= 1.35;
      else if (item.id === "sit_1") weight *= 0.85;
    }

    if (behavior === "calm") {
      if (cat === "rest" || cat === "sit" || cat === "sleep" || cat === "social") {
        weight *= 1.15;
      } else if (item.id === "t_bag") {
        weight *= 0.5;
      }
    }

    return { id: item.id, weight: Math.max(0.05, weight) };
  });
}
