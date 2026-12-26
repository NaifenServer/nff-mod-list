import { sampleChannel } from "../animation/compiler.js";
import type { AnimationPackMap } from "../animation/types.js";
import {
  ACTOR_H,
  ACTOR_W,
  clamp,
  LOCOMOTION_STATES,
  LOOK_AT_CURSOR_STATES,
  lerp,
  STATE_BASE_YAW,
  smoothstep,
} from "../constants.js";
import type { CompanionEntity, CompanionPose } from "../types.js";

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
