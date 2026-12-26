export interface PaletteDraftHistoryEntry {
  value: string;
  caret: number;
}

/** Reactive draft state for the palette input, including undo/redo and caret synchronization. */
export function createPaletteDraft() {
  let searchValue = $state("");
  let caretIndex = $state(0);
  let selectionEnd = $state(0);
  let pendingProgrammaticCaret = false;

  let undoStack: PaletteDraftHistoryEntry[] = [];
  let redoStack: PaletteDraftHistoryEntry[] = [];
  let lastSnapshot: PaletteDraftHistoryEntry = { value: "", caret: 0 };

  function pushUndo(nextValue: string, nextCaret: number): void {
    const prev = lastSnapshot;
    if (prev.value !== nextValue || prev.caret !== nextCaret) {
      undoStack.push(prev);
      if (undoStack.length > 100) undoStack.shift();
      redoStack = [];
    }
    lastSnapshot = { value: nextValue, caret: nextCaret };
  }

  function restoreDraft(entry: PaletteDraftHistoryEntry): void {
    lastSnapshot = entry;
    pendingProgrammaticCaret = true;
    searchValue = entry.value;
    caretIndex = entry.caret;
    selectionEnd = entry.caret;
  }

  function reset(initial: string): void {
    searchValue = initial;
    caretIndex = 0;
    selectionEnd = initial.length;
    undoStack = [];
    redoStack = [];
    lastSnapshot = { value: initial, caret: initial.length };
  }

  function applyDraft(nextValue: string, nextCaret: number): void {
    pushUndo(nextValue, nextCaret);
    pendingProgrammaticCaret = true;
    searchValue = nextValue;
    caretIndex = nextCaret;
    selectionEnd = nextCaret;
  }

  function undo(): boolean {
    if (undoStack.length === 0) return false;
    redoStack.push({ value: searchValue, caret: caretIndex });
    const entry = undoStack.pop();
    if (!entry) return false;
    restoreDraft(entry);
    return true;
  }

  function redo(): boolean {
    if (redoStack.length === 0) return false;
    undoStack.push({ value: searchValue, caret: caretIndex });
    const entry = redoStack.pop();
    if (!entry) return false;
    restoreDraft(entry);
    return true;
  }

  function syncCaret(start: number | null, end: number | null): void {
    if (pendingProgrammaticCaret) return;
    if (start !== null) caretIndex = start;
    if (end !== null) selectionEnd = end;
  }

  function markProgrammatic(): void {
    pendingProgrammaticCaret = true;
  }

  function releaseProgrammaticCaret(): void {
    pendingProgrammaticCaret = false;
  }

  function setCaret(position: number): void {
    caretIndex = position;
    selectionEnd = position;
  }

  return {
    get searchValue() {
      return searchValue;
    },
    set searchValue(value: string) {
      searchValue = value;
    },
    get caretIndex() {
      return caretIndex;
    },
    get selectionEnd() {
      return selectionEnd;
    },
    reset,
    pushUndo,
    applyDraft,
    undo,
    redo,
    syncCaret,
    markProgrammatic,
    releaseProgrammaticCaret,
    setCaret,
  };
}
