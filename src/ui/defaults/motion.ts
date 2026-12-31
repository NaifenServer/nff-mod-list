export function isReducedMotion(
  doc: Document | null = typeof document === "undefined" ? null : document,
  win: Window | null = typeof window === "undefined" ? null : window,
): boolean {
  const motion = doc?.documentElement.dataset.motion;
  if (motion === "reduce") return true;
  if (motion === "standard") return false;
  if (!win || typeof win.matchMedia !== "function") return false;
  return win.matchMedia("(prefers-reduced-motion: reduce)").matches;
}
