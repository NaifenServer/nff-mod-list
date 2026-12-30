import { hasRunningAncestorAnimation, isReducedMotion } from "./motion.js";
import { createSpring, type SpringScheduler, snapSpring, stepSpring } from "./spring.js";

const TEXT_INPUT_TYPES = new Set(["text", "search", "url", "email", ""]);

const MIRROR_STYLE_PROPS = [
  "fontFamily",
  "fontSize",
  "fontWeight",
  "fontStyle",
  "fontFeatureSettings",
  "fontSizeAdjust",
  "lineHeight",
  "letterSpacing",
  "wordSpacing",
  "paddingTop",
  "paddingRight",
  "paddingBottom",
  "paddingLeft",
  "borderTopWidth",
  "borderRightWidth",
  "borderBottomWidth",
  "borderLeftWidth",
  "boxSizing",
  "textAlign",
  "textIndent",
  "textTransform",
  "direction",
  "tabSize",
  "wordBreak",
  "overflowWrap",
  "lineBreak",
  "textSpacingTrim",
  "textAutospace",
] as const;

type EditableControl = HTMLInputElement | HTMLTextAreaElement;

function isEligibleInput(el: EventTarget | null): el is EditableControl {
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    if (el.readOnly || el.disabled) return false;
    return TEXT_INPUT_TYPES.has((el.type || "text").toLowerCase());
  }
  return false;
}

function promotePopover(el: HTMLElement): void {
  try {
    if (typeof el.showPopover === "function") {
      if (el.matches(":popover-open")) el.hidePopover();
      el.showPopover();
    }
  } catch {
    // Fallback to fixed z-index positioning.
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

export function installSpringCaret(doc: Document, scheduler: SpringScheduler): () => void {
  const win = doc.defaultView ?? window;

  const caretEl = doc.createElement("div");
  caretEl.setAttribute("data-spring-caret-bar", "");
  caretEl.setAttribute("aria-hidden", "true");
  if (Object.hasOwn(HTMLElement.prototype, "popover")) {
    caretEl.setAttribute("popover", "manual");
  }
  doc.body.appendChild(caretEl);

  const mirror = doc.createElement("div");
  mirror.setAttribute("aria-hidden", "true");
  Object.assign(mirror.style, {
    position: "fixed",
    top: "-9999px",
    left: "-9999px",
    visibility: "hidden",
    pointerEvents: "none",
    overflow: "hidden",
    contain: "layout style",
  });
  doc.body.appendChild(mirror);

  const x = createSpring(0, 0.08, 0.9);
  const y = createSpring(0, 0.08, 0.9);
  const h = createSpring(16, 0.12, 0.9);

  let activeInput: EditableControl | null = null;
  let isComposing = false;
  let blinkTimer: number | null = null;
  let blinkInterval: number | null = null;
  let fontSyncRafId: number | null = null;
  let visible = false;
  let trackingAncestorMotion = false;
  let trackingDeadline = 0;

  const clearBlink = () => {
    if (blinkTimer !== null) {
      win.clearTimeout(blinkTimer);
      blinkTimer = null;
    }
    if (blinkInterval !== null) {
      win.clearInterval(blinkInterval);
      blinkInterval = null;
    }
  };

  const resetBlink = () => {
    clearBlink();
    if (!visible) return;
    caretEl.style.opacity = "1";
    if (isReducedMotion(doc, win)) return;
    blinkTimer = win.setTimeout(() => {
      let on = false;
      caretEl.style.opacity = "0";
      blinkInterval = win.setInterval(() => {
        on = !on;
        caretEl.style.opacity = on ? "1" : "0";
      }, 530);
    }, 500);
  };

  const applyFrame = () => {
    caretEl.style.transform = `translate3d(${x.value.toFixed(2)}px, ${y.value.toFixed(2)}px, 0)`;
    caretEl.style.height = `${Math.max(8, h.value).toFixed(2)}px`;
  };

  const ticker = (dt: number): boolean => {
    if (!visible || !activeInput || isComposing) {
      trackingAncestorMotion = false;
      return false;
    }
    if (trackingAncestorMotion) {
      if (!activeInput.isConnected) {
        hideCaret();
        return false;
      }
      const pos = measureCaret(activeInput);
      if (!pos) {
        hideCaret();
        return false;
      }
      snapSpring(x, pos.cx);
      snapSpring(y, pos.cy);
      snapSpring(h, pos.ch);
      applyFrame();
      const stillAnimating =
        performance.now() < trackingDeadline && hasRunningAncestorAnimation(activeInput);
      if (!stillAnimating) {
        trackingAncestorMotion = false;
        return false;
      }
      return true;
    }
    if (isReducedMotion(doc, win)) {
      snapSpring(x);
      snapSpring(y);
      snapSpring(h);
      applyFrame();
      return false;
    }
    const a = stepSpring(x, dt);
    const b = stepSpring(y, dt);
    const c = stepSpring(h, dt);
    applyFrame();
    return a || b || c;
  };

  const hideCaret = () => {
    visible = false;
    trackingAncestorMotion = false;
    clearBlink();
    caretEl.removeAttribute("data-active");
    caretEl.style.opacity = "0";
    scheduler.remove(ticker);
    hidePopover(caretEl);
  };

  const measureCaret = (input: EditableControl): { cx: number; cy: number; ch: number } | null => {
    const start = input.selectionStart;
    const end = input.selectionEnd;
    if (start === null || end === null || start !== end) return null;

    const style = win.getComputedStyle(input);
    const inputRect = input.getBoundingClientRect();
    if (inputRect.width <= 0 || inputRect.height <= 0) return null;

    for (const prop of MIRROR_STYLE_PROPS) {
      const value = style.getPropertyValue(prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`));
      mirror.style.setProperty(
        prop.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`),
        value,
      );
    }

    const isTextArea = input instanceof HTMLTextAreaElement;
    mirror.style.width = `${inputRect.width}px`;
    mirror.style.height = isTextArea ? `${inputRect.height}px` : "auto";
    mirror.style.whiteSpace = isTextArea ? "pre-wrap" : "pre";
    mirror.style.borderStyle = "solid";

    mirror.textContent = input.value.slice(0, start);
    const marker = doc.createElement("span");
    marker.textContent = input.value.slice(start, start + 1) || "\u200b";
    mirror.appendChild(marker);

    const mirrorRect = mirror.getBoundingClientRect();
    const markerRect = marker.getBoundingClientRect();
    const fontSize = Number.parseFloat(style.fontSize) || 14;
    const caretHeight = Math.max(
      fontSize * 1.15,
      Math.min(markerRect.height || fontSize * 1.2, inputRect.height),
    );

    const relLeft = markerRect.left - mirrorRect.left - input.scrollLeft;
    const relTop = isTextArea
      ? markerRect.top - mirrorRect.top - input.scrollTop
      : (inputRect.height - caretHeight) / 2;

    if (relLeft < 0 || relLeft > inputRect.width + 2) return null;

    return {
      cx: inputRect.left + relLeft,
      cy: inputRect.top + relTop,
      ch: caretHeight,
    };
  };

  const syncCaret = (snap: boolean) => {
    if (!activeInput?.isConnected) {
      hideCaret();
      return;
    }

    if (isComposing) {
      activeInput.setAttribute("data-spring-caret", "composing");
      hideCaret();
      return;
    }

    activeInput.setAttribute("data-spring-caret", "active");
    const pos = measureCaret(activeInput);
    if (!pos) {
      hideCaret();
      return;
    }

    const wasHidden = !visible;
    visible = true;
    caretEl.setAttribute("data-active", "");
    promotePopover(caretEl);
    caretEl.style.backgroundColor = win.getComputedStyle(activeInput).color;

    if (snap || wasHidden || isReducedMotion(doc, win)) {
      snapSpring(x, pos.cx);
      snapSpring(y, pos.cy);
      snapSpring(h, pos.ch);
      applyFrame();
      if (!trackingAncestorMotion) {
        scheduler.remove(ticker);
      }
    } else {
      x.target = pos.cx;
      y.target = pos.cy;
      h.target = pos.ch;
      scheduler.add(ticker);
    }
    resetBlink();
  };

  const detachActiveListeners = (input: EditableControl) => {
    input.removeAttribute("data-spring-caret");
    input.removeEventListener("compositionstart", onCompositionStart);
    input.removeEventListener("compositionupdate", onCompositionUpdate);
    input.removeEventListener("compositionend", onCompositionEnd);
    input.removeEventListener("input", onInput);
    input.removeEventListener("keydown", onKey);
    input.removeEventListener("keyup", onKey);
    input.removeEventListener("click", onMove);
    input.removeEventListener("select", onMove);
    input.removeEventListener("scroll", onSnapMove);
  };

  const onCompositionStart = () => {
    isComposing = true;
    if (activeInput) {
      activeInput.setAttribute("data-spring-caret", "composing");
    }
    hideCaret();
  };

  const onCompositionUpdate = () => {
    isComposing = true;
    hideCaret();
  };

  const onCompositionEnd = () => {
    isComposing = false;
    queueMicrotask(() => syncCaret(true));
  };

  const onInput = (event: Event) => {
    if ((event as InputEvent).isComposing) {
      isComposing = true;
      activeInput?.setAttribute("data-spring-caret", "composing");
      hideCaret();
      return;
    }
    syncCaret(false);
  };

  const onKey = (event: Event) => {
    if ((event as KeyboardEvent).isComposing) {
      isComposing = true;
      activeInput?.setAttribute("data-spring-caret", "composing");
      hideCaret();
      return;
    }
    queueMicrotask(() => syncCaret(false));
  };

  const onMove = () => queueMicrotask(() => syncCaret(false));
  const onSnapMove = () => syncCaret(true);

  const ro =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          if (activeInput && !isComposing) syncCaret(true);
        })
      : null;

  const onFocusIn = (event: FocusEvent) => {
    if (!isEligibleInput(event.target)) return;
    if (activeInput && activeInput !== event.target) {
      ro?.unobserve(activeInput);
      detachActiveListeners(activeInput);
    }
    activeInput = event.target;
    isComposing = false;
    activeInput.addEventListener("compositionstart", onCompositionStart);
    activeInput.addEventListener("compositionupdate", onCompositionUpdate);
    activeInput.addEventListener("compositionend", onCompositionEnd);
    activeInput.addEventListener("input", onInput);
    activeInput.addEventListener("keydown", onKey);
    activeInput.addEventListener("keyup", onKey);
    activeInput.addEventListener("click", onMove);
    activeInput.addEventListener("select", onMove);
    activeInput.addEventListener("scroll", onSnapMove);
    ro?.observe(activeInput);
    trackingAncestorMotion = false;
    syncCaret(true);
    if (activeInput && visible && hasRunningAncestorAnimation(activeInput)) {
      trackingAncestorMotion = true;
      trackingDeadline = performance.now() + 1000;
      scheduler.add(ticker);
    }
  };

  const onAncestorMotionStart = (event: Event) => {
    if (!activeInput || isComposing || !visible) return;
    if (event.target instanceof Node && event.target.contains(activeInput)) {
      trackingAncestorMotion = true;
      trackingDeadline = performance.now() + 1000;
      scheduler.add(ticker);
    }
  };

  const onAncestorMotionEnd = (event: Event) => {
    if (!activeInput || isComposing) return;
    if (event.target instanceof Node && event.target.contains(activeInput)) {
      syncCaret(true);
      if (activeInput && !hasRunningAncestorAnimation(activeInput)) {
        trackingAncestorMotion = false;
      }
    }
  };

  const onFocusOut = (event: FocusEvent) => {
    if (activeInput && event.target === activeInput) {
      ro?.unobserve(activeInput);
      detachActiveListeners(activeInput);
      activeInput = null;
      isComposing = false;
      hideCaret();
    }
  };

  const onFontDone = () => {
    if (!activeInput || isComposing || fontSyncRafId !== null) return;
    fontSyncRafId = win.requestAnimationFrame(() => {
      fontSyncRafId = null;
      if (activeInput && !isComposing) syncCaret(true);
    });
  };

  doc.addEventListener("focusin", onFocusIn, true);
  doc.addEventListener("focusout", onFocusOut, true);
  doc.addEventListener("animationstart", onAncestorMotionStart, true);
  doc.addEventListener("transitionstart", onAncestorMotionStart, true);
  doc.addEventListener("animationend", onAncestorMotionEnd, true);
  doc.addEventListener("animationcancel", onAncestorMotionEnd, true);
  doc.addEventListener("transitionend", onAncestorMotionEnd, true);
  doc.addEventListener("transitioncancel", onAncestorMotionEnd, true);
  win.addEventListener("scroll", onSnapMove, true);
  win.addEventListener("resize", onSnapMove);
  doc.fonts?.addEventListener?.("loadingdone", onFontDone);

  return () => {
    scheduler.remove(ticker);
    trackingAncestorMotion = false;
    clearBlink();
    if (fontSyncRafId !== null) {
      win.cancelAnimationFrame(fontSyncRafId);
      fontSyncRafId = null;
    }
    ro?.disconnect();
    if (activeInput) {
      detachActiveListeners(activeInput);
      activeInput = null;
    }
    doc.removeEventListener("focusin", onFocusIn, true);
    doc.removeEventListener("focusout", onFocusOut, true);
    doc.removeEventListener("animationstart", onAncestorMotionStart, true);
    doc.removeEventListener("transitionstart", onAncestorMotionStart, true);
    doc.removeEventListener("animationend", onAncestorMotionEnd, true);
    doc.removeEventListener("animationcancel", onAncestorMotionEnd, true);
    doc.removeEventListener("transitionend", onAncestorMotionEnd, true);
    doc.removeEventListener("transitioncancel", onAncestorMotionEnd, true);
    win.removeEventListener("scroll", onSnapMove, true);
    win.removeEventListener("resize", onSnapMove);
    doc.fonts?.removeEventListener?.("loadingdone", onFontDone);
    hidePopover(caretEl);
    caretEl.remove();
    mirror.remove();
  };
}
