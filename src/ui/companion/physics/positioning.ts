import { clamp, getGrabHandOffsetY } from "../constants.js";
import type { AnchorHandle, CompanionEntity, RectLike } from "../types.js";
import { detachToFall } from "./anchor.js";
import { setState } from "./state.js";

export function detachCompanionOnViewChange(companion: CompanionEntity): void {
  if (companion.anchorEl) {
    companion.anchorEl = null;
    if (companion.surface !== "floor") {
      detachToFall(companion, 0, -10);
    }
  }
}

export function syncCompanionOnResize(
  companion: CompanionEntity,
  sRect: RectLike,
  actorW: number,
  actorH: number,
): void {
  if (companion.anchorEl?.isConnected) {
    const top = companion.anchorEl.getBoundingClientRect().top - sRect.top;
    if (companion.state === "edge_grab") {
      companion.y = clamp(top - getGrabHandOffsetY(actorH), 0, Math.max(0, sRect.height - actorH));
    } else if (companion.state === "climb_down") {
      companion.y = clamp(companion.y, 0, Math.max(0, sRect.height - actorH));
    } else {
      companion.y = top - actorH;
    }
  } else if (companion.surface === "floor") {
    companion.y = Math.max(0, sRect.height - actorH);
  }
  const maxX = Math.max(0, sRect.width - actorW);
  const maxY = Math.max(0, sRect.height - actorH);
  companion.x = clamp(companion.x, 0, maxX);
  if (companion.y > maxY) {
    companion.y = maxY;
    if (companion.surface === "air") {
      companion.anchorEl = null;
      companion.surface = "floor";
      companion.vy = 0;
    }
  }
  if (companion.y < 0) companion.y = 0;
}

export function placeCompanionOnInitialSurface(
  companion: CompanionEntity,
  sRect: RectLike,
  scrollEl: AnchorHandle | null,
  scrollRect: RectLike | null,
  actorW: number,
  actorH: number,
  startIdle: boolean,
): void {
  if (scrollEl && scrollRect) {
    const top = scrollRect.top - sRect.top;
    if (top >= actorH + 6 && scrollRect.width > 80) {
      companion.anchorEl = scrollEl;
      companion.surface = "ledge";
      companion.x = Math.min(
        sRect.width - actorW - 8,
        scrollRect.left - sRect.left + Math.min(scrollRect.width - actorW - 16, 120),
      );
      companion.y = top - actorH;
      setState(companion, startIdle ? "idle" : "walk");
      return;
    }
  }
  companion.anchorEl = null;
  companion.surface = "floor";
  companion.x = Math.max(12, sRect.width - actorW - 20);
  companion.y = Math.max(0, sRect.height - actorH);
  setState(companion, startIdle ? "idle" : "walk");
}
