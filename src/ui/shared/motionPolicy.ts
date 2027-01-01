import type { MotionMode } from "../../domain/userSettings.js";

export interface MotionResolutionOptions {
  motionMode?: MotionMode | null;
  systemPrefersReducedMotion?: boolean;
  doc?: Document | null;
  win?: Window | null;
}

export function resolveReducedMotion(
  motionMode: MotionMode,
  systemPrefersReducedMotion: boolean,
): boolean {
  if (motionMode === "reduce") return true;
  if (motionMode === "standard") return false;
  return systemPrefersReducedMotion;
}

function resolveDocument(options: MotionResolutionOptions): Document | null {
  if (options.doc !== undefined) return options.doc;
  return typeof document === "undefined" ? null : document;
}

function resolveWindow(options: MotionResolutionOptions, doc: Document | null): Window | null {
  if (options.win !== undefined) return options.win;
  return doc?.defaultView ?? (typeof window === "undefined" ? null : window);
}

function readSystemPreference(options: MotionResolutionOptions, win: Window | null): boolean {
  if (options.systemPrefersReducedMotion !== undefined) {
    return options.systemPrefersReducedMotion;
  }
  if (!win || typeof win.matchMedia !== "function") return false;
  return win.matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function isReducedMotion(options: MotionResolutionOptions = {}): boolean {
  const mode = options.motionMode;
  if (mode === "reduce" || mode === "standard") {
    return resolveReducedMotion(mode, false);
  }

  const doc = resolveDocument(options);
  const win = resolveWindow(options, doc);
  const systemPrefersReducedMotion = readSystemPreference(options, win);

  if (mode === "system") {
    return resolveReducedMotion(mode, systemPrefersReducedMotion);
  }

  const attr = doc?.documentElement?.dataset?.motion;
  if (attr === "reduce") return true;
  if (attr === "standard") return false;
  return resolveReducedMotion("system", systemPrefersReducedMotion);
}

export function resolveScrollBehavior(options: MotionResolutionOptions = {}): ScrollBehavior {
  return isReducedMotion(options) ? "auto" : "smooth";
}
