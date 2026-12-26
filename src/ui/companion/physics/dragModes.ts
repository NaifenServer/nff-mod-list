import { HIDDEN_TETHER } from "../constants.js";
import type { CompanionEntity, RectLike, TetherRenderState } from "../types.js";
import { setState } from "./state.js";

export function updateDragSpring(companion: CompanionEntity, dt: number): void {
  const drag = companion.drag;
  if (companion.state !== "resist_drag") {
    if (
      Math.abs(drag.springX) > 0.05 ||
      Math.abs(drag.springY) > 0.05 ||
      Math.abs(drag.springVx) > 0.5 ||
      Math.abs(drag.springVy) > 0.5
    ) {
      drag.springVx += (-drag.springX * 180 - drag.springVx * 18) * dt;
      drag.springVy += (-drag.springY * 180 - drag.springVy * 18) * dt;
      drag.springX += drag.springVx * dt;
      drag.springY += drag.springVy * dt;
    } else {
      drag.springX = 0;
      drag.springY = 0;
      drag.springVx = 0;
      drag.springVy = 0;
    }
  }
}

export function stepResistDrag(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
): TetherRenderState {
  const drag = companion.drag;
  const dx = drag.pointerX - drag.startX;
  const dy = drag.pointerY - drag.startY;
  const dist = Math.hypot(dx, dy);

  if (dist > 14) {
    drag.resistTime += dt;
    const pullRatio = Math.min(1, (dist - 14) / 76);
    const timeRatio = Math.min(1, drag.resistTime / 0.72);
    drag.resistTension = Math.min(1, Math.max(pullRatio, timeRatio * 0.85));
  } else {
    drag.resistTime = Math.max(0, drag.resistTime - dt * 2);
    drag.resistTension = Math.max(0, drag.resistTension - dt * 3);
  }

  const maxSlip = 14 + drag.resistTension * 10;
  const targetX = dist > 1 ? Math.max(-maxSlip, Math.min(maxSlip, dx * 0.24)) : 0;
  const targetY = dist > 1 ? Math.max(-maxSlip * 0.75, Math.min(maxSlip * 0.5, dy * 0.2)) : 0;

  const stiffness = 210;
  const damping = 18;
  drag.springVx += ((targetX - drag.springX) * stiffness - drag.springVx * damping) * dt;
  drag.springVy += ((targetY - drag.springY) * stiffness - drag.springVy * damping) * dt;
  drag.springX += drag.springVx * dt;
  drag.springY += drag.springVy * dt;

  const anchorY = companion.surface.startsWith("wall") ? drag.startY : companion.y + actorH - 4;

  if (drag.resistTension >= 1 || dist > 92) {
    companion.x = companion.x + drag.springX;
    companion.y = companion.y + drag.springY;
    drag.springX = 0;
    drag.springY = 0;
    drag.springVx = 0;
    drag.springVy = 0;
    drag.vx = (drag.pointerX - (companion.x + actorW / 2)) * 5.5;
    drag.vy = (drag.pointerY - (companion.y + actorH / 2)) * 5.5;
    companion.anchorEl = null;
    companion.wantClimbEdge = null;
    companion.surface = "air";
    drag.resistTension = 0;
    setState(companion, "dragged");
    return HIDDEN_TETHER;
  }

  return {
    visible: dist > 12,
    x1: drag.startX,
    y1: anchorY,
    x2: drag.pointerX,
    y2: drag.pointerY,
    color: drag.resistTension > 0.72 ? "var(--companion-tether-warn)" : "var(--companion-tether)",
    opacity: dist > 12 ? Number((0.25 + drag.resistTension * 0.55).toFixed(2)) : 0,
  };
}

export function stepDragged(
  companion: CompanionEntity,
  dt: number,
  actorW: number,
  actorH: number,
  sRect: RectLike,
  floorY: number,
): TetherRenderState {
  const drag = companion.drag;
  const tx = Math.max(0, Math.min(sRect.width - actorW, drag.pointerX - actorW / 2));
  const ty = Math.max(0, Math.min(floorY, drag.pointerY - actorH / 2));
  drag.vx += ((tx - companion.x) * 260 - drag.vx * 22) * dt;
  drag.vy += ((ty - companion.y) * 260 - drag.vy * 22) * dt;
  companion.x += drag.vx * dt;
  companion.y += drag.vy * dt;
  companion.x = Math.max(0, Math.min(sRect.width - actorW, companion.x));
  companion.y = Math.max(0, Math.min(floorY, companion.y));
  return HIDDEN_TETHER;
}
