import type { MotionMode } from "../../../domain/userSettings.js";

export const COLLAPSED_ROW_SETTLE_MS = 180;

export interface RowTogglePlan {
  expanded: boolean;
  collapsedAnimation: boolean;
}

export function resolveRowTogglePlan(expanded: boolean): RowTogglePlan {
  if (expanded) {
    return { expanded: false, collapsedAnimation: true };
  }
  return { expanded: true, collapsedAnimation: false };
}

export function shouldRestoreRowToggleFocus(activeEl: HTMLElement | null, rowId: string): boolean {
  if (activeEl === null) return false;
  return (
    activeEl.dataset.rowToggle === rowId ||
    Boolean(activeEl.closest("tr")?.querySelector(`[data-row-toggle="${CSS.escape(rowId)}"]`))
  );
}

export function isInteractiveRowClickTarget(target: EventTarget | null): boolean {
  return Boolean((target as HTMLElement | null)?.closest("a, button"));
}

export function resolveRowScrollBehavior(
  motionMode: MotionMode,
  systemPrefersReducedMotion: boolean,
): ScrollBehavior {
  const reduce = motionMode === "reduce" || (motionMode === "system" && systemPrefersReducedMotion);
  return reduce ? "auto" : "smooth";
}
