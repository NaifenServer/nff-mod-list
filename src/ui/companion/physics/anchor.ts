import type { AnchorHandle, CompanionEntity, RectLike, SurfaceSnapshot } from "../types.js";
import { setState } from "./state.js";

export function resetAnchorTracking(companion: CompanionEntity): void {
  companion.anchorTracking.trackedEl = null;
  companion.anchorTracking.lastTop = null;
  companion.anchorTracking.scrollMoveAccum = 0;
}

export function trackAnchorElement(companion: CompanionEntity, el: AnchorHandle | null): void {
  companion.anchorTracking.trackedEl = el;
  companion.anchorTracking.lastTop = el?.isConnected ? el.getBoundingClientRect().top : null;
  companion.anchorTracking.scrollMoveAccum = 0;
}

interface SyncAnchorOptions {
  anchor: AnchorHandle | null;
  surfaces: SurfaceSnapshot;
  scrollReact: boolean;
  dt: number;
  accumulateScroll: boolean;
  disconnectDetachVx: number;
}

export function syncAnchoredSurface(
  companion: CompanionEntity,
  opts: SyncAnchorOptions,
): RectLike | null {
  const { anchor, surfaces, scrollReact, dt, accumulateScroll, disconnectDetachVx } = opts;
  if (!anchor?.isConnected) {
    detachToFall(companion, disconnectDetachVx, 0);
    return null;
  }
  const r = anchor.getBoundingClientRect();
  const clip = surfaces.getScrollClipForElement(anchor);
  const tracking = companion.anchorTracking;
  if (tracking.trackedEl !== anchor) {
    tracking.trackedEl = anchor;
    tracking.lastTop = r.top;
    tracking.scrollMoveAccum = 0;
  }
  const platformDy = tracking.lastTop !== null ? r.top - tracking.lastTop : 0;
  tracking.lastTop = r.top;

  if (clip && (r.top < clip.top - 4 || r.top > clip.bottom + 4)) {
    detachToFall(companion, companion.facing * 16, 0);
    return null;
  }

  if (scrollReact && clip !== null) {
    if (accumulateScroll) {
      tracking.scrollMoveAccum =
        Math.abs(platformDy) >= 0.5
          ? tracking.scrollMoveAccum + Math.abs(platformDy)
          : Math.max(0, tracking.scrollMoveAccum - 42 * dt);
    }
    if (Math.abs(platformDy) >= 8 || (accumulateScroll && tracking.scrollMoveAccum >= 14)) {
      detachToFall(companion, companion.facing * 16, 0);
      return null;
    }
  }

  return r;
}

export function detachToFall(companion: CompanionEntity, vx = 0, vy = -25): void {
  companion.anchorEl = null;
  resetAnchorTracking(companion);
  companion.ignoreLandingEl = null;
  companion.wantClimbEdge = null;
  companion.surface = "air";
  companion.vx = vx;
  companion.vy = vy;
  setState(companion, "fall");
}
