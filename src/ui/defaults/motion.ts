export interface AnimationLike {
  playState?: string;
  effect?: { getComputedTiming?: () => { iterations?: number } } | null;
}

export interface ElementWithAnimations {
  parentElement: ElementWithAnimations | null;
  getAnimations?: () => readonly AnimationLike[];
}

export function isFiniteActiveAnimation(anim: AnimationLike): boolean {
  if (anim.playState !== "running" && anim.playState !== "pending") return false;
  return anim.effect?.getComputedTiming?.().iterations !== Infinity;
}

export function hasRunningAncestorAnimation(el: ElementWithAnimations | null): boolean {
  let curr: ElementWithAnimations | null = el;
  while (curr) {
    const anims = curr.getAnimations?.();
    if (anims?.some(isFiniteActiveAnimation)) return true;
    curr = curr.parentElement;
  }
  return false;
}

export function installAncestorMotionListeners(
  doc: Document,
  onStart: (target: Node) => void,
  onEnd: (target: Node) => void,
): () => void {
  const handleStart = (event: Event) => {
    if (event.target instanceof Node) onStart(event.target);
  };
  const handleEnd = (event: Event) => {
    if (event.target instanceof Node) onEnd(event.target);
  };
  doc.addEventListener("animationstart", handleStart, true);
  doc.addEventListener("transitionstart", handleStart, true);
  doc.addEventListener("animationend", handleEnd, true);
  doc.addEventListener("animationcancel", handleEnd, true);
  doc.addEventListener("transitionend", handleEnd, true);
  doc.addEventListener("transitioncancel", handleEnd, true);
  return () => {
    doc.removeEventListener("animationstart", handleStart, true);
    doc.removeEventListener("transitionstart", handleStart, true);
    doc.removeEventListener("animationend", handleEnd, true);
    doc.removeEventListener("animationcancel", handleEnd, true);
    doc.removeEventListener("transitionend", handleEnd, true);
    doc.removeEventListener("transitioncancel", handleEnd, true);
  };
}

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
