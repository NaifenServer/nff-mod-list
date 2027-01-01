import { type AnimationPackMap, sampleChannel } from "../assets/animation.js";
import {
  ACTOR_H,
  ACTOR_W,
  type CompanionEntity,
  type CompanionPose,
  type CompanionState,
  clamp,
  createZeroPose,
  type EmoteDescriptor,
  LOCOMOTION_STATES,
  LOOK_AT_CURSOR_STATES,
  lerp,
  type PropRenderState,
  REACTIVE_STATES,
  STATE_BASE_YAW,
  smoothstep,
} from "./types.js";

const POSITION_POSE_KEYS: ReadonlySet<keyof CompanionPose> = new Set([
  "bodyX",
  "bodyZ",
  "bobY",
  "headY",
  "headZ",
  "torsoY",
  "armY",
]);

const PITCH_STAGE_KEYS: ReadonlySet<keyof CompanionPose> = new Set(["bodyRx", "bodyX", "bodyZ"]);

const HIP_STAGE_KEYS: ReadonlySet<keyof CompanionPose> = new Set([
  "bobY",
  "lLegRx",
  "rLegRx",
  "lShinRx",
  "rShinRx",
]);

export function resetPoseTransition(companion: CompanionEntity, pose: CompanionPose): void {
  companion.poseBlend.fromPose = null;
  companion.poseBlend.elapsed = 0;
  companion.poseBlend.initialized = false;
  companion.poseBlend.offsets = null;
  companion.poseBlend.vels = null;
  companion.poseBlend.stageMode = "none";
  companion.poseBlend.postureShift = false;
  companion.exitingProp = null;
  companion.pose = { ...pose };
  companion.poseVel = createZeroPose();
}

function computeAdaptiveTransitionDuration(
  from: CompanionPose,
  target: CompanionPose,
  next: CompanionState,
): number {
  const bodyPitchDelta = Math.abs(target.bodyRx - from.bodyRx);
  const bodyYawDelta = Math.abs(target.bodyRy - from.bodyRy);
  const bodyRollDelta = Math.abs(target.bodyRz - from.bodyRz);
  const rootShift = Math.hypot(
    target.bodyX - from.bodyX,
    (target.bobY - from.bobY) * 1.3,
    target.bodyZ - from.bodyZ,
  );
  const limbDelta = Math.max(
    Math.abs(target.lArmRx - from.lArmRx),
    Math.abs(target.rArmRx - from.rArmRx),
    Math.abs(target.lLegRx - from.lLegRx),
    Math.abs(target.rLegRx - from.rLegRx),
    Math.abs(target.lShinRx - from.lShinRx),
    Math.abs(target.rShinRx - from.rShinRx),
    Math.abs(target.torsoRx - from.torsoRx) * 1.4,
    Math.abs(target.headRx - from.headRx) * 0.8,
    Math.abs(target.headRy - from.headRy) * 0.8,
  );
  const intensity = clamp(
    Math.max(
      bodyPitchDelta / 90,
      bodyYawDelta / 120,
      bodyRollDelta / 45,
      rootShift / 22,
      limbDelta / 135,
    ),
    0,
    1.5,
  );

  if (next === "land") return clamp(0.08 + intensity * 0.06, 0.08, 0.14);
  if (next === "mount_wall") return clamp(0.14 + intensity * 0.1, 0.14, 0.24);
  if (next === "mantle" || next === "edge_grab" || next === "climb_down") {
    return clamp(0.16 + intensity * 0.1, 0.16, 0.26);
  }
  if (REACTIVE_STATES.has(next)) return clamp(0.11 + intensity * 0.14, 0.11, 0.28);
  if (next === "t_bag") return clamp(0.16 + intensity * 0.24, 0.16, 0.44);
  return clamp(0.28 + intensity * 0.3, 0.28, 0.72);
}

function evalInertialOffset(x0: number, v0: number, duration: number, u: number): number {
  const s = 1 - u;
  const s3 = s * s * s;
  const u2 = u * u;
  return s3 * (x0 * (1 + 3 * u + 6 * u2) + v0 * duration * (u + 3 * u2));
}

export function blendPose(companion: CompanionEntity, target: CompanionPose, dt: number): void {
  const keys = Object.keys(target) as Array<keyof CompanionPose>;
  const blend = companion.poseBlend;
  if (blend.fromPose) {
    if (!blend.initialized) {
      const from = blend.fromPose;
      const duration = computeAdaptiveTransitionDuration(from, target, companion.state);
      blend.duration = duration;

      const fromProne = Math.abs(from.bodyRx) > 40;
      const toProne = Math.abs(target.bodyRx) > 40;
      const fromSit = from.bobY > 10 && !fromProne;
      const toSit = target.bobY > 10 && !toProne;
      const stageMode =
        fromProne && toSit ? "prone_to_sit" : fromSit && toProne ? "sit_to_prone" : "none";
      blend.stageMode = stageMode;
      blend.postureShift =
        Math.abs(target.bobY - from.bobY) > 8 || Math.abs(target.bodyRx - from.bodyRx) > 25;

      const offsets = createZeroPose();
      const vels = createZeroPose();
      for (const k of keys) {
        const rawX0 = from[k] - target[k];
        const x0 = Number.isFinite(rawX0) ? rawX0 : 0;
        offsets[k] = x0;
        const delayedByStage =
          (stageMode === "prone_to_sit" && HIP_STAGE_KEYS.has(k)) ||
          (stageMode === "sit_to_prone" && PITCH_STAGE_KEYS.has(k));
        if (duration <= 0.16 || k === "scaleY" || delayedByStage) {
          vels[k] = 0;
        } else {
          let vt = companion.poseVel[k] * duration;
          if (!Number.isFinite(vt)) vt = 0;
          if (x0 * vt < 0) {
            const limit = 1.5 * Math.abs(x0);
            vt = clamp(vt, -limit, limit);
          } else {
            const maxFollow = POSITION_POSE_KEYS.has(k)
              ? Math.min(4, Math.abs(x0) * 0.25)
              : Math.min(20, Math.max(4, Math.abs(x0) * 0.3));
            vt = clamp(vt, -maxFollow, maxFollow);
          }
          const nextVel = vt / duration;
          vels[k] = Number.isFinite(nextVel) ? nextVel : 0;
        }
      }
      blend.offsets = offsets;
      blend.vels = vels;
      blend.initialized = true;
    }

    blend.elapsed += dt;
    if (blend.elapsed < blend.duration && blend.offsets && blend.vels) {
      const duration = Math.max(0.001, blend.duration);
      const u = clamp(blend.elapsed / duration, 0, 1);
      const offsets = blend.offsets;
      const vels = blend.vels;
      const stageMode = blend.stageMode;
      for (const k of keys) {
        let uk = u;
        if (stageMode === "prone_to_sit") {
          if (PITCH_STAGE_KEYS.has(k)) uk = clamp(u / 0.72, 0, 1);
          else if (HIP_STAGE_KEYS.has(k)) uk = clamp((u - 0.22) / 0.78, 0, 1);
        } else if (stageMode === "sit_to_prone") {
          if (HIP_STAGE_KEYS.has(k)) uk = clamp(u / 0.68, 0, 1);
          else if (PITCH_STAGE_KEYS.has(k)) uk = clamp((u - 0.22) / 0.78, 0, 1);
        }
        const prev = companion.pose[k];
        const candidate = target[k] + evalInertialOffset(offsets[k], vels[k], duration, uk);
        const nextVal = Number.isFinite(candidate) ? candidate : Number.isFinite(prev) ? prev : 0;
        companion.pose[k] = nextVal;
        const nextVel = dt > 0.0005 ? (nextVal - prev) / dt : 0;
        companion.poseVel[k] = Number.isFinite(nextVel) ? nextVel : 0;
      }
      return;
    }

    blend.fromPose = null;
    blend.initialized = false;
    blend.offsets = null;
    blend.vels = null;
    blend.stageMode = "none";
    blend.postureShift = false;
  }

  const headAlpha = 1 - Math.exp(-8 * dt);
  const yawAlpha = 1 - Math.exp(-9 * dt);
  const smoothHead = LOOK_AT_CURSOR_STATES.has(companion.state);
  const smoothYaw = !REACTIVE_STATES.has(companion.state);
  for (const k of keys) {
    const prev = companion.pose[k];
    let nextVal = target[k];
    if (smoothHead && (k === "headRx" || k === "headRy")) {
      nextVal = lerp(prev, target[k], headAlpha);
    } else if (
      smoothYaw &&
      (k === "bodyRy" || k === "bodyX") &&
      Math.abs(target[k] - prev) > 0.05
    ) {
      nextVal = lerp(prev, target[k], yawAlpha);
    }
    const safeNextVal = Number.isFinite(nextVal) ? nextVal : Number.isFinite(prev) ? prev : 0;
    companion.pose[k] = safeNextVal;
    const nextVel = dt > 0.0005 ? (safeNextVal - prev) / dt : 0;
    companion.poseVel[k] = Number.isFinite(nextVel) ? nextVel : 0;
  }
}

export function getEmoteDescriptor(companion: CompanionEntity, timeSec: number): EmoteDescriptor {
  if (companion.state === "wave" || companion.state === "greet") {
    return { kind: "bubble", key: "greet" };
  }
  if (companion.state === "shush") {
    return { kind: "bubble", key: "shush" };
  }
  if (
    companion.state === "doze" ||
    companion.state === "snooze_1" ||
    companion.state === "snooze_2"
  ) {
    const count = ((Math.floor(timeSec * 1.6) % 3) + 1) as 1 | 2 | 3;
    return { kind: "doze", count };
  }
  if (companion.state === "sleep") {
    const end = Math.max(2.2, companion.nextDecision);
    if (companion.stateTime >= 1.15 && companion.stateTime < end - 0.55) {
      const count = ((Math.floor(timeSec * 1.6) % 3) + 1) as 1 | 2 | 3;
      return { kind: "doze", count };
    }
    return { kind: "none" };
  }
  return { kind: "none" };
}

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

export function computeTargetPose(
  companion: CompanionEntity,
  clips: AnimationPackMap,
  opts?: { lookAtCursor?: boolean; reducedMotion?: boolean; actorW?: number; actorH?: number },
): CompanionPose {
  const target: CompanionPose = {
    bodyX: 0,
    bodyZ: 0,
    bodyRy: (STATE_BASE_YAW[companion.state] ?? 54) * companion.facing,
    bodyRx: 0,
    bodyRz: 0,
    bobY: 0,
    scaleY: 1,
    headRx: 0,
    headRy: 0,
    headRz: 0,
    headY: 0,
    headZ: 0,
    torsoRx: 0,
    torsoRy: 0,
    torsoRz: 0,
    torsoY: 0,
    lArmRx: 0,
    rArmRx: 0,
    lArmRy: 0,
    rArmRy: 0,
    lArmRz: 0,
    rArmRz: 0,
    armY: 0,
    lLegRx: 0,
    rLegRx: 0,
    lLegRy: 0,
    rLegRy: 0,
    lLegRz: 0,
    rLegRz: 0,
    lShinRx: 0,
    rShinRx: 0,
  };

  if (opts?.reducedMotion) {
    target.bodyRy = 24 * companion.facing;
    return target;
  }

  const normalizedKey = companion.state.replace(/-/g, "_");
  const clip =
    clips[companion.state] ??
    clips[normalizedKey] ??
    clips[`animation.player.${companion.state}`] ??
    clips[`animation.player.${normalizedKey}`] ??
    clips.idle ??
    null;

  const activeTime =
    LOCOMOTION_STATES.has(companion.state) && companion.animTime > 0
      ? companion.animTime
      : companion.stateTime;

  const sampleT = clip
    ? clip.loop
      ? activeTime % clip.length
      : Math.min(clip.length, activeTime)
    : 0;

  if (companion.state === "crawl") {
    target.bodyX = -26 * companion.facing;
    target.bobY = -2;
  } else if (companion.state === "mount_wall" || companion.state === "climb") {
    target.bodyRy = companion.surface === "wall-left" ? -84 : 84;
  } else if (companion.state === "mantle") {
    target.bodyRy = companion.moveTransition.nextFacing === 1 ? 32 : -32;
  } else if (companion.state === "edge_grab") {
    target.bodyRy = companion.grabHand === "right" ? -18 : 18;
  } else if (companion.state === "climb_down") {
    target.bodyRy = companion.grabHand === "right" ? -22 : 22;
  } else if (companion.state === "resist_drag") {
    const pullDx = companion.drag.pointerX - companion.drag.startX;
    target.bodyRy = companion.surface.startsWith("wall")
      ? companion.surface === "wall-left"
        ? -84
        : 84
      : pullDx >= 0
        ? -36
        : 36;
    target.bodyRz = clamp(-pullDx * 0.22, -18, 18);
  } else if (companion.state === "dragged") {
    target.bodyRy = 18;
    target.bodyRz = clamp(-companion.drag.vx * 0.05, -24, 24);
  }

  if (clip?.bones) {
    const loop = clip.loop;
    const rPos = sampleChannel(clip.bones.root?.position, sampleT, loop);
    const rRot = sampleChannel(clip.bones.root?.rotation, sampleT, loop);
    if (rPos) {
      target.bodyX += rPos[0];
      target.bobY += rPos[1];
      target.bodyZ += rPos[2];
    }
    if (rRot) {
      target.bodyRx += rRot[0];
      target.bodyRy += rRot[1];
      target.bodyRz += rRot[2];
    }

    const hRot = sampleChannel(clip.bones.head?.rotation, sampleT, loop);
    const hPos = sampleChannel(clip.bones.head?.position, sampleT, loop);
    if (hRot) {
      target.headRx = hRot[0];
      target.headRy = hRot[1];
      target.headRz = hRot[2];
    }
    if (hPos) {
      target.headY = hPos[1];
      target.headZ = hPos[2];
    }

    const tRot = sampleChannel(clip.bones.torso?.rotation, sampleT, loop);
    const tPos = sampleChannel(clip.bones.torso?.position, sampleT, loop);
    if (tRot) {
      target.torsoRx = tRot[0];
      target.torsoRy = tRot[1];
      target.torsoRz = tRot[2];
    }
    if (tPos) target.torsoY = tPos[1];

    const laRot = sampleChannel(clip.bones.leftArm?.rotation, sampleT, loop);
    const laPos = sampleChannel(clip.bones.leftArm?.position, sampleT, loop);
    if (laRot) {
      target.lArmRx = laRot[0];
      target.lArmRy = laRot[1];
      target.lArmRz = laRot[2];
    }
    if (laPos) target.armY = laPos[1];

    const raRot = sampleChannel(clip.bones.rightArm?.rotation, sampleT, loop);
    const raPos = sampleChannel(clip.bones.rightArm?.position, sampleT, loop);
    if (raRot) {
      target.rArmRx = raRot[0];
      target.rArmRy = raRot[1];
      target.rArmRz = raRot[2];
    }
    if (raPos && !laPos) target.armY = raPos[1];

    const llRot = sampleChannel(clip.bones.leftLeg?.rotation, sampleT, loop);
    const rlRot = sampleChannel(clip.bones.rightLeg?.rotation, sampleT, loop);
    if (llRot) {
      target.lLegRx = llRot[0];
      target.lLegRy = llRot[1];
      target.lLegRz = llRot[2];
    }
    if (rlRot) {
      target.rLegRx = rlRot[0];
      target.rLegRy = rlRot[1];
      target.rLegRz = rlRot[2];
    }

    const lbRot = sampleChannel(clip.bones.leftLegBend?.rotation, sampleT, loop);
    const rbRot = sampleChannel(clip.bones.rightLegBend?.rotation, sampleT, loop);
    if (lbRot) target.lShinRx = lbRot[0];
    if (rbRot) target.rShinRx = rbRot[0];
  }

  if (companion.state === "mine" && companion.mineTarget === "badge") {
    const actorH = opts?.actorH ?? ACTOR_H;
    const shoulderY = companion.y + actorH * 0.42;
    const dy = companion.mineTargetY - shoulderY;
    const aimPitch = clamp(-dy * 0.65, -24, 34);
    target.rArmRx += aimPitch * 0.9;
    target.headRx += aimPitch * 0.7;
    target.torsoRx += aimPitch * 0.35;
  }

  if (companion.state === "edge_grab" || companion.state === "climb_down") {
    if (companion.grabHand === "left") {
      const prevLArmRx = target.lArmRx;
      const prevLArmRy = target.lArmRy;
      const prevLArmRz = target.lArmRz;
      target.lArmRx = target.rArmRx;
      target.lArmRy = -target.rArmRy;
      target.lArmRz = -target.rArmRz;
      target.rArmRx = prevLArmRx;
      target.rArmRy = -prevLArmRy;
      target.rArmRz = -prevLArmRz;

      const prevLLegRx = target.lLegRx;
      const prevLLegRy = target.lLegRy;
      const prevLLegRz = target.lLegRz;
      target.lLegRx = target.rLegRx;
      target.lLegRy = -target.rLegRy;
      target.lLegRz = -target.rLegRz;
      target.rLegRx = prevLLegRx;
      target.rLegRy = -prevLLegRy;
      target.rLegRz = -prevLLegRz;

      const prevLShinRx = target.lShinRx;
      target.lShinRx = target.rShinRx;
      target.rShinRx = prevLShinRx;

      target.bodyRz = -target.bodyRz;
      target.torsoRy = -target.torsoRy;
      target.torsoRz = -target.torsoRz;
      target.headRy = -target.headRy;
      target.headRz = -target.headRz;
    }
    if (companion.state === "edge_grab") {
      target.bodyRz = clamp(target.bodyRz + companion.grabSwingAngle, -32, 32);
    }
  }

  if (companion.state === "sleep") {
    const t = companion.stateTime;
    const end = Math.max(2.2, companion.nextDecision);
    const wakeStart = end - 0.55;
    let lieFactor = 0;
    if (t < 0.65) {
      lieFactor = 0;
    } else if (t < 1.15) {
      lieFactor = smoothstep((t - 0.65) / 0.5);
    } else if (t < wakeStart) {
      lieFactor = 1;
    } else {
      lieFactor = 1 - smoothstep((t - wakeStart) / 0.55);
    }
    target.bodyRx = 84 * lieFactor;
    target.bodyRy = lerp(companion.facing * 24, companion.facing * 104, lieFactor);
    target.bodyX = 23 * companion.facing * lieFactor;
    target.bodyZ = -5.7 * lieFactor;
    target.bobY = -16.5 * lieFactor + (lieFactor > 0.9 ? Math.sin(t * 2.1) * 0.6 : 0);
    if (lieFactor < 0.35) {
      target.lArmRx *= lieFactor / 0.35;
      target.rArmRx *= lieFactor / 0.35;
      target.lLegRx = 0;
      target.rLegRx = 0;
      target.lShinRx = 0;
      target.rShinRx = 0;
    }
  }

  const lookAtCursor = opts?.lookAtCursor ?? true;
  if (lookAtCursor) {
    const actorW = opts?.actorW ?? ACTOR_W;
    const actorH = opts?.actorH ?? ACTOR_H;
    const cx = companion.x + actorW / 2;
    const cy = companion.y + Math.round(14 * (actorH / ACTOR_H));
    const distCursor = Math.hypot(companion.hoverX - cx, companion.hoverY - cy);
    if (distCursor < 220 && LOOK_AT_CURSOR_STATES.has(companion.state)) {
      target.headRy = clamp((companion.hoverX - cx) * 0.2, -32, 32);
      target.headRx = clamp(-(companion.hoverY - cy) * 0.1, -16, 16);
    }
  }

  return target;
}
