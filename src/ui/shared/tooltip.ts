import { computePosition, flip, offset, shift } from "@floating-ui/dom";

export type TooltipSide = "top" | "bottom" | "left" | "right";

export interface TooltipOptions {
  text: string;
  side?: TooltipSide;
}

const TOOLTIP_ID = "app-tooltip";
const WARM_WINDOW_MS = 300;
const SHOW_DELAY_MS = 400;
const HIDE_GRACE_MS = 120;

let polyfillsRequested = false;

function ensurePolyfills(): void {
  if (polyfillsRequested || typeof HTMLElement === "undefined") return;
  polyfillsRequested = true;

  if (!Object.hasOwn(HTMLElement.prototype, "popover")) {
    void import("@oddbird/popover-polyfill");
  }
  if (
    typeof HTMLButtonElement !== "undefined" &&
    !("interestForElement" in HTMLButtonElement.prototype)
  ) {
    void import("interestfor");
  }
}

function normalizeWhitespace(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

/**
 * Returns true only when tooltip text provides supplemental detail distinct from
 * the trigger's accessible name so screen readers do not announce duplicates.
 */
export function shouldAttachDescribedBy(triggerName: string | null, tooltipText: string): boolean {
  const cleanTip = normalizeWhitespace(tooltipText);
  if (!cleanTip) return false;
  if (triggerName == null) return true;
  const cleanName = normalizeWhitespace(triggerName);
  if (!cleanName) return true;
  return cleanName !== cleanTip;
}

function getAccessibleName(el: HTMLElement): string {
  const labelledBy = el.getAttribute("aria-labelledby");
  if (labelledBy) {
    const parts = labelledBy
      .split(/\s+/)
      .map((id) => document.getElementById(id)?.textContent ?? "")
      .join(" ");
    const clean = normalizeWhitespace(parts);
    if (clean) return clean;
  }
  const ariaLabel = el.getAttribute("aria-label");
  if (ariaLabel) {
    const clean = normalizeWhitespace(ariaLabel);
    if (clean) return clean;
  }
  const text = normalizeWhitespace(el.textContent ?? "");
  if (text) return text;
  const title = el.getAttribute("title");
  return title ? normalizeWhitespace(title) : "";
}

function isHoverNone(): boolean {
  return (
    typeof window !== "undefined" &&
    typeof window.matchMedia === "function" &&
    window.matchMedia("(hover: none)").matches
  );
}

function matchesFocusVisible(el: HTMLElement): boolean {
  try {
    return el.matches(":focus-visible");
  } catch {
    return false;
  }
}

function showPopoverSafe(el: HTMLElement): void {
  try {
    (el as HTMLElement & { showPopover?: () => void }).showPopover?.();
  } catch {
    // Ignore when already open or before polyfill finishes upgrading.
  }
}

function hidePopoverSafe(el: HTMLElement): void {
  try {
    (el as HTMLElement & { hidePopover?: () => void }).hidePopover?.();
  } catch {
    // Ignore when already closed or before polyfill finishes upgrading.
  }
}

async function positionElement(
  target: HTMLElement,
  floating: HTMLElement,
  side: TooltipSide = "bottom",
  isActive: () => boolean = () => true,
): Promise<void> {
  if (!target.isConnected || !floating.isConnected) return;
  floating.style.left = "0px";
  floating.style.top = "0px";
  const result = await computePosition(target, floating, {
    placement: side,
    strategy: "fixed",
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });
  if (isActive() && floating.isConnected) {
    floating.style.left = `${result.x}px`;
    floating.style.top = `${result.y}px`;
  }
}

/**
 * Returns true when an element's inline content overflows its visible content
 * box, including sub-pixel truncation and elements that carry their own padding.
 */
export function isElementOverflowing(target: HTMLElement): boolean {
  if (target.scrollWidth > target.clientWidth) return true;
  if (typeof target.getBoundingClientRect !== "function") return false;
  const doc = target.ownerDocument;
  if (!doc || typeof doc.createRange !== "function") return false;
  const win = doc.defaultView ?? (typeof window !== "undefined" ? window : null);
  if (!win || typeof win.getComputedStyle !== "function") return false;

  const rect = target.getBoundingClientRect();
  const style = win.getComputedStyle(target);
  const padX =
    (Number.parseFloat(style.paddingLeft) || 0) + (Number.parseFloat(style.paddingRight) || 0);
  const borderX =
    (Number.parseFloat(style.borderLeftWidth) || 0) +
    (Number.parseFloat(style.borderRightWidth) || 0);
  const contentWidth = rect.width - padX - borderX;
  if (contentWidth <= 0) return false;

  const range = doc.createRange();
  range.selectNodeContents(target);
  return range.getBoundingClientRect().width > contentWidth + 0.05;
}

const installedRoots = new WeakSet<HTMLElement>();

export function installDelegatedTooltips(root: HTMLElement): () => void {
  if (installedRoots.has(root)) {
    return () => {};
  }
  installedRoots.add(root);
  ensurePolyfills();

  const doc = root.ownerDocument;
  const win = doc.defaultView ?? window;

  let tooltipEl: HTMLElement | null = null;
  let showTimer: number | null = null;
  let hideTimer: number | null = null;
  let lastHiddenTime = 0;
  let currentTarget: HTMLElement | null = null;
  let currentOptions: TooltipOptions | null = null;
  let describedTarget: HTMLElement | null = null;
  let isVisible = false;
  let targetObserver: MutationObserver | null = null;
  let positionSeq = 0;

  const ensureTooltipElement = (): HTMLElement => {
    if (tooltipEl?.isConnected) return tooltipEl;
    const existing = doc.getElementById(TOOLTIP_ID);
    if (existing) {
      tooltipEl = existing;
      return existing;
    }
    const el = doc.createElement("div");
    el.id = TOOLTIP_ID;
    el.className = "tooltip";
    el.setAttribute("role", "tooltip");
    // Use setAttribute before @oddbird/popover-polyfill loads (guidance IDL caveat).
    el.setAttribute("popover", "hint");
    el.addEventListener("pointerenter", cancelHideTimer);
    el.addEventListener("pointerleave", onTooltipPointerLeave);
    doc.body.appendChild(el);
    tooltipEl = el;
    return el;
  };

  const clearShowTimer = () => {
    if (showTimer !== null) {
      win.clearTimeout(showTimer);
      showTimer = null;
    }
  };

  const cancelHideTimer = () => {
    if (hideTimer !== null) {
      win.clearTimeout(hideTimer);
      hideTimer = null;
    }
  };

  const clearDescribedBy = () => {
    if (describedTarget) {
      if (describedTarget.getAttribute("aria-describedby") === TOOLTIP_ID) {
        describedTarget.removeAttribute("aria-describedby");
      }
      describedTarget = null;
    }
  };

  const disconnectObserver = () => {
    if (targetObserver) {
      targetObserver.disconnect();
      targetObserver = null;
    }
  };

  const readTargetOptions = (target: HTMLElement): TooltipOptions | null => {
    const text = target.getAttribute("data-tooltip");
    if (!text) return null;
    const sideAttr = target.getAttribute("data-tooltip-side");
    const side: TooltipSide | undefined =
      sideAttr === "top" || sideAttr === "bottom" || sideAttr === "left" || sideAttr === "right"
        ? sideAttr
        : undefined;
    return { text, side };
  };

  const hideNow = () => {
    positionSeq += 1;
    clearShowTimer();
    cancelHideTimer();
    disconnectObserver();
    clearDescribedBy();

    if (isVisible) {
      lastHiddenTime = Date.now();
      isVisible = false;
    }

    currentTarget = null;
    currentOptions = null;

    if (tooltipEl) {
      hidePopoverSafe(tooltipEl);
    }
  };

  const scheduleHide = () => {
    clearShowTimer();
    cancelHideTimer();
    hideTimer = win.setTimeout(() => {
      hideTimer = null;
      hideNow();
    }, HIDE_GRACE_MS);
  };

  function onTooltipPointerLeave(event: PointerEvent) {
    const next = event.relatedTarget as HTMLElement | null;
    if (currentTarget && next && currentTarget.contains(next)) {
      return;
    }
    scheduleHide();
  }

  const updateTooltipContentAndPosition = (target: HTMLElement, options: TooltipOptions) => {
    const seq = ++positionSeq;
    const el = ensureTooltipElement();
    el.textContent = options.text;
    clearDescribedBy();
    if (!target.hasAttribute("aria-describedby")) {
      const triggerName = getAccessibleName(target);
      if (shouldAttachDescribedBy(triggerName, options.text)) {
        target.setAttribute("aria-describedby", TOOLTIP_ID);
        describedTarget = target;
      }
    }
    showPopoverSafe(el);
    void positionElement(
      target,
      el,
      options.side ?? "bottom",
      () => seq === positionSeq && currentTarget === target && isVisible,
    );
  };

  const showNow = (target: HTMLElement, options: TooltipOptions) => {
    if (!target.isConnected) return;
    cancelHideTimer();
    ensureTooltipElement();

    currentTarget = target;
    currentOptions = options;
    isVisible = true;

    updateTooltipContentAndPosition(target, options);

    disconnectObserver();
    targetObserver = new MutationObserver(() => {
      if (!currentTarget?.isConnected) {
        hideNow();
        return;
      }
      const nextOpts = readTargetOptions(currentTarget);
      if (!nextOpts) {
        hideNow();
        return;
      }
      currentOptions = nextOpts;
      updateTooltipContentAndPosition(currentTarget, nextOpts);
    });
    targetObserver.observe(target, {
      attributes: true,
      attributeFilter: ["data-tooltip", "data-tooltip-side"],
    });
  };

  const scheduleShow = (target: HTMLElement, options: TooltipOptions, immediate = false) => {
    cancelHideTimer();
    if (currentTarget === target && isVisible) return;

    clearShowTimer();
    if (isVisible && currentTarget !== target) {
      disconnectObserver();
      clearDescribedBy();
      showNow(target, options);
      return;
    }

    const delay = immediate || Date.now() - lastHiddenTime < WARM_WINDOW_MS ? 0 : SHOW_DELAY_MS;
    if (delay === 0) {
      showNow(target, options);
    } else {
      showTimer = win.setTimeout(() => {
        showTimer = null;
        showNow(target, options);
      }, delay);
    }
  };

  const getTargetInfo = (el: HTMLElement | null) => {
    const target = el?.closest<HTMLElement>("[data-tooltip]");
    if (!target || !root.contains(target)) return null;
    if (target.hasAttribute("data-tooltip-overflow") && !isElementOverflowing(target)) {
      return null;
    }
    const options = readTargetOptions(target);
    if (!options) return null;
    return { target, options };
  };

  const onPointerOver = (event: Event) => {
    if (isHoverNone()) return;
    const mouseEvent = event as MouseEvent;
    const info = getTargetInfo(mouseEvent.target as HTMLElement | null);
    if (!info) return;

    const related = (mouseEvent.relatedTarget as HTMLElement | null)?.closest<HTMLElement>(
      "[data-tooltip]",
    );
    if (related === info.target) return;

    scheduleShow(info.target, info.options);
  };

  const onPointerOut = (event: Event) => {
    const mouseEvent = event as MouseEvent;
    const target = (mouseEvent.target as HTMLElement | null)?.closest<HTMLElement>(
      "[data-tooltip]",
    );
    if (!target || !root.contains(target)) return;

    const related = mouseEvent.relatedTarget as HTMLElement | null;
    if (related) {
      if (related.closest("[data-tooltip]") === target) return;
      if (tooltipEl && (related === tooltipEl || tooltipEl.contains(related))) return;
    }

    if (currentTarget === target || showTimer !== null) {
      scheduleHide();
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const info = getTargetInfo(event.target as HTMLElement | null);
    if (!info || !matchesFocusVisible(info.target)) return;
    scheduleShow(info.target, info.options, true);
  };

  const onFocusOut = (event: FocusEvent) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-tooltip]");
    if (!target || !root.contains(target)) return;
    if (currentTarget === target || showTimer !== null) {
      hideNow();
    }
  };

  const onGlobalPointerDown = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (tooltipEl && target && (target === tooltipEl || tooltipEl.contains(target))) return;
    if (currentTarget && target && currentTarget.contains(target)) return;
    hideNow();
  };

  const onGlobalKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      hideNow();
    }
  };

  const onGlobalScroll = (event: Event) => {
    const target = event.target as HTMLElement | null;
    if (tooltipEl && target && tooltipEl.contains(target)) return;
    hideNow();
  };

  const onGlobalResize = () => {
    if (currentTarget && currentOptions && isVisible && tooltipEl) {
      const seq = ++positionSeq;
      void positionElement(
        currentTarget,
        tooltipEl,
        currentOptions.side ?? "bottom",
        () => seq === positionSeq && currentTarget !== null && isVisible,
      );
    }
  };

  // Safari `popover="hint"` fallback for declarative toggletips (switches hint -> auto on open).
  let needsHintFallback = false;
  if (Object.hasOwn(HTMLElement.prototype, "popover")) {
    const probe = doc.createElement("div");
    probe.setAttribute("popover", "hint");
    needsHintFallback = (probe as HTMLElement & { popover?: string }).popover !== "hint";
  }

  const onDocumentBeforeToggle = (event: Event) => {
    if (!needsHintFallback) return;
    const toggleEvent = event as Event & { newState?: string };
    const target = event.target as (HTMLElement & { popover?: string }) | null;
    if (toggleEvent.newState !== "open" || !target?.id) return;
    if (target.getAttribute("popover") !== "hint") return;
    const escapedId = CSS.escape(target.id);
    if (doc.querySelector(`[popovertarget="${escapedId}"]`)) {
      target.popover = "auto";
    }
  };

  const onDocumentToggle = (event: Event) => {
    const toggleEvent = event as Event & { newState?: string };
    const target = event.target as HTMLElement | null;
    if (!target?.id) return;
    const escapedId = CSS.escape(target.id);
    const isOpen = toggleEvent.newState === "open";

    const triggers = doc.querySelectorAll<HTMLElement>(
      `[popovertarget="${escapedId}"], [interestfor="${escapedId}"]`,
    );
    let primaryTrigger: HTMLElement | null = null;
    triggers.forEach((trigger) => {
      if (!primaryTrigger) primaryTrigger = trigger;
      if (trigger.hasAttribute("popovertarget")) {
        trigger.setAttribute("aria-expanded", String(isOpen));
      }
    });

    if (
      isOpen &&
      primaryTrigger &&
      target.classList.contains("toggletip") &&
      !win.CSS?.supports?.("position-area", "block-end")
    ) {
      void positionElement(primaryTrigger, target, "bottom", () => {
        try {
          return target.matches(":popover-open");
        } catch {
          return target.classList.contains(":popover-open");
        }
      });
    }
  };

  root.addEventListener("pointerover", onPointerOver);
  root.addEventListener("pointerout", onPointerOut);
  root.addEventListener("focusin", onFocusIn);
  root.addEventListener("focusout", onFocusOut);

  win.addEventListener("pointerdown", onGlobalPointerDown, true);
  win.addEventListener("keydown", onGlobalKeyDown, true);
  win.addEventListener("scroll", onGlobalScroll, true);
  win.addEventListener("resize", onGlobalResize);
  doc.addEventListener("beforetoggle", onDocumentBeforeToggle, true);
  doc.addEventListener("toggle", onDocumentToggle, true);

  return () => {
    hideNow();
    root.removeEventListener("pointerover", onPointerOver);
    root.removeEventListener("pointerout", onPointerOut);
    root.removeEventListener("focusin", onFocusIn);
    root.removeEventListener("focusout", onFocusOut);
    win.removeEventListener("pointerdown", onGlobalPointerDown, true);
    win.removeEventListener("keydown", onGlobalKeyDown, true);
    win.removeEventListener("scroll", onGlobalScroll, true);
    win.removeEventListener("resize", onGlobalResize);
    doc.removeEventListener("beforetoggle", onDocumentBeforeToggle, true);
    doc.removeEventListener("toggle", onDocumentToggle, true);
    tooltipEl?.removeEventListener("pointerenter", cancelHideTimer);
    tooltipEl?.removeEventListener("pointerleave", onTooltipPointerLeave);
    tooltipEl?.remove();
    tooltipEl = null;
    installedRoots.delete(root);
  };
}
