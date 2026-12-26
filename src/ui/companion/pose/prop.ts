import { clamp, smoothstep } from "../constants.js";
import type { CompanionEntity, PropRenderState } from "../types.js";

function createBasePropRenderState(companion: CompanionEntity): PropRenderState {
  return {
    kind: "none",
    handheld: "none",
    appear: 0,
    side: 0,
    chestLidDeg: 0,
    crackStage: -1,
    particlePhase: 0,
    particleTheme: "grass",
    badgeParticleX: companion.mineTargetX,
    badgeParticleY: companion.mineTargetY,
  };
}

export function computeActivePropRenderState(companion: CompanionEntity): PropRenderState {
  const base = createBasePropRenderState(companion);

  const t = companion.stateTime;
  const end = Math.max(0.6, companion.nextDecision);

  if (companion.state === "sleep") {
    const inP = smoothstep(t / 0.65);
    const outP = smoothstep((end - t) / 0.55);
    return {
      ...base,
      kind: "bed",
      appear: Math.min(inP, outP),
      side: 0,
    };
  }

  if (companion.state === "mine") {
    const inP = smoothstep(t / 0.35);
    const outP = smoothstep((end - t) / 0.35);
    const appear = Math.min(inP, outP);
    const swingPeriod = 0.72;
    const phase = (t % swingPeriod) / swingPeriod;
    // Sync burst with the 0.36s / 0.72s (0.50) downswing impact keyframe.
    const impactPhase = clamp((phase - 0.47) / 0.43, 0, 1);
    const showBurst = phase >= 0.47 && phase <= 0.9 ? impactPhase : 0;

    if (companion.mineTarget === "badge") {
      return {
        ...base,
        kind: "none",
        handheld: "diamond_pickaxe",
        appear,
        side: companion.facing,
        particlePhase: showBurst,
        particleTheme: "badge",
      };
    }

    const cycleProgress = Math.min(0.999, t / Math.max(0.5, end));
    const crackStage = Math.min(3, Math.floor(cycleProgress * 4)) as 0 | 1 | 2 | 3;
    return {
      ...base,
      kind: "grass",
      handheld: "diamond_pickaxe",
      appear,
      side: companion.facing,
      crackStage,
      particlePhase: showBurst,
      particleTheme: "grass",
    };
  }

  if (companion.state === "craft") {
    const inP = smoothstep(t / 0.38);
    const outP = smoothstep((end - t) / 0.38);
    const cycleT = t % 2.2;
    let particlePhase = 0;
    if (cycleT >= 1.2 && cycleT <= 1.46) {
      particlePhase = (cycleT - 1.2) / 0.26;
    } else if (cycleT >= 1.48 && cycleT <= 1.88) {
      particlePhase = (cycleT - 1.48) / 0.4;
    }
    return {
      ...base,
      kind: "workbench",
      appear: Math.min(inP, outP),
      side: companion.facing,
      particlePhase,
      particleTheme: "wood",
    };
  }

  if (companion.state === "chest") {
    const inP = smoothstep(t / 0.45);
    const outP = smoothstep((end - t) / 0.55);
    let lidOpen = 0;
    if (t < 0.55) lidOpen = 0;
    else if (t < 1.0) lidOpen = smoothstep((t - 0.55) / 0.45);
    else if (t < 2.9) lidOpen = 1;
    else if (t < 3.4) lidOpen = 1 - smoothstep((t - 2.9) / 0.5);
    else lidOpen = 0;

    return {
      ...base,
      kind: "chest",
      appear: Math.min(inP, outP),
      side: companion.facing,
      chestLidDeg: lidOpen === 0 ? 0 : 86 * lidOpen,
    };
  }

  return base;
}

export function computePropRenderState(companion: CompanionEntity): PropRenderState {
  const active = computeActivePropRenderState(companion);
  if (active.kind !== "none" || active.handheld !== "none") {
    return active;
  }
  if (companion.exitingProp && companion.exitingProp.appear > 0.01) {
    return {
      ...createBasePropRenderState(companion),
      kind: companion.exitingProp.kind,
      handheld: companion.exitingProp.handheld,
      appear: companion.exitingProp.appear,
      side: companion.exitingProp.side,
      chestLidDeg: companion.exitingProp.chestLidDeg,
      crackStage: companion.exitingProp.crackStage,
    };
  }
  return active;
}
