import { isReducedMotion } from "../shared/motionPolicy.js";
import { classifyScript, splitScriptRuns } from "./script.js";
import type { SpringScheduler } from "./spring.js";
import {
  around,
  buildSolidUnderlinePath,
  buildWavyUnderlinePath,
  type InkSlice,
  shouldDropUnder,
  subtractBlockedIntervals,
} from "./underlineMath.js";

const LINK_SELECTOR = ":where(article, main, .prose) a:any-link";
const SCALE = 8;

const UNDERLINE_VARS = [
  "--underline-x",
  "--underline-y",
  "--underline-w",
  "--underline-h",
  "--underline-color",
  "--underline",
] as const;

interface HoverAnim {
  start: number;
  duration: number;
  totalWidth: number;
  link: HTMLAnchorElement;
}

function isEligibleLink(el: Element, win: Window): el is HTMLAnchorElement {
  if (!(el instanceof HTMLAnchorElement)) return false;
  if (el.closest(".mc-view-root")) return false;
  if (el.querySelector("img, svg, picture, video")) return false;
  const cls = el.className;
  if (typeof cls === "string" && cls.includes("inline-flex")) return false;
  const style = win.getComputedStyle(el);
  if (style.display === "flex" || style.display === "grid") return false;
  if (style.display === "inline-flex" || style.display === "inline-grid") return false;
  if (!el.textContent?.trim()) return false;
  return true;
}

function collectTextNodes(doc: Document, el: HTMLElement): Text[] {
  const nodes: Text[] = [];
  const walker = doc.createTreeWalker(el, NodeFilter.SHOW_TEXT);
  let node = walker.nextNode();
  while (node) {
    if (node.nodeValue && node.nodeValue.length > 0) {
      nodes.push(node as Text);
    }
    node = walker.nextNode();
  }
  return nodes;
}

function sliceRunByLineRects(
  doc: Document,
  node: Text,
  run: { start: number; end: number; script: "latin" | "cjk"; text: string },
): Array<{ script: "latin" | "cjk"; text: string; rect: DOMRect }> {
  const range = doc.createRange();
  range.setStart(node, run.start);
  range.setEnd(node, run.end);
  const rects = Array.from(range.getClientRects()).filter((r) => r.width > 0.5 && r.height > 0.5);
  if (rects.length === 0) return [];
  if (rects.length === 1 || run.script === "cjk") {
    return rects.map((rect) => ({ script: run.script, text: run.text, rect }));
  }

  const buckets = rects.map(() => "");
  const value = node.nodeValue ?? "";
  let i = run.start;
  while (i < run.end) {
    const codePoint = value.codePointAt(i);
    const step = codePoint !== undefined && codePoint > 0xffff ? 2 : 1;
    const next = Math.min(run.end, i + step);
    const charRange = doc.createRange();
    charRange.setStart(node, i);
    charRange.setEnd(node, next);
    const charRect = Array.from(charRange.getClientRects()).find(
      (r) => r.width > 0.1 && r.height > 0.1,
    );
    if (charRect) {
      const midY = (charRect.top + charRect.bottom) / 2;
      let bestIdx = 0;
      let bestDist = Infinity;
      for (let idx = 0; idx < rects.length; idx += 1) {
        const ref = rects[idx];
        if (!ref) continue;
        const refMidY = (ref.top + ref.bottom) / 2;
        const dist = Math.abs(midY - refMidY);
        if (dist < bestDist) {
          bestDist = dist;
          bestIdx = idx;
        }
      }
      buckets[bestIdx] = `${buckets[bestIdx] ?? ""}${value.slice(i, next)}`;
    }
    i = next;
  }

  return rects.map((rect, idx) => {
    const text = buckets[idx] || run.text;
    return { script: run.script, text, rect };
  });
}

function parseLengthPx(raw: string, fontSize: number, fallback: number): number {
  const trimmed = raw.trim();
  if (!trimmed || trimmed === "auto" || trimmed === "from-font") return fallback;
  const value = Number.parseFloat(trimmed);
  if (!Number.isFinite(value)) return fallback;
  if (trimmed.endsWith("em")) return value * fontSize;
  if (trimmed.endsWith("px")) return value;
  return fallback;
}

function scanLatinInkSlices(
  ctx: CanvasRenderingContext2D,
  text: string,
  font: string,
  widthPx: number,
  heightPx: number,
  baselineY: number,
  underlineY: number,
  reach: number,
): InkSlice[] {
  const canvas = ctx.canvas;
  const cw = Math.max(1, Math.ceil(widthPx * SCALE));
  const ch = Math.max(1, Math.ceil(heightPx * SCALE));
  if (cw > 4096 || ch > 512) return [];

  canvas.width = cw;
  canvas.height = ch;
  ctx.setTransform(SCALE, 0, 0, SCALE, 0, 0);
  ctx.clearRect(0, 0, widthPx, heightPx);
  ctx.font = font;
  ctx.textBaseline = "alphabetic";
  ctx.textAlign = "left";
  ctx.fillStyle = "#000";
  ctx.fillText(text, 0, baselineY);

  const image = ctx.getImageData(0, 0, cw, ch);
  const dots = new Uint32Array(image.data.buffer);
  const slices: InkSlice[] = [];

  for (let i = 0; i < cw; i += 1) {
    let minY = Infinity;
    let maxY = -Infinity;
    for (let j = 0; j < ch; j += 1) {
      const alpha = (dots[j * cw + i] ?? 0) >>> 24;
      if (alpha > 127) {
        if (j < minY) minY = j;
        if (j > maxY) maxY = j;
      }
    }
    if (minY !== Infinity) {
      const x = i / SCALE;
      const topFromLine = minY / SCALE - underlineY;
      const bottomFromLine = maxY / SCALE - underlineY;
      if (topFromLine < reach && bottomFromLine > -reach) {
        slices.push([x, topFromLine, bottomFromLine]);
      }
    }
  }

  return slices;
}

function clearLink(link: HTMLAnchorElement): void {
  link.removeAttribute("data-underlined");
  link.removeAttribute("data-underline-width");
  for (const name of UNDERLINE_VARS) {
    link.style.removeProperty(name);
  }
}

export function installBilingualUnderlines(
  root: HTMLElement,
  scheduler: SpringScheduler,
): () => void {
  const doc = root.ownerDocument;
  const win = doc.defaultView ?? (typeof window === "undefined" ? null : window);
  if (!win) {
    return () => {};
  }

  const canvas = doc.createElement("canvas");
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return () => {};

  const observed = new Set<HTMLAnchorElement>();
  const visible = new Set<HTMLAnchorElement>();
  const enhanced = new Set<HTMLAnchorElement>();
  const baseYByLink = new Map<HTMLAnchorElement, number>();
  const activeAnims = new Map<HTMLAnchorElement, HoverAnim>();
  let rafId: number | null = null;
  let scanRafId: number | null = null;
  let fontsReady = false;
  let destroyed = false;

  const renderLink = (link: HTMLAnchorElement) => {
    if (!link.isConnected || !isEligibleLink(link, win)) {
      clearLink(link);
      enhanced.delete(link);
      baseYByLink.delete(link);
      return;
    }

    const fullText = link.textContent ?? "";
    const overallScript = classifyScript(fullText);
    if (overallScript === "cjk") {
      // Pure CJK skips ink carving and keeps clean `text-underline-position: under`.
      clearLink(link);
      enhanced.delete(link);
      baseYByLink.delete(link);
      return;
    }

    const style = win.getComputedStyle(link);
    const fontSize = Number.parseFloat(style.fontSize) || 14;
    const dpr = Math.max(1, win.devicePixelRatio || 1);
    const rawThick = parseLengthPx(
      style.textDecorationThickness,
      fontSize,
      Math.max(1, fontSize * 0.065),
    );
    const thick = Math.max(2 / dpr, Math.round(rawThick * dpr) / dpr);
    const offset = parseLengthPx(style.textUnderlineOffset, fontSize, fontSize * 0.14);
    const isWavy = style.textDecorationStyle === "wavy";
    const amp = isWavy ? Math.max(thick * 1.1, 1.5) : 0;
    const room = 1.1 * thick;
    const reach = room + thick / 2 + amp;

    const linkRect = link.getBoundingClientRect();
    if (linkRect.width <= 0 || linkRect.height <= 0) return;

    const fontSpec = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const textNodes = collectTextNodes(doc, link);
    if (textNodes.length === 0) return;

    const metricsCanvas = ctx;
    metricsCanvas.font = fontSpec;
    const fontMetrics = metricsCanvas.measureText("Hg");
    const ascent = fontMetrics.actualBoundingBoxAscent || fontSize * 0.8;
    const descent = fontMetrics.actualBoundingBoxDescent || fontSize * 0.2;

    const drawOps: Array<{ pieces: Array<[number, number]>; y: number }> = [];
    let maxRight = linkRect.width;
    let minY = 0;
    let maxY = linkRect.height + offset + thick * 4;
    let totalLinkWidth = 0;

    for (const node of textNodes) {
      const value = node.nodeValue ?? "";
      const runs = splitScriptRuns(value);

      // Measure baseline and line boxes per script run.
      const runRects: Array<{ script: "latin" | "cjk"; text: string; rect: DOMRect }> = [];
      for (const run of runs) {
        runRects.push(...sliceRunByLineRects(doc, node, run));
      }

      if (runRects.length === 0) continue;

      // Group fragments by visual line.
      const lineGroups: Array<typeof runRects> = [];
      for (const item of runRects) {
        const midY = (item.rect.top + item.rect.bottom) / 2;
        const group = lineGroups.find((g) => {
          const ref = g[0]?.rect;
          if (!ref) return false;
          return midY >= ref.top - 2 && midY <= ref.bottom + 2;
        });
        if (group) {
          group.push(item);
        } else {
          lineGroups.push([item]);
        }
      }

      for (const group of lineGroups) {
        const lineTop = Math.min(...group.map((g) => g.rect.top));
        const lineBottom = Math.max(...group.map((g) => g.rect.bottom));
        const lineHeight = lineBottom - lineTop;
        const lineBaseline = lineTop + (lineHeight - (ascent + descent)) / 2 + ascent;
        const localY = lineBaseline - linkRect.top + offset;
        const sharedY =
          overallScript === "mixed" ? Math.max(localY, lineBottom - linkRect.top + thick) : localY;

        for (const item of group) {
          const x0 = item.rect.left - linkRect.left;
          const x1 = item.rect.right - linkRect.left;
          maxRight = Math.max(maxRight, x1 + thick);
          minY = Math.min(minY, sharedY - thick - amp);
          maxY = Math.max(maxY, sharedY + thick + amp + 2);
          totalLinkWidth += Math.max(0, x1 - x0);

          if (item.script === "cjk") {
            // Uninterrupted underline beneath CJK runs at shared baseline offset.
            drawOps.push({ pieces: [[x0, x1]], y: sharedY });
            continue;
          }

          const localBaseline = lineBaseline - lineTop;
          const localUnderlineY = sharedY + linkRect.top - lineTop;
          const stripHeight = Math.max(
            lineHeight + offset + thick * 4,
            localUnderlineY + reach + 4,
            ascent + descent + 8,
          );
          const slices = scanLatinInkSlices(
            ctx,
            item.text,
            fontSpec,
            item.rect.width,
            stripHeight,
            localBaseline,
            localUnderlineY,
            reach,
          );

          const blocked: Array<[number, number]> = [];
          let cluster: InkSlice[] = [];
          for (const slice of slices) {
            const last = cluster[cluster.length - 1];
            if (last && slice[0] - last[0] > 1.5) {
              const interval = around(cluster, reach);
              if (Number.isFinite(interval[0]) && Number.isFinite(interval[1])) {
                blocked.push([x0 + interval[0], x0 + interval[1]]);
              }
              cluster = [];
            }
            cluster.push(slice);
          }
          if (cluster.length > 0) {
            const interval = around(cluster, reach);
            if (Number.isFinite(interval[0]) && Number.isFinite(interval[1])) {
              blocked.push([x0 + interval[0], x0 + interval[1]]);
            }
          }

          const pieces = subtractBlockedIntervals(x0, x1, blocked, 3 * thick);
          if (shouldDropUnder(pieces, x1 - x0)) {
            const dropY = lineBottom - linkRect.top + thick * 1.5;
            minY = Math.min(minY, dropY - thick - amp);
            maxY = Math.max(maxY, dropY + thick + amp + 2);
            drawOps.push({ pieces: [[x0, x1]], y: dropY });
          } else if (pieces.length > 0) {
            drawOps.push({ pieces, y: sharedY });
          }
        }
      }
    }

    if (drawOps.length === 0) {
      clearLink(link);
      enhanced.delete(link);
      baseYByLink.delete(link);
      return;
    }

    const shiftY = minY < 0 ? -minY : 0;
    const baseY = -shiftY;
    const linePaths = drawOps.map((op) =>
      isWavy
        ? buildWavyUnderlinePath(op.pieces, op.y + shiftY, thick, amp)
        : buildSolidUnderlinePath(op.pieces, op.y + shiftY, thick),
    );
    const combined = linePaths.join(" ");
    const width = Math.ceil(maxRight + thick);
    const height = Math.ceil(maxY + shiftY);

    link.style.setProperty("--underline-x", "0px");
    link.style.setProperty("--underline-y", `${baseY.toFixed(2)}px`);
    link.style.setProperty("--underline-w", `${width}px`);
    link.style.setProperty("--underline-h", `${height}px`);
    link.style.setProperty(
      "--underline-color",
      style.textDecorationColor || style.color || "currentColor",
    );
    link.style.setProperty("--underline", `path("${combined}")`);
    link.setAttribute("data-underlined", "");
    link.dataset.underlineWidth = String(Math.round(totalLinkWidth));
    baseYByLink.set(link, baseY);
    enhanced.add(link);
  };

  const scheduleRender = () => {
    if (destroyed || !fontsReady || rafId !== null) return;
    rafId = win.requestAnimationFrame(() => {
      rafId = null;
      if (destroyed) return;
      for (const link of visible) {
        renderLink(link);
      }
    });
  };

  const io =
    typeof IntersectionObserver !== "undefined"
      ? new IntersectionObserver(
          (entries) => {
            for (const entry of entries) {
              const link = entry.target as HTMLAnchorElement;
              if (entry.isIntersecting) {
                visible.add(link);
                if (fontsReady) renderLink(link);
              } else {
                visible.delete(link);
              }
            }
          },
          { rootMargin: "120px 0px" },
        )
      : null;

  const ro =
    typeof ResizeObserver !== "undefined"
      ? new ResizeObserver(() => {
          scheduleRender();
        })
      : null;

  const startHoverAnim = (link: HTMLAnchorElement) => {
    if (isReducedMotion({ doc, win }) || !enhanced.has(link)) return;
    const baseY = baseYByLink.get(link) ?? 0;
    const totalWidth = Number.parseFloat(link.dataset.underlineWidth ?? "0") || 120;
    const duration = Math.min(800, Math.max(360, (totalWidth / 1500) * 1000 + 240));
    const anim: HoverAnim = {
      start: performance.now(),
      duration,
      totalWidth,
      link,
    };
    activeAnims.set(link, anim);

    const tick = () => {
      const current = activeAnims.get(link);
      if (current !== anim || !link.isConnected || isReducedMotion({ doc, win })) {
        if (link.isConnected && enhanced.has(link)) {
          link.style.setProperty("--underline-y", `${baseY.toFixed(2)}px`);
        }
        if (current === anim) activeAnims.delete(link);
        return false;
      }
      const elapsed = performance.now() - anim.start;
      const t = Math.min(1, elapsed / anim.duration);
      const lift = Math.sin(t * Math.PI) * 0.25;
      link.style.setProperty("--underline-y", `${(baseY - lift * 4).toFixed(2)}px`);
      if (t >= 1) {
        link.style.setProperty("--underline-y", `${baseY.toFixed(2)}px`);
        activeAnims.delete(link);
        return false;
      }
      return true;
    };

    scheduler.add(tick);
  };

  const onEnterOrFocus = (event: Event) => {
    const target = event.target as Element | null;
    const link = target?.closest<HTMLAnchorElement>(LINK_SELECTOR);
    if (!link || !enhanced.has(link)) return;
    startHoverAnim(link);
  };

  const scanLinks = () => {
    for (const link of observed) {
      if (!link.isConnected) {
        io?.unobserve(link);
        ro?.unobserve(link);
        observed.delete(link);
        visible.delete(link);
        enhanced.delete(link);
        baseYByLink.delete(link);
        activeAnims.delete(link);
      }
    }
    const matches = root.querySelectorAll(LINK_SELECTOR);
    for (const el of matches) {
      if (!isEligibleLink(el, win) || observed.has(el)) continue;
      observed.add(el);
      io?.observe(el);
      ro?.observe(el);
      if (!io) {
        visible.add(el);
      }
    }
    scheduleRender();
  };

  const scheduleScan = () => {
    if (destroyed || scanRafId !== null) return;
    scanRafId = win.requestAnimationFrame(() => {
      scanRafId = null;
      if (destroyed) return;
      scanLinks();
    });
  };

  const mo =
    typeof MutationObserver !== "undefined"
      ? new MutationObserver(() => {
          scheduleScan();
        })
      : null;

  mo?.observe(root, { childList: true, subtree: true });
  root.addEventListener("pointerenter", onEnterOrFocus, true);
  root.addEventListener("focusin", onEnterOrFocus, true);

  const onFontDone = () => {
    fontsReady = true;
    scheduleRender();
  };

  if (doc.fonts?.ready) {
    void doc.fonts.ready.then(() => {
      if (destroyed) return;
      fontsReady = true;
      scanLinks();
    });
    doc.fonts.addEventListener?.("loadingdone", onFontDone);
  } else {
    fontsReady = true;
    scanLinks();
  }

  return () => {
    destroyed = true;
    if (rafId !== null) {
      win.cancelAnimationFrame(rafId);
      rafId = null;
    }
    if (scanRafId !== null) {
      win.cancelAnimationFrame(scanRafId);
      scanRafId = null;
    }
    mo?.disconnect();
    io?.disconnect();
    ro?.disconnect();
    doc.fonts?.removeEventListener?.("loadingdone", onFontDone);
    root.removeEventListener("pointerenter", onEnterOrFocus, true);
    root.removeEventListener("focusin", onEnterOrFocus, true);
    activeAnims.clear();
    for (const link of enhanced) {
      clearLink(link);
    }
    enhanced.clear();
    baseYByLink.clear();
    observed.clear();
    visible.clear();
  };
}
