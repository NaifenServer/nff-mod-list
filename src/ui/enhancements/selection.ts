import { isReducedMotion } from "../shared/motionPolicy.js";
import {
  buildSelectionPolygonPath,
  type ClipBox,
  clipRectToBounds,
  computeOverlayBounds,
  intersectClipBoxes,
  isNonSelectableElement,
  type LineBox,
  normalizeSelectionLines,
  translateLinesToOrigin,
} from "./selectionGeometry.js";
import {
  createSpring,
  type Spring,
  type SpringScheduler,
  snapSpring,
  stepSpring,
} from "./spring.js";

interface AnimatedLine {
  left: Spring;
  right: Spring;
  top: Spring;
  bottom: Spring;
}

const TABLE_TAGS = new Set(["TABLE", "THEAD", "TBODY", "TFOOT", "TR"]);
const SCROLL_OVERFLOW = new Set(["auto", "scroll"]);
const CLIP_OVERFLOW = new Set(["hidden", "auto", "scroll", "clip"]);

function isEditableNode(node: Node | null): boolean {
  const el = node instanceof Element ? node : node?.parentElement;
  if (!el) return false;
  return Boolean(el.closest("input, textarea"));
}

function findSelectionHost(start: Element | null, doc: Document, win: Window): HTMLElement | null {
  let curr: Element | null = start;
  while (curr && curr !== doc.body && curr !== doc.documentElement) {
    const style = win.getComputedStyle(curr);
    if (style.position === "fixed") break;
    if (
      !TABLE_TAGS.has(curr.tagName) &&
      style.position !== "static" &&
      (SCROLL_OVERFLOW.has(style.overflowX) || SCROLL_OVERFLOW.has(style.overflowY)) &&
      curr instanceof HTMLElement
    ) {
      return curr;
    }
    curr = curr.parentElement;
  }
  return null;
}

function pushClippedRects(
  target: DOMRect[],
  rawRects: DOMRectList | readonly DOMRect[],
  clip: ClipBox | null,
): void {
  for (const rect of rawRects) {
    if (!clip) {
      target.push(rect);
      continue;
    }
    const clamped = clipRectToBounds(rect, clip);
    if (clamped) {
      target.push(clamped as DOMRect);
    }
  }
}

function collectSelectableRangeRects(
  range: Range,
  doc: Document,
  win: Window,
  host: HTMLElement | null,
): DOMRect[] {
  const styleCache = new Map<Element, CSSStyleDeclaration>();
  const nonSelectableCache = new Map<Element, boolean>();
  const clipCache = new Map<Element, ClipBox | null>();
  const viewportClip: ClipBox = {
    left: 0,
    top: 0,
    right: win.innerWidth,
    bottom: win.innerHeight,
  };

  const getStyle = (el: Element): CSSStyleDeclaration => {
    let style = styleCache.get(el);
    if (!style) {
      style = win.getComputedStyle(el);
      styleCache.set(el, style);
    }
    return style;
  };

  const isNonSelectableCached = (el: Element | null): boolean => {
    if (!el) return false;
    const cached = nonSelectableCache.get(el);
    if (cached !== undefined) return cached;
    const result = isNonSelectableElement(el, getStyle);
    nonSelectableCache.set(el, result);
    return result;
  };

  const getClipBox = (el: Element | null): ClipBox | null => {
    if (!el || el === host || el === doc.documentElement) {
      return host !== null ? null : viewportClip;
    }
    if (clipCache.has(el)) {
      return clipCache.get(el) ?? null;
    }
    const style = getStyle(el);
    const parentClip =
      style.position === "fixed" && host === null ? viewportClip : getClipBox(el.parentElement);

    const clipsX = CLIP_OVERFLOW.has(style.overflowX);
    const clipsY = CLIP_OVERFLOW.has(style.overflowY);
    let result = parentClip;
    if (style.display !== "inline" && (clipsX || clipsY)) {
      const rect = el.getBoundingClientRect();
      const own: ClipBox = {
        left: clipsX ? rect.left + el.clientLeft : -Infinity,
        right: clipsX ? rect.left + el.clientLeft + el.clientWidth : Infinity,
        top: clipsY ? rect.top + el.clientTop : -Infinity,
        bottom: clipsY ? rect.top + el.clientTop + el.clientHeight : Infinity,
      };
      result = intersectClipBoxes(parentClip, own);
    }
    clipCache.set(el, result);
    return result;
  };

  if (
    range.startContainer === range.endContainer &&
    range.startContainer.nodeType === Node.TEXT_NODE
  ) {
    const parent = range.startContainer.parentElement;
    if (isNonSelectableCached(parent)) return [];
    const rects: DOMRect[] = [];
    pushClippedRects(rects, range.getClientRects(), getClipBox(parent));
    return rects;
  }

  const rects: DOMRect[] = [];
  const subRange = doc.createRange();
  const walker = doc.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);

  let node: Node | null = null;
  if (range.startContainer.nodeType === Node.TEXT_NODE) {
    walker.currentNode = range.startContainer;
    node = range.startContainer;
  } else if (range.startOffset < range.startContainer.childNodes.length) {
    const startChild = range.startContainer.childNodes[range.startOffset];
    if (startChild) {
      walker.currentNode = startChild;
      node = startChild.nodeType === Node.TEXT_NODE ? startChild : walker.nextNode();
    } else {
      node = walker.nextNode();
    }
  } else {
    let last: Node = range.startContainer;
    while (last.lastChild) {
      last = last.lastChild;
    }
    walker.currentNode = last;
    node = walker.nextNode();
  }

  let seenIntersect = false;
  while (node) {
    const intersects = range.intersectsNode(node);
    if (intersects) {
      seenIntersect = true;
      const parent = node.parentElement;
      if (!isNonSelectableCached(parent)) {
        const startOffset = node === range.startContainer ? range.startOffset : 0;
        const endOffset =
          node === range.endContainer ? range.endOffset : (node.nodeValue?.length ?? 0);
        if (endOffset > startOffset) {
          subRange.setStart(node, startOffset);
          subRange.setEnd(node, endOffset);
          pushClippedRects(rects, subRange.getClientRects(), getClipBox(parent));
        }
      }
      if (node === range.endContainer) break;
    } else if (seenIntersect) {
      break;
    }
    node = walker.nextNode();
  }
  return rects;
}

function createLineSprings(box: LineBox): AnimatedLine {
  return {
    left: createSpring(box.left, 0.1, 0.92),
    right: createSpring(box.right, 0.1, 0.92),
    top: createSpring(box.top, 0.1, 0.92),
    bottom: createSpring(box.bottom, 0.1, 0.92),
  };
}

export function installSpringSelection(doc: Document, scheduler: SpringScheduler): () => void {
  const win = doc.defaultView ?? window;
  const root = doc.documentElement;
  const SVG_NS = "http://www.w3.org/2000/svg";

  const svg = doc.createElementNS(SVG_NS, "svg");
  svg.setAttribute("data-selection-overlay", "");
  svg.setAttribute("aria-hidden", "true");
  const path = doc.createElementNS(SVG_NS, "path");
  svg.appendChild(path);
  doc.body.appendChild(svg);
  root.classList.add("has-spring-selection");

  let animatedLines: AnimatedLine[] = [];
  let hasSelection = false;
  let hostedEl: HTMLElement | null = null;
  let hostMaxBounds: { width: number; height: number } | undefined;
  let pointerSelecting = false;

  const attachOverlay = (nextHost: HTMLElement | null) => {
    const targetParent = nextHost ?? doc.body;
    if (svg.parentNode !== targetParent) {
      targetParent.appendChild(svg);
    }
    if (nextHost) {
      svg.setAttribute("data-hosted", "");
    } else {
      svg.removeAttribute("data-hosted");
    }
    hostedEl = nextHost;
  };

  const renderPath = () => {
    if (animatedLines.length === 0) {
      path.setAttribute("d", "");
      return;
    }
    const boxes: LineBox[] = animatedLines.map((l) => ({
      left: l.left.value,
      right: l.right.value,
      top: l.top.value,
      bottom: l.bottom.value,
    }));
    const { left, top, width, height } = computeOverlayBounds(boxes, 2, hostMaxBounds);
    svg.style.left = `${left.toFixed(2)}px`;
    svg.style.top = `${top.toFixed(2)}px`;
    svg.style.width = `${width.toFixed(2)}px`;
    svg.style.height = `${height.toFixed(2)}px`;
    svg.setAttribute(
      "viewBox",
      `${left.toFixed(2)} ${top.toFixed(2)} ${width.toFixed(2)} ${height.toFixed(2)}`,
    );
    path.setAttribute("d", buildSelectionPolygonPath(boxes, 4));
  };

  const ticker = (dt: number): boolean => {
    if (animatedLines.length === 0) {
      path.setAttribute("d", "");
      return false;
    }
    if (isReducedMotion({ doc, win })) {
      for (const l of animatedLines) {
        snapSpring(l.left);
        snapSpring(l.right);
        snapSpring(l.top);
        snapSpring(l.bottom);
      }
      renderPath();
      return false;
    }

    let moving = false;
    for (const l of animatedLines) {
      moving = stepSpring(l.left, dt) || moving;
      moving = stepSpring(l.right, dt) || moving;
      moving = stepSpring(l.top, dt) || moving;
      moving = stepSpring(l.bottom, dt) || moving;
    }
    renderPath();
    return moving;
  };

  let observedLayoutEl: Element | null = null;
  const ro =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          if (hasSelection) syncSelection(true);
        })
      : null;

  const clear = () => {
    hasSelection = false;
    animatedLines = [];
    hostMaxBounds = undefined;
    path.setAttribute("d", "");
    svg.removeAttribute("data-active");
    svg.removeAttribute("data-layer");
    svg.removeAttribute("data-hosted");
    svg.removeAttribute("viewBox");
    svg.style.removeProperty("left");
    svg.style.removeProperty("top");
    svg.style.removeProperty("width");
    svg.style.removeProperty("height");
    hostedEl = null;
    if (doc.body.isConnected && svg.parentNode !== doc.body) {
      doc.body.appendChild(svg);
    }
    ro?.disconnect();
    observedLayoutEl = null;
    scheduler.remove(ticker);
  };

  const syncSelection = (snapOverride = false) => {
    const sel = win.getSelection();
    if (!sel || sel.isCollapsed || sel.rangeCount === 0) {
      clear();
      return;
    }
    if (isEditableNode(sel.anchorNode) || isEditableNode(sel.focusNode)) {
      clear();
      return;
    }

    const range = sel.getRangeAt(0);
    const container =
      range.commonAncestorContainer instanceof Element
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
    const nextHost = findSelectionHost(container, doc, win);
    const hostChanged = nextHost !== hostedEl;

    let lines = normalizeSelectionLines(collectSelectableRangeRects(range, doc, win, nextHost));
    if (lines.length === 0) {
      clear();
      return;
    }

    const layoutEl =
      container?.closest('[data-companion-scroll], main, [data-slot="dialog-content"]') ?? doc.body;
    if (ro && layoutEl !== observedLayoutEl) {
      if (observedLayoutEl) ro.unobserve(observedLayoutEl);
      ro.observe(layoutEl);
      observedLayoutEl = layoutEl;
    }

    if (nextHost) {
      const hostRect = nextHost.getBoundingClientRect();
      const originX = hostRect.left + nextHost.clientLeft - nextHost.scrollLeft;
      const originY = hostRect.top + nextHost.clientTop - nextHost.scrollTop;
      lines = translateLinesToOrigin(lines, originX, originY);
      hostMaxBounds = { width: nextHost.scrollWidth, height: nextHost.scrollHeight };
      attachOverlay(nextHost);
      svg.removeAttribute("data-layer");
    } else {
      hostMaxBounds = undefined;
      attachOverlay(null);
      const inModal = Boolean(container?.closest('[data-slot="dialog-content"], dialog:modal'));
      svg.setAttribute("data-layer", inModal ? "modal" : "page");
    }

    const snap =
      snapOverride ||
      pointerSelecting ||
      hostChanged ||
      !hasSelection ||
      lines.length !== animatedLines.length ||
      isReducedMotion({ doc, win });

    hasSelection = true;
    svg.setAttribute("data-active", "");

    if (snap) {
      animatedLines = lines.map(createLineSprings);
      renderPath();
      scheduler.remove(ticker);
      return;
    }

    for (let i = 0; i < lines.length; i += 1) {
      const target = lines[i];
      const springLine = animatedLines[i];
      if (!target || !springLine) continue;
      springLine.left.target = target.left;
      springLine.right.target = target.right;
      springLine.top.target = target.top;
      springLine.bottom.target = target.bottom;
    }
    scheduler.add(ticker);
  };

  const onSelectionChange = () => syncSelection(false);
  const onScroll = (event: Event) => {
    if (!hasSelection) return;
    if (hostedEl) {
      if (!hostedEl.isConnected) {
        clear();
        return;
      }
      if (
        event.target === hostedEl ||
        (event.target instanceof Node && event.target.contains(hostedEl))
      ) {
        return;
      }
    }
    syncSelection(true);
  };
  const onResize = () => {
    if (hasSelection) syncSelection(true);
  };
  const onPointerDown = (event: PointerEvent) => {
    if (event.button === 0) pointerSelecting = true;
  };
  const onPointerEnd = () => {
    pointerSelecting = false;
  };

  doc.addEventListener("selectionchange", onSelectionChange);
  win.addEventListener("scroll", onScroll, true);
  win.addEventListener("resize", onResize);
  win.addEventListener("pointerdown", onPointerDown, true);
  win.addEventListener("pointerup", onPointerEnd, true);
  win.addEventListener("pointercancel", onPointerEnd, true);
  win.addEventListener("blur", onPointerEnd);

  return () => {
    scheduler.remove(ticker);
    ro?.disconnect();
    observedLayoutEl = null;
    doc.removeEventListener("selectionchange", onSelectionChange);
    win.removeEventListener("scroll", onScroll, true);
    win.removeEventListener("resize", onResize);
    win.removeEventListener("pointerdown", onPointerDown, true);
    win.removeEventListener("pointerup", onPointerEnd, true);
    win.removeEventListener("pointercancel", onPointerEnd, true);
    win.removeEventListener("blur", onPointerEnd);
    svg.remove();
    root.classList.remove("has-spring-selection");
  };
}
