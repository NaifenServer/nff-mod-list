import { isReducedMotion } from "./motion.js";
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

  const applyFrame = () => {
    ring.style.transform = `translate3d(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px, 0)`;
    ring.style.width = `${Math.max(0, w.value).toFixed(2)}px`;
    ring.style.height = `${Math.max(0, h.value).toFixed(2)}px`;
    ring.style.borderRadius = `${Math.max(0, r.value).toFixed(2)}px`;
  };

  const ticker = (dt: number): boolean => {
    if (!visible || !activeTarget) return false;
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

  const hide = () => {
    visible = false;
    activeTarget = null;
    ring.removeAttribute("data-active");
    ring.style.opacity = "0";
    scheduler.remove(ticker);
    hidePopover(ring);
  };

  const measureAndMove = (target: HTMLElement, snap: boolean) => {
    const rect = target.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) {
      hide();
      return;
    }

    const style = win.getComputedStyle(target);
    const parsedRadius = Number.parseFloat(style.borderTopLeftRadius) || 0;
    const isMc = root.dataset.activeView === "minecraft";
    const clampedInner = Math.min(parsedRadius, Math.min(rect.width, rect.height) / 2);
    const targetRadius = isMc ? 0 : clampedInner > 0 ? clampedInner + RING_OFFSET : 4;

    const tx = rect.left - RING_OFFSET;
    const ty = rect.top - RING_OFFSET;
    const tw = rect.width + RING_OFFSET * 2;
    const th = rect.height + RING_OFFSET * 2;

    if (snap || isReducedMotion(doc, win)) {
      snapSpring(x, tx);
      snapSpring(y, ty);
      snapSpring(w, tw);
      snapSpring(h, th);
      snapSpring(r, targetRadius);
      applyFrame();
      scheduler.remove(ticker);
    } else {
      x.target = tx;
      y.target = ty;
      w.target = tw;
      h.target = th;
      r.target = targetRadius;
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
    activeTarget = target;
    visible = true;
    ring.setAttribute("data-active", "");
    promotePopover(ring);
    ring.style.opacity = "1";
    measureAndMove(target, wasHidden);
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
  win.addEventListener("pointerdown", onPointerDown, true);
  win.addEventListener("scroll", onLayoutChange, true);
  win.addEventListener("resize", onLayoutChange);

  return () => {
    scheduler.remove(ticker);
    doc.removeEventListener("focusin", onFocusIn, true);
    doc.removeEventListener("focusout", onFocusOut, true);
    win.removeEventListener("pointerdown", onPointerDown, true);
    win.removeEventListener("scroll", onLayoutChange, true);
    win.removeEventListener("resize", onLayoutChange);
    hidePopover(ring);
    ring.remove();
    root.classList.remove("has-spring-focus");
  };
}
