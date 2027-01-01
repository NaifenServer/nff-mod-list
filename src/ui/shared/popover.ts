import { autoUpdate, computePosition, flip, offset, type Placement, shift } from "@floating-ui/dom";

type PopoverElement = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

export interface AnchoredPopoverPosition {
  x: number;
  y: number;
  width: number | null;
}

export interface AnchoredPopoverOptions {
  popoverEl: HTMLElement;
  referenceEl: HTMLElement;
  observeEl?: HTMLElement | null;
  focusReturnEl?: HTMLElement | null;
  ignoreReferenceEl?: boolean;
  ignoreOutsideEls?: readonly (HTMLElement | null | undefined)[];
  placement: Placement;
  offsetPx: number;
  shiftPadding: number;
  measureWidth?: (referenceEl: HTMLElement, observeEl: HTMLElement) => number | null;
  onPosition: (position: AnchoredPopoverPosition) => void;
  onClose: () => void;
  focusInitial?: (popoverEl: HTMLElement) => void;
  onKeyDown?: (event: KeyboardEvent, popoverEl: HTMLElement) => void;
}

export function showPopoverSafe(el: HTMLElement): void {
  try {
    (el as PopoverElement).showPopover?.();
  } catch {
    // Ignore when already open or before polyfill finishes upgrading.
  }
}

export function promotePopoverSafe(el: HTMLElement): void {
  try {
    const pop = el as PopoverElement;
    if (typeof pop.showPopover === "function") {
      if (el.matches(":popover-open")) {
        pop.hidePopover?.();
      }
      pop.showPopover();
    }
  } catch {
    // Fallback to fixed z-index positioning when Popover API is unavailable.
  }
}

export function hidePopoverSafe(el: HTMLElement): void {
  try {
    const pop = el as PopoverElement;
    if (typeof pop.hidePopover === "function" && el.matches(":popover-open")) {
      pop.hidePopover();
    }
  } catch {
    // Ignore when already closed or before polyfill finishes upgrading.
  }
}

/**
 * Attaches top-layer lifecycle, Floating-UI positioning, outside-click dismiss,
 * and Escape/keyboard handling to a manual popover element.
 */
export function attachAnchoredPopover(options: AnchoredPopoverOptions): () => void {
  const {
    popoverEl,
    referenceEl,
    observeEl,
    focusReturnEl,
    ignoreReferenceEl = true,
    ignoreOutsideEls,
    placement,
    offsetPx,
    shiftPadding,
    measureWidth,
    onPosition,
    onClose,
    focusInitial,
    onKeyDown: onKeyDownDelegate,
  } = options;

  const observed = observeEl ?? referenceEl;
  const win = popoverEl.ownerDocument?.defaultView ?? globalThis.window;
  let disposed = false;

  showPopoverSafe(popoverEl);
  focusInitial?.(popoverEl);

  const update = async () => {
    if (disposed) return;
    let measured: number | null = null;
    if (measureWidth) {
      measured = measureWidth(referenceEl, observed);
      const nextWidth = measured !== null ? `${measured}px` : "";
      if (popoverEl.style.width !== nextWidth) {
        popoverEl.style.width = nextWidth;
      }
    }
    const result = await computePosition(referenceEl, popoverEl, {
      placement,
      strategy: "fixed",
      middleware: [offset(offsetPx), flip(), shift({ padding: shiftPadding })],
    });
    if (disposed) return;
    onPosition({ x: result.x, y: result.y, width: measured });
  };

  const stopAutoUpdate = autoUpdate(observed, popoverEl, () => {
    void update();
  });

  const onPointerDown = (event: PointerEvent) => {
    const target = event.target as Node | null;
    if (!target) return;
    if (popoverEl.contains(target) || (ignoreReferenceEl && referenceEl.contains(target))) return;
    if (ignoreOutsideEls?.some((el) => el?.contains(target))) return;
    onClose();
  };

  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === "Escape") {
      event.preventDefault();
      event.stopPropagation();
      onClose();
      (focusReturnEl ?? referenceEl).focus();
      return;
    }
    onKeyDownDelegate?.(event, popoverEl);
  };

  win?.addEventListener("pointerdown", onPointerDown, true);
  win?.addEventListener("keydown", onKeyDown, true);

  return () => {
    disposed = true;
    stopAutoUpdate();
    win?.removeEventListener("pointerdown", onPointerDown, true);
    win?.removeEventListener("keydown", onKeyDown, true);
    hidePopoverSafe(popoverEl);
  };
}
