import { tick } from "svelte";
import type {
  PaletteCaretLineInfo,
  PaletteSessionHost,
  PaletteSessionStateInput,
} from "./session.svelte.js";

export interface DomPaletteHostOptions {
  isMac: boolean;
  getState: () => PaletteSessionStateInput;
  onClose: () => void;
  resetFilters: () => void;
  copyServerPort: () => Promise<void> | void;
  exportFiltered: (format: "text" | "markdown") => void;
  cycleTheme: () => void;
  applyQuery: (query: string) => void;
  openSettings: () => void;
  openExternal?: (url: string) => void;
  getInputEl: () => HTMLTextAreaElement | null;
  getMirrorEl: () => HTMLDivElement | null;
  getListEl: () => HTMLDivElement | null;
  getVariantGridEl: () => HTMLDivElement | null;
}

function syncMirrorScroll(
  inputEl: HTMLTextAreaElement | null,
  mirrorEl: HTMLDivElement | null,
): void {
  if (!inputEl || !mirrorEl) return;
  mirrorEl.scrollLeft = inputEl.scrollLeft;
  mirrorEl.scrollTop = inputEl.scrollTop;
}

function resizeInput(inputEl: HTMLTextAreaElement | null, mirrorEl: HTMLDivElement | null): void {
  if (!inputEl) return;
  inputEl.style.height = "auto";
  inputEl.style.height = `${inputEl.scrollHeight}px`;
  syncMirrorScroll(inputEl, mirrorEl);
}

function getCaretLineInfo(
  inputEl: HTMLTextAreaElement | null,
  mirrorEl: HTMLDivElement | null,
): PaletteCaretLineInfo | null {
  if (!inputEl || !mirrorEl) return null;
  const lineHeight = Number.parseFloat(getComputedStyle(inputEl).lineHeight);
  if (!Number.isFinite(lineHeight) || lineHeight <= 0) return null;
  const total = Math.max(1, Math.round(inputEl.scrollHeight / lineHeight));
  if (total <= 1) return { line: 0, total };

  const nodes: Text[] = [];
  const walker = document.createTreeWalker(mirrorEl, NodeFilter.SHOW_TEXT);
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.TEXT_NODE && (node as Text).data.length > 0) {
      nodes.push(node as Text);
    }
  }
  if (nodes.length === 0) return { line: 0, total };

  let remaining = inputEl.selectionStart ?? 0;
  let target = nodes[nodes.length - 1];
  let targetOffset = target.data.length;
  for (let index = 0; index < nodes.length; index += 1) {
    const candidate = nodes[index];
    if (remaining < candidate.data.length || index === nodes.length - 1) {
      target = candidate;
      targetOffset = Math.min(remaining, candidate.data.length);
      break;
    }
    remaining -= candidate.data.length;
  }

  const range = document.createRange();
  range.setStart(target, targetOffset);
  range.setEnd(target, targetOffset);
  const offsetTop = range.getBoundingClientRect().top - mirrorEl.getBoundingClientRect().top;
  const line = Math.min(total - 1, Math.max(0, Math.round(offsetTop / lineHeight)));
  return { line, total };
}

function measureVariantOverflow(grid: HTMLDivElement | null, list: HTMLDivElement | null): boolean {
  if (!grid || !list) return false;
  grid.classList.add("variantRowsMeasuring");
  try {
    const rows = Array.from(grid.querySelectorAll<HTMLElement>(".variantRow"));
    if (rows.length === 0) return false;
    const available = list.clientWidth - 12;
    return (
      grid.scrollWidth > available ||
      rows.some((row) => {
        let total = 18 + 32;
        for (const child of Array.from(row.children)) {
          if (child.classList.contains("variantRowSpacer")) continue;
          total += Math.ceil(child.getBoundingClientRect().width);
        }
        return total > available;
      })
    );
  } finally {
    grid.classList.remove("variantRowsMeasuring");
  }
}

/** Creates the production DOM and store adapter for {@link PaletteSessionHost}. */
export function createDomPaletteHost(options: DomPaletteHostOptions): PaletteSessionHost {
  const openExternal =
    options.openExternal ?? ((url: string) => window.open(url, "_blank", "noopener,noreferrer"));

  return {
    isMac: options.isMac,
    getState: options.getState,
    onClose: options.onClose,
    resetFilters: options.resetFilters,
    copyServerPort: options.copyServerPort,
    exportFiltered: options.exportFiltered,
    cycleTheme: options.cycleTheme,
    applyQuery: options.applyQuery,
    openSettings: options.openSettings,
    openExternal,
    getInputSelection: () => {
      const inputEl = options.getInputEl();
      if (!inputEl) return null;
      return { start: inputEl.selectionStart, end: inputEl.selectionEnd };
    },
    focusInputSelection: (start, end) => {
      const inputEl = options.getInputEl();
      if (!inputEl) return;
      resizeInput(inputEl, options.getMirrorEl());
      inputEl.focus();
      inputEl.setSelectionRange(start, end);
    },
    positionInputCaret: (position, maxLength) => {
      const inputEl = options.getInputEl();
      if (!inputEl) return null;
      resizeInput(inputEl, options.getMirrorEl());
      inputEl.focus();
      const caret = Math.min(Math.max(position, 0), maxLength);
      inputEl.setSelectionRange(caret, caret);
      return caret;
    },
    resizeInput: () => resizeInput(options.getInputEl(), options.getMirrorEl()),
    syncMirrorScroll: () => syncMirrorScroll(options.getInputEl(), options.getMirrorEl()),
    getCaretLineInfo: () => getCaretLineInfo(options.getInputEl(), options.getMirrorEl()),
    scrollItemIntoView: (id) => {
      const container = options.getListEl();
      if (!container) return;
      const target = container.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
      target?.scrollIntoView({ block: "nearest" });
    },
    measureVariantOverflow: () =>
      measureVariantOverflow(options.getVariantGridEl(), options.getListEl()),
    afterRender: (fn) => {
      void tick().then(fn);
    },
    scheduleFrame: (fn) => {
      requestAnimationFrame(fn);
    },
  };
}
