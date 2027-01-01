import type { CompanionBehavior } from "../../../domain/userSettings.js";
import {
  ACTOR_H,
  ACTOR_W,
  type BadgeTarget,
  type BehaviorCandidate,
  type BehaviorId,
  type CompanionEntity,
  clamp,
  getHorizontalBounds,
  type LedgeSurface,
  type SurfaceSnapshot,
  type VerticalClimbTarget,
} from "./types.js";

const MAX_RECENT_BEHAVIORS = 5;

type BehaviorCategory = "rest" | "social" | "move" | "stealth" | "play" | "sit" | "sleep" | "work";

type TransitionSourceId = BehaviorId | "mantle" | "land";

const BEHAVIOR_CATEGORY: Record<BehaviorId, BehaviorCategory> = {
  idle: "rest",
  stand: "rest",
  nod: "social",
  greet: "social",
  walk: "move",
  climb_route: "move",
  mid_climb: "move",
  jump: "move",
  crouch: "stealth",
  sneak: "stealth",
  shush: "stealth",
  crawl: "stealth",
  t_bag: "play",
  sit_1: "sit",
  sit_2: "sit",
  doze: "sleep",
  snooze_1: "sleep",
  snooze_2: "sleep",
  sleep: "sleep",
  mine: "work",
  craft: "work",
  chest: "work",
};

const LOCOMOTION_BEHAVIORS: ReadonlySet<TransitionSourceId> = new Set([
  "walk",
  "climb_route",
  "mid_climb",
  "jump",
  "sneak",
  "crawl",
  "mantle",
  "land",
]);

const BASE_BEHAVIOR_POOL: ReadonlyArray<{ id: BehaviorId; w: number }> = [
  { id: "idle", w: 6 },
  { id: "walk", w: 22 },
  { id: "climb_route", w: 14 },
  { id: "mid_climb", w: 11 },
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

interface TransitionRule {
  avoid?: readonly BehaviorId[];
  preferred?: Partial<Record<BehaviorId, number>>;
}

const MANTLE_RULE: TransitionRule = {
  avoid: ["sleep", "doze", "snooze_1", "snooze_2", "crawl"],
  preferred: {
    walk: 1.15,
    sit_2: 2.0,
    sit_1: 1.5,
    stand: 1.6,
    idle: 1.2,
    greet: 1.5,
    nod: 1.4,
    crouch: 1.3,
    mine: 1.4,
    craft: 1.2,
    chest: 1.2,
    t_bag: 0.4,
    shush: 0.5,
    jump: 0.5,
  },
};

const LAND_RULE: TransitionRule = {
  avoid: ["sleep", "doze", "snooze_1", "snooze_2", "crawl", "shush"],
  preferred: {
    walk: 1.15,
    stand: 1.7,
    idle: 1.3,
    crouch: 1.6,
    nod: 1.4,
    greet: 1.4,
    t_bag: 1.3,
    sit_1: 1.2,
    sit_2: 1.2,
    climb_route: 0.9,
    mid_climb: 0.95,
    jump: 0.35,
    sneak: 0.6,
  },
};

const TRANSITION_RULES: Record<TransitionSourceId, TransitionRule> = {
  idle: {
    preferred: {
      walk: 1.0,
      climb_route: 1.0,
      mid_climb: 1.0,
      sit_1: 1.3,
      sit_2: 1.3,
      greet: 1.3,
      nod: 1.3,
      mine: 1.2,
      craft: 1.2,
      chest: 1.2,
      crouch: 1.1,
      doze: 1.3,
      snooze_1: 0.3,
      snooze_2: 0.3,
      crawl: 0.5,
    },
  },
  stand: {
    preferred: {
      walk: 1.1,
      climb_route: 1.1,
      mid_climb: 1.1,
      greet: 1.5,
      nod: 1.5,
      crouch: 1.3,
      mine: 1.3,
      craft: 1.2,
      chest: 1.2,
      sit_1: 1.2,
      sit_2: 1.2,
      jump: 1.2,
      t_bag: 1.1,
      idle: 0.5,
      snooze_1: 0.25,
      snooze_2: 0.25,
      sleep: 0.4,
      crawl: 0.5,
    },
  },
  walk: {
    avoid: ["snooze_1", "snooze_2", "sleep", "doze"],
    preferred: {
      mine: 1.9,
      craft: 1.7,
      chest: 1.7,
      sit_1: 1.7,
      sit_2: 1.8,
      climb_route: 1.1,
      mid_climb: 1.2,
      jump: 1.3,
      greet: 1.5,
      nod: 1.3,
      crouch: 1.5,
      sneak: 1.5,
      stand: 1.2,
      idle: 1.0,
      crawl: 0.45,
      shush: 0.5,
    },
  },
  climb_route: MANTLE_RULE,
  mid_climb: MANTLE_RULE,
  jump: LAND_RULE,
  mantle: MANTLE_RULE,
  land: LAND_RULE,
  greet: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl"],
    preferred: {
      nod: 2.0,
      t_bag: 1.8,
      walk: 0.9,
      stand: 1.5,
      idle: 1.2,
      sit_1: 1.3,
      sit_2: 1.3,
      jump: 1.3,
      mine: 1.2,
      craft: 1.2,
      chest: 1.2,
      shush: 0.4,
    },
  },
  nod: {
    avoid: ["crawl", "snooze_1", "snooze_2", "sleep"],
    preferred: {
      walk: 1.0,
      mine: 1.6,
      craft: 1.5,
      chest: 1.4,
      greet: 1.7,
      sit_1: 1.4,
      sit_2: 1.4,
      crouch: 1.3,
      stand: 1.2,
      idle: 1.1,
      climb_route: 0.9,
      mid_climb: 0.9,
      doze: 0.5,
    },
  },
  crouch: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "sit_2"],
    preferred: {
      sneak: 3.0,
      shush: 3.2,
      crawl: 2.4,
      t_bag: 2.4,
      jump: 1.5,
      sit_1: 1.4,
      stand: 1.1,
      idle: 0.9,
      walk: 0.55,
      climb_route: 0.6,
      mid_climb: 0.6,
      mine: 0.6,
      craft: 0.6,
      chest: 0.7,
      greet: 0.6,
    },
  },
  sneak: {
    avoid: ["sleep", "doze", "snooze_1", "snooze_2", "sit_2"],
    preferred: {
      crouch: 2.8,
      shush: 2.8,
      crawl: 2.3,
      chest: 1.8,
      t_bag: 1.6,
      stand: 1.1,
      idle: 0.9,
      walk: 0.65,
      greet: 0.4,
      sit_1: 0.6,
      mine: 0.6,
      craft: 0.6,
      climb_route: 0.5,
      mid_climb: 0.5,
    },
  },
  shush: {
    avoid: ["sleep", "doze", "snooze_1", "snooze_2", "sit_2", "jump", "mine"],
    preferred: {
      sneak: 3.0,
      crouch: 2.6,
      crawl: 2.0,
      nod: 1.7,
      stand: 1.2,
      idle: 1.1,
      chest: 1.3,
      t_bag: 1.3,
      walk: 0.65,
      greet: 0.4,
      climb_route: 0.4,
      mid_climb: 0.4,
      craft: 0.6,
    },
  },
  t_bag: {
    avoid: ["sleep", "doze", "snooze_1", "snooze_2", "crawl"],
    preferred: {
      greet: 2.5,
      jump: 2.3,
      crouch: 2.1,
      nod: 1.6,
      sneak: 1.5,
      shush: 1.4,
      stand: 1.2,
      idle: 1.0,
      walk: 0.85,
      climb_route: 0.9,
      mid_climb: 0.9,
      sit_1: 0.5,
      sit_2: 0.4,
      mine: 0.7,
      craft: 0.6,
      chest: 0.6,
    },
  },
  crawl: {
    avoid: [
      "sleep",
      "doze",
      "snooze_1",
      "snooze_2",
      "sit_2",
      "mine",
      "craft",
      "chest",
      "jump",
      "climb_route",
      "mid_climb",
      "greet",
      "t_bag",
    ],
    preferred: {
      crouch: 3.4,
      sneak: 3.0,
      shush: 2.2,
      sit_1: 1.7,
      stand: 1.4,
      idle: 1.2,
      walk: 0.45,
      nod: 0.6,
    },
  },
  sit_1: {
    avoid: ["sit_2", "snooze_2", "crawl", "jump", "t_bag", "climb_route", "mid_climb", "sneak"],
    preferred: {
      snooze_1: 3.6,
      stand: 1.9,
      idle: 1.6,
      sleep: 1.5,
      doze: 1.4,
      greet: 1.4,
      nod: 1.4,
      crouch: 1.2,
      walk: 0.8,
      shush: 0.5,
      mine: 0.7,
      craft: 0.8,
      chest: 0.8,
    },
  },
  sit_2: {
    avoid: [
      "sit_1",
      "snooze_1",
      "crawl",
      "jump",
      "t_bag",
      "sneak",
      "shush",
      "mine",
      "craft",
      "chest",
      "sleep",
      "mid_climb",
    ],
    preferred: {
      snooze_2: 3.6,
      stand: 2.0,
      idle: 1.7,
      greet: 1.5,
      nod: 1.5,
      doze: 1.1,
      walk: 0.8,
      crouch: 0.5,
      climb_route: 0.45,
    },
  },
  doze: {
    avoid: ["jump", "t_bag", "climb_route", "mid_climb", "mine", "crawl", "sneak", "shush"],
    preferred: {
      sleep: 3.5,
      sit_1: 2.4,
      sit_2: 2.4,
      snooze_1: 2.6,
      snooze_2: 2.6,
      idle: 1.8,
      stand: 1.6,
      nod: 1.1,
      walk: 0.4,
      greet: 0.6,
      craft: 0.5,
      chest: 0.5,
      crouch: 0.5,
    },
  },
  snooze_1: {
    avoid: [
      "sit_2",
      "snooze_2",
      "doze",
      "jump",
      "t_bag",
      "crawl",
      "climb_route",
      "mid_climb",
      "mine",
      "craft",
      "chest",
      "sneak",
      "shush",
    ],
    preferred: {
      sit_1: 3.5,
      stand: 2.4,
      idle: 2.0,
      sleep: 2.2,
      nod: 1.2,
      greet: 1.1,
      walk: 0.5,
      crouch: 0.5,
    },
  },
  snooze_2: {
    avoid: [
      "sit_1",
      "snooze_1",
      "doze",
      "sleep",
      "jump",
      "t_bag",
      "crawl",
      "climb_route",
      "mid_climb",
      "mine",
      "craft",
      "chest",
      "sneak",
      "shush",
      "crouch",
    ],
    preferred: {
      sit_2: 3.6,
      stand: 2.4,
      idle: 2.0,
      nod: 1.3,
      greet: 1.2,
      walk: 0.55,
    },
  },
  sleep: {
    avoid: [
      "doze",
      "snooze_1",
      "snooze_2",
      "t_bag",
      "jump",
      "crawl",
      "climb_route",
      "mid_climb",
      "sneak",
      "shush",
    ],
    preferred: {
      stand: 2.6,
      idle: 2.2,
      greet: 2.0,
      nod: 1.6,
      walk: 1.0,
      sit_1: 1.1,
      sit_2: 1.0,
      chest: 1.1,
      craft: 1.0,
      mine: 0.7,
      crouch: 0.5,
    },
  },
  mine: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl", "shush"],
    preferred: {
      craft: 3.0,
      chest: 2.6,
      nod: 1.5,
      stand: 1.3,
      idle: 1.2,
      sit_1: 1.2,
      sit_2: 1.2,
      greet: 1.1,
      walk: 0.8,
      climb_route: 0.85,
      mid_climb: 0.9,
      t_bag: 0.7,
      sneak: 0.6,
      crouch: 0.7,
      jump: 0.7,
    },
  },
  craft: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl", "shush"],
    preferred: {
      chest: 3.0,
      mine: 2.6,
      nod: 1.6,
      stand: 1.3,
      idle: 1.2,
      greet: 1.2,
      sit_1: 1.2,
      sit_2: 1.2,
      walk: 0.8,
      climb_route: 0.8,
      mid_climb: 0.85,
      t_bag: 0.6,
      sneak: 0.6,
      crouch: 0.7,
      jump: 0.65,
    },
  },
  chest: {
    avoid: ["sleep", "snooze_1", "snooze_2", "doze", "crawl"],
    preferred: {
      craft: 2.8,
      mine: 2.5,
      nod: 1.4,
      stand: 1.3,
      idle: 1.2,
      sneak: 1.3,
      sit_1: 1.1,
      sit_2: 1.1,
      greet: 1.1,
      walk: 0.85,
      climb_route: 0.85,
      mid_climb: 0.9,
      t_bag: 0.7,
      shush: 0.7,
      jump: 0.75,
    },
  },
};

function isBehaviorId(id: string): id is BehaviorId {
  return id in BEHAVIOR_CATEGORY;
}

function resolveTransitionSourceId(companion: CompanionEntity): TransitionSourceId {
  if (companion.state === "wave") return "greet";
  if (companion.state === "sit") return "sit_2";
  if (companion.state === "mantle") return "mantle";
  if (companion.state === "land") return "land";
  if (isBehaviorId(companion.state)) return companion.state;
  return "idle";
}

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
