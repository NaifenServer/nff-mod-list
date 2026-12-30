import { hasRunningAncestorAnimation, isReducedMotion } from "./motion.js";
import { createSpring, type SpringScheduler, snapSpring, stepSpring } from "./spring.js";

const RING_OFFSET = 2;

function matchesFocusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return false;
  }
}

function shouldSkipTarget(el: HTMLElement): boolean {
  if (el.getAttribute("role") === "combobox" && el.closest(".dialogContent")) return true;
  if (el.closest("[data-focus-ring]")) return true;
  return false;
}

function promotePopover(el: HTMLElement): void {
  try {
    if (typeof el.showPopover === "function") {
      if (el.matches(":popover-open")) {
        el.hidePopover();
      }
      el.showPopover();
    }
  } catch {
    // Fallback to fixed z-index positioning when Popover API is unavailable.
  }
}

function hidePopover(el: HTMLElement): void {
  try {
    if (typeof el.hidePopover === "function" && el.matches(":popover-open")) {
      el.hidePopover();
    }
  } catch {
    // Ignore when already closed or unsupported.
  }
}

export function installSpringFocusRing(doc: Document, scheduler: SpringScheduler): () => void {
  const win = doc.defaultView ?? window;
  const root = doc.documentElement;
  const ring = doc.createElement("div");
  ring.setAttribute("data-focus-ring", "");
  ring.setAttribute("aria-hidden", "true");
  if (Object.hasOwn(HTMLElement.prototype, "popover")) {
    ring.setAttribute("popover", "manual");
  }
  doc.body.appendChild(ring);
  root.classList.add("has-spring-focus");

  const x = createSpring(0, 0.18, 0.86);
  const y = createSpring(0, 0.18, 0.86);
  const w = createSpring(0, 0.18, 0.86);
  const h = createSpring(0, 0.18, 0.86);
  const r = createSpring(6, 0.18, 0.86);

  let activeTarget: HTMLElement | null = null;
  let visible = false;
  let trackingAncestorMotion = false;
  let snapWhileTracking = false;
  let trackingDeadline = 0;

  const computeMetrics = (
    target: HTMLElement,
  ): { tx: number; ty: number; tw: number; th: number; targetRadius: number } | null => {
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;

    const style = win.getComputedStyle(target);
    const parsedRadius = Number.parseFloat(style.borderTopLeftRadius) || 0;
    const isMc = root.dataset.activeView === "minecraft";
    const clampedInner = Math.min(parsedRadius, Math.min(rect.width, rect.height) / 2);
    const targetRadius = isMc ? 0 : clampedInner > 0 ? clampedInner + RING_OFFSET : 4;

    return {
      tx: rect.left - RING_OFFSET,
      ty: rect.top - RING_OFFSET,
      tw: rect.width + RING_OFFSET * 2,
      th: rect.height + RING_OFFSET * 2,
      targetRadius,
    };
  };

  const applyFrame = () => {
    ring.style.transform = `translate3d(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px, 0)`;
    ring.style.width = `${Math.max(0, w.value).toFixed(2)}px`;
    ring.style.height = `${Math.max(0, h.value).toFixed(2)}px`;
    ring.style.borderRadius = `${Math.max(0, r.value).toFixed(2)}px`;
  };

  const ro =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          if (visible && activeTarget) {
            measureAndMove(activeTarget, true);
          }
        })
      : null;

  const hide = () => {
    if (activeTarget) ro?.unobserve(activeTarget);
    visible = false;
    activeTarget = null;
    trackingAncestorMotion = false;
    snapWhileTracking = false;
    ring.removeAttribute("data-active");
    ring.style.opacity = "0";
    scheduler.remove(ticker);
    hidePopover(ring);
  };

  const ticker = (dt: number): boolean => {
    if (!visible || !activeTarget) return false;
    if (trackingAncestorMotion) {
      if (!activeTarget.isConnected || !matchesFocusVisible(activeTarget)) {
        hide();
        return false;
      }
      const metrics = computeMetrics(activeTarget);
      if (!metrics) {
        hide();
        return false;
      }
      const stillAnimating =
        performance.now() < trackingDeadline && hasRunningAncestorAnimation(activeTarget);
      if (snapWhileTracking || isReducedMotion(doc, win)) {
        snapSpring(x, metrics.tx);
        snapSpring(y, metrics.ty);
        snapSpring(w, metrics.tw);
        snapSpring(h, metrics.th);
        snapSpring(r, metrics.targetRadius);
        applyFrame();
        if (!stillAnimating) {
          trackingAncestorMotion = false;
          snapWhileTracking = false;
          return false;
        }
        return true;
      }
      x.target = metrics.tx;
      y.target = metrics.ty;
      w.target = metrics.tw;
      h.target = metrics.th;
      r.target = metrics.targetRadius;
      const a = stepSpring(x, dt);
      const b = stepSpring(y, dt);
      const c = stepSpring(w, dt);
      const d = stepSpring(h, dt);
      const e = stepSpring(r, dt);
      applyFrame();
      if (!stillAnimating) {
        trackingAncestorMotion = false;
        snapWhileTracking = false;
      }
      return stillAnimating || a || b || c || d || e;
    }
    if (isReducedMotion(doc, win)) {
      snapSpring(x);
      snapSpring(y);
      snapSpring(w);
      snapSpring(h);
      snapSpring(r);
      applyFrame();
      return false;
    }
    const a = stepSpring(x, dt);
    const b = stepSpring(y, dt);
    const c = stepSpring(w, dt);
    const d = stepSpring(h, dt);
    const e = stepSpring(r, dt);
    applyFrame();
    return a || b || c || d || e;
  };

  const startTrackingAncestorMotion = (snap: boolean) => {
    trackingAncestorMotion = true;
    snapWhileTracking = snapWhileTracking || snap;
    trackingDeadline = performance.now() + 1000;
    scheduler.add(ticker);
  };

  const measureAndMove = (target: HTMLElement, snap: boolean) => {
    const metrics = computeMetrics(target);
    if (!metrics) {
      hide();
      return;
    }

    if (snap || isReducedMotion(doc, win)) {
      snapSpring(x, metrics.tx);
      snapSpring(y, metrics.ty);
      snapSpring(w, metrics.tw);
      snapSpring(h, metrics.th);
      snapSpring(r, metrics.targetRadius);
      applyFrame();
      if (!trackingAncestorMotion) {
        scheduler.remove(ticker);
      }
    } else {
      x.target = metrics.tx;
      y.target = metrics.ty;
      w.target = metrics.tw;
      h.target = metrics.th;
      r.target = metrics.targetRadius;
      scheduler.add(ticker);
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const target = event.target as HTMLElement | null;
    if (!target || !(target instanceof HTMLElement)) {
      hide();
      return;
    }
    if (shouldSkipTarget(target) || !matchesFocusVisible(target)) {
      hide();
      return;
    }

    const wasHidden = !visible;
    if (activeTarget && activeTarget !== target) {
      ro?.unobserve(activeTarget);
    }
    trackingAncestorMotion = false;
    snapWhileTracking = false;
    activeTarget = target;
    visible = true;
    ro?.observe(target);
    ring.setAttribute("data-active", "");
    promotePopover(ring);
    ring.style.opacity = "1";
    measureAndMove(target, wasHidden);
    if (visible && hasRunningAncestorAnimation(target)) {
      startTrackingAncestorMotion(wasHidden);
    }
  };

  const onAncestorMotionStart = (event: Event) => {
    if (!visible || !activeTarget) return;
    if (event.target instanceof Node && event.target.contains(activeTarget)) {
      startTrackingAncestorMotion(true);
    }
  };

  const onAncestorMotionEnd = (event: Event) => {
    if (!visible || !activeTarget) return;
    if (event.target instanceof Node && event.target.contains(activeTarget)) {
      measureAndMove(activeTarget, true);
      if (activeTarget && !hasRunningAncestorAnimation(activeTarget)) {
        trackingAncestorMotion = false;
        snapWhileTracking = false;
      }
    }
  };

  const onFocusOut = () => {
    queueMicrotask(() => {
      const next = doc.activeElement;
      if (
        !next ||
        !(next instanceof HTMLElement) ||
        shouldSkipTarget(next) ||
        !matchesFocusVisible(next)
      ) {
        hide();
      }
    });
  };

  const onPointerDown = () => {
    if (activeTarget && !matchesFocusVisible(activeTarget)) {
      hide();
    }
  };

  const onLayoutChange = () => {
    if (!visible || !activeTarget) return;
    if (!activeTarget.isConnected || !matchesFocusVisible(activeTarget)) {
      hide();
      return;
    }
    const rect = activeTarget.getBoundingClientRect();
    if (
      rect.bottom < 0 ||
      rect.top > win.innerHeight ||
      rect.right < 0 ||
      rect.left > win.innerWidth
    ) {
      hide();
      return;
    }
    measureAndMove(activeTarget, true);
  };

  doc.addEventListener("focusin", onFocusIn, true);
  doc.addEventListener("focusout", onFocusOut, true);
  doc.addEventListener("animationstart", onAncestorMotionStart, true);
  doc.addEventListener("transitionstart", onAncestorMotionStart, true);
  doc.addEventListener("animationend", onAncestorMotionEnd, true);
  doc.addEventListener("animationcancel", onAncestorMotionEnd, true);
  doc.addEventListener("transitionend", onAncestorMotionEnd, true);
  doc.addEventListener("transitioncancel", onAncestorMotionEnd, true);
  win.addEventListener("pointerdown", onPointerDown, true);
  win.addEventListener("scroll", onLayoutChange, true);
  win.addEventListener("resize", onLayoutChange);

  return () => {
    scheduler.remove(ticker);
    ro?.disconnect();
    trackingAncestorMotion = false;
    snapWhileTracking = false;
    doc.removeEventListener("focusin", onFocusIn, true);
    doc.removeEventListener("focusout", onFocusOut, true);
    doc.removeEventListener("animationstart", onAncestorMotionStart, true);
    doc.removeEventListener("transitionstart", onAncestorMotionStart, true);
    doc.removeEventListener("animationend", onAncestorMotionEnd, true);
    doc.removeEventListener("animationcancel", onAncestorMotionEnd, true);
    doc.removeEventListener("transitionend", onAncestorMotionEnd, true);
    doc.removeEventListener("transitioncancel", onAncestorMotionEnd, true);
    win.removeEventListener("pointerdown", onPointerDown, true);
    win.removeEventListener("scroll", onLayoutChange, true);
    win.removeEventListener("resize", onLayoutChange);
    hidePopover(ring);
    ring.remove();
    root.classList.remove("has-spring-focus");
  };
}
