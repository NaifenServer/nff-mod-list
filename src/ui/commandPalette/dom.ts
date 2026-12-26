export function syncPaletteMirrorScroll(
  inputEl: HTMLTextAreaElement | null,
  mirrorEl: HTMLDivElement | null,
): void {
  if (!inputEl || !mirrorEl) return;
  mirrorEl.scrollLeft = inputEl.scrollLeft;
  mirrorEl.scrollTop = inputEl.scrollTop;
}

export function resizePaletteInput(
  inputEl: HTMLTextAreaElement | null,
  mirrorEl: HTMLDivElement | null,
): void {
  if (!inputEl) return;
  inputEl.style.height = "auto";
  inputEl.style.height = `${inputEl.scrollHeight}px`;
  syncPaletteMirrorScroll(inputEl, mirrorEl);
}

/** Focuses the palette input and selects the given range (used during dialog open). */
export function focusPaletteInputSelection(
  inputEl: HTMLTextAreaElement | null,
  mirrorEl: HTMLDivElement | null,
  start: number,
  end: number,
): void {
  if (!inputEl) return;
  resizePaletteInput(inputEl, mirrorEl);
  inputEl.focus();
  inputEl.setSelectionRange(start, end);
}

/** Positions the caret after a draft mutation and returns the clamped caret offset. */
export function positionPaletteInputCaret(
  inputEl: HTMLTextAreaElement,
  mirrorEl: HTMLDivElement | null,
  position: number,
  maxLength: number,
): number {
  resizePaletteInput(inputEl, mirrorEl);
  inputEl.focus();
  const caret = Math.min(Math.max(position, 0), maxLength);
  inputEl.setSelectionRange(caret, caret);
  return caret;
}

export function scrollPaletteItemIntoView(container: HTMLDivElement | null, id: string): void {
  if (!container) return;
  const target = container.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
  target?.scrollIntoView({ block: "nearest" });
}

/** Returns the wrapped visual line containing the caret, when the textarea has multiple lines. */
export function getPaletteCaretLineInfo(
  inputEl: HTMLTextAreaElement | null,
  mirrorEl: HTMLDivElement | null,
): { line: number; total: number } | null {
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

/** Measures whether the Query Variants subgrid overflows and needs A/B/C/D compression. */
export function measurePaletteVariantOverflow(
  grid: HTMLDivElement | null,
  list: HTMLDivElement | null,
): boolean {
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
