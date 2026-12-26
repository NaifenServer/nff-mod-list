import {
  clamp,
  createZeroPose,
  LOOK_AT_CURSOR_STATES,
  lerp,
  REACTIVE_STATES,
} from "../constants.js";
import type { CompanionEntity, CompanionPose, CompanionState } from "../types.js";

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
