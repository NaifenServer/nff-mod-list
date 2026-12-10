import { computePosition, flip, offset, shift } from "@floating-ui/dom";
import type { ActionReturn } from "svelte/action";
import { getFloatingLayer } from "./floatingLayer.js";

export interface TooltipOptions {
  text: string;
  hotkey?: string;
  side?: "top" | "bottom" | "left" | "right";
}

let tooltipElement: HTMLElement | null = null;
let showTimer: number | null = null;
let lastHiddenTime = 0;
let currentTarget: HTMLElement | null = null;
let currentOptions: TooltipOptions | null = null;
let isVisible = false;
let globalCleanup: (() => void) | null = null;

const installedRoots = new WeakSet<HTMLElement>();

function getTooltipElement(): HTMLElement {
  if (tooltipElement) {
    return tooltipElement;
  }
  const el = document.createElement("div");
  el.className = "tooltip";
  el.setAttribute("role", "tooltip");
  el.style.position = "fixed";
  tooltipElement = el;
  return el;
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

async function updatePosition(
  target: HTMLElement,
  side: "top" | "bottom" | "left" | "right" = "bottom",
): Promise<void> {
  const el = tooltipElement;
  if (!el || !target.isConnected) return;

  const result = await computePosition(target, el, {
    placement: side,
    strategy: "fixed",
    middleware: [offset(6), flip(), shift({ padding: 8 })],
  });

  if (tooltipElement && currentTarget === target && isVisible) {
    tooltipElement.style.left = `${result.x}px`;
    tooltipElement.style.top = `${result.y}px`;
  }
}

function renderContent(options: TooltipOptions): void {
  const el = getTooltipElement();
  el.replaceChildren();
  el.appendChild(document.createTextNode(options.text));
}

function attachGlobalListeners(): void {
  detachGlobalListeners();

  const onPointerDown = () => hideTooltip();
  const onKeyDown = (e: KeyboardEvent) => {
    if (e.key === "Escape") hideTooltip();
  };
  const onScroll = () => hideTooltip();
  const onResize = () => {
    if (currentTarget && currentOptions && isVisible) {
      void updatePosition(currentTarget, currentOptions.side ?? "bottom");
    }
  };

  window.addEventListener("pointerdown", onPointerDown, true);
  window.addEventListener("keydown", onKeyDown, true);
  window.addEventListener("scroll", onScroll, true);
  window.addEventListener("resize", onResize);

  globalCleanup = () => {
    window.removeEventListener("pointerdown", onPointerDown, true);
    window.removeEventListener("keydown", onKeyDown, true);
    window.removeEventListener("scroll", onScroll, true);
    window.removeEventListener("resize", onResize);
  };
}

function detachGlobalListeners(): void {
  if (globalCleanup) {
    globalCleanup();
    globalCleanup = null;
  }
}

function showTooltipNow(target: HTMLElement, options: TooltipOptions): void {
  if (isHoverNone()) return;
  if (!target.isConnected) return;

  renderContent(options);

  const el = getTooltipElement();
  const layer = getFloatingLayer();
  if (el.parentElement !== layer) {
    layer.appendChild(el);
  }

  isVisible = true;
  currentTarget = target;
  currentOptions = options;

  void updatePosition(target, options.side ?? "bottom");
  attachGlobalListeners();
}

function scheduleShow(target: HTMLElement, options: TooltipOptions): void {
  if (isHoverNone()) return;

  if (currentTarget === target && isVisible) return;

  if (showTimer !== null) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }

  if (isVisible && currentTarget !== target) {
    hideTooltip();
  }

  const now = Date.now();
  const isWarm = now - lastHiddenTime < 300;
  const delay = isWarm ? 0 : 400;

  if (delay === 0) {
    showTooltipNow(target, options);
  } else {
    showTimer = window.setTimeout(() => {
      showTimer = null;
      showTooltipNow(target, options);
    }, delay);
  }
}

export function hideTooltip(): void {
  if (showTimer !== null) {
    window.clearTimeout(showTimer);
    showTimer = null;
  }

  if (isVisible) {
    lastHiddenTime = Date.now();
    isVisible = false;
  }

  currentTarget = null;
  currentOptions = null;

  if (tooltipElement?.parentElement) {
    tooltipElement.remove();
  }

  detachGlobalListeners();
}

export function tooltip(node: HTMLElement, options: TooltipOptions): ActionReturn<TooltipOptions> {
  let currentOpts = options;

  const onPointerEnter = () => {
    scheduleShow(node, currentOpts);
  };
  const onPointerLeave = () => {
    if (currentTarget === node || showTimer !== null) {
      hideTooltip();
    }
  };
  const onFocusIn = () => {
    if (matchesFocusVisible(node)) {
      scheduleShow(node, currentOpts);
    }
  };
  const onFocusOut = () => {
    if (currentTarget === node || showTimer !== null) {
      hideTooltip();
    }
  };
  const onPointerDown = () => {
    hideTooltip();
  };

  node.addEventListener("pointerenter", onPointerEnter);
  node.addEventListener("pointerleave", onPointerLeave);
  node.addEventListener("focusin", onFocusIn);
  node.addEventListener("focusout", onFocusOut);
  node.addEventListener("pointerdown", onPointerDown);

  return {
    update(nextOptions) {
      currentOpts = nextOptions;
      if (currentTarget === node && isVisible) {
        currentOptions = nextOptions;
        renderContent(nextOptions);
        void updatePosition(node, nextOptions.side ?? "bottom");
      }
    },
    destroy() {
      node.removeEventListener("pointerenter", onPointerEnter);
      node.removeEventListener("pointerleave", onPointerLeave);
      node.removeEventListener("focusin", onFocusIn);
      node.removeEventListener("focusout", onFocusOut);
      node.removeEventListener("pointerdown", onPointerDown);
      if (currentTarget === node) {
        hideTooltip();
      }
    },
  };
}

export function installDelegatedTooltips(root: HTMLElement): void {
  if (installedRoots.has(root)) return;
  installedRoots.add(root);

  const getTargetAndOptions = (
    el: HTMLElement | null,
  ): { target: HTMLElement; options: TooltipOptions } | null => {
    const target = el?.closest<HTMLElement>("[data-tooltip]");
    if (!target || !root.contains(target)) return null;
    const text = target.getAttribute("data-tooltip");
    if (!text) return null;
    const hotkey = target.getAttribute("data-hotkey") || undefined;
    const sideAttr = target.getAttribute("data-tooltip-side");
    const side =
      sideAttr === "top" || sideAttr === "bottom" || sideAttr === "left" || sideAttr === "right"
        ? sideAttr
        : undefined;
    return { target, options: { text, hotkey, side } };
  };

  const onPointerOver = (event: Event) => {
    const mouseEvent = event as MouseEvent;
    const info = getTargetAndOptions(mouseEvent.target as HTMLElement | null);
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

    const related = (mouseEvent.relatedTarget as HTMLElement | null)?.closest<HTMLElement>(
      "[data-tooltip]",
    );
    if (related === target) return;

    if (currentTarget === target || showTimer !== null) {
      hideTooltip();
    }
  };

  const onFocusIn = (event: FocusEvent) => {
    const info = getTargetAndOptions(event.target as HTMLElement | null);
    if (!info) return;
    if (!matchesFocusVisible(info.target)) return;

    scheduleShow(info.target, info.options);
  };

  const onFocusOut = (event: FocusEvent) => {
    const target = (event.target as HTMLElement | null)?.closest<HTMLElement>("[data-tooltip]");
    if (!target || !root.contains(target)) return;

    if (currentTarget === target || showTimer !== null) {
      hideTooltip();
    }
  };

  root.addEventListener("pointerover", onPointerOver);
  root.addEventListener("pointerout", onPointerOut);
  root.addEventListener("focusin", onFocusIn);
  root.addEventListener("focusout", onFocusOut);
}
