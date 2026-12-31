import { isReducedMotion } from "./motion.js";
import {
  buildSelectionPolygonPath,
  isNonSelectableElement,
  type LineBox,
  normalizeSelectionLines,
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

function isEditableNode(node: Node | null): boolean {
  const el = node instanceof Element ? node : node?.parentElement;
  if (!el) return false;
  return Boolean(el.closest("input, textarea"));
}

function collectSelectableRangeRects(range: Range, doc: Document, win: Window): DOMRect[] {
  const readStyle = (el: Element) => win.getComputedStyle(el);
  if (
    range.startContainer === range.endContainer &&
    range.startContainer.nodeType === Node.TEXT_NODE
  ) {
    if (isNonSelectableElement(range.startContainer.parentElement, readStyle)) return [];
    return Array.from(range.getClientRects());
  }

  const rects: DOMRect[] = [];
  const subRange = doc.createRange();
  const walker = doc.createTreeWalker(range.commonAncestorContainer, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (range.intersectsNode(node) && !isNonSelectableElement(node.parentElement, readStyle)) {
      const startOffset = node === range.startContainer ? range.startOffset : 0;
      const endOffset =
        node === range.endContainer ? range.endOffset : (node.nodeValue?.length ?? 0);
      if (endOffset > startOffset) {
        subRange.setStart(node, startOffset);
        subRange.setEnd(node, endOffset);
        for (const rect of subRange.getClientRects()) {
          rects.push(rect);
        }
      }
    }
    node = walker.nextNode();
  }
  return rects;
}

function createLineSprings(box: LineBox): AnimatedLine {
  return {
    left: createSpring(box.left, 0.14, 0.9),
    right: createSpring(box.right, 0.14, 0.9),
    top: createSpring(box.top, 0.14, 0.9),
    bottom: createSpring(box.bottom, 0.14, 0.9),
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
    const PAD = 2;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (const box of boxes) {
      if (box.left < minX) minX = box.left;
      if (box.top < minY) minY = box.top;
      if (box.right > maxX) maxX = box.right;
      if (box.bottom > maxY) maxY = box.bottom;
    }
    const left = minX - PAD;
    const top = minY - PAD;
    const width = Math.max(0, maxX - minX + PAD * 2);
    const height = Math.max(0, maxY - minY + PAD * 2);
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
    if (isReducedMotion(doc, win)) {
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
    path.setAttribute("d", "");
    svg.removeAttribute("data-active");
    svg.removeAttribute("data-layer");
    svg.removeAttribute("viewBox");
    svg.style.removeProperty("left");
    svg.style.removeProperty("top");
    svg.style.removeProperty("width");
    svg.style.removeProperty("height");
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
    const lines = normalizeSelectionLines(collectSelectableRangeRects(range, doc, win));
    if (lines.length === 0) {
      clear();
      return;
    }

    const snap =
      snapOverride ||
      !hasSelection ||
      lines.length !== animatedLines.length ||
      isReducedMotion(doc, win);
    const container =
      range.commonAncestorContainer instanceof Element
        ? range.commonAncestorContainer
        : range.commonAncestorContainer.parentElement;
    const inModal = Boolean(container?.closest('[data-slot="dialog-content"], dialog:modal'));
    const layoutEl =
      container?.closest('[data-companion-scroll], main, [data-slot="dialog-content"]') ?? doc.body;
    if (ro && layoutEl !== observedLayoutEl) {
      if (observedLayoutEl) ro.unobserve(observedLayoutEl);
      ro.observe(layoutEl);
      observedLayoutEl = layoutEl;
    }
    hasSelection = true;
    svg.setAttribute("data-layer", inModal ? "modal" : "page");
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
  const onScrollOrResize = () => {
    if (hasSelection) syncSelection(true);
  };

  doc.addEventListener("selectionchange", onSelectionChange);
  win.addEventListener("scroll", onScrollOrResize, true);
  win.addEventListener("resize", onScrollOrResize);

  return () => {
    scheduler.remove(ticker);
    ro?.disconnect();
    observedLayoutEl = null;
    doc.removeEventListener("selectionchange", onSelectionChange);
    win.removeEventListener("scroll", onScrollOrResize, true);
    win.removeEventListener("resize", onScrollOrResize);
    svg.remove();
    root.classList.remove("has-spring-selection");
  };
}
