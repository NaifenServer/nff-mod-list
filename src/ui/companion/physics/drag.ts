import { clamp } from "../constants.js";
import type { CompanionEntity } from "../types.js";
import { detachToFall } from "./anchor.js";
import { setState } from "./state.js";

export function beginPointerDrag(
  companion: CompanionEntity,
  pointerX: number,
  pointerY: number,
  actorW: number,
  actorH: number,
): void {
  companion.drag.pointerX = pointerX;
  companion.drag.pointerY = pointerY;
  if (
    companion.state === "fall" ||
    companion.state === "land" ||
    companion.state === "edge_grab" ||
    companion.state === "climb_down"
  ) {
    companion.anchorEl = null;
    companion.surface = "air";
    setState(companion, "dragged");
  } else {
    companion.drag.startX = companion.x + actorW / 2;
    companion.drag.startY = companion.y + actorH / 2;
    companion.drag.springX = 0;
    companion.drag.springY = 0;
    companion.drag.springVx = 0;
    companion.drag.springVy = 0;
    companion.drag.resistTime = 0;
    companion.drag.resistTension = 0;
    setState(companion, "resist_drag");
  }
}

export function updatePointerDrag(
  companion: CompanionEntity,
  pointerX: number,
  pointerY: number,
): void {
  if (companion.state !== "resist_drag" && companion.state !== "dragged") return;
  companion.drag.pointerX = pointerX;
  companion.drag.pointerY = pointerY;
}

export function endPointerDrag(companion: CompanionEntity): boolean {
  if (companion.state === "resist_drag") {
    companion.drag.resistTension = 0;
    setState(companion, companion.surface.startsWith("wall") ? "climb" : "idle");
    return true;
  }
  if (companion.state === "dragged") {
    const flingVx = clamp(companion.drag.vx * 0.75, -420, 420);
    const flingVy = clamp(companion.drag.vy * 0.75, -360, 240);
    detachToFall(companion, flingVx, flingVy);
  }
  return false;
}

export function cancelPointerDrag(companion: CompanionEntity): boolean {
  if (companion.state === "resist_drag") {
    companion.drag.resistTension = 0;
    setState(companion, companion.surface.startsWith("wall") ? "climb" : "idle");
    return true;
  }
  if (companion.state === "dragged") {
    detachToFall(companion, 0, 0);
  }
  return false;
}
