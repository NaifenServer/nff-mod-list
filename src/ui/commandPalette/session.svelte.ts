import type { Locale } from "../../domain/locale.js";
import { analyzeQuery } from "../../domain/query/analyze.js";
import { canonicalizeQueryForApply } from "../../domain/query/apply.js";
import { t } from "../../i18n/messages.js";
import { getBestModLink } from "../shared/catalogPresentation.js";
import { deleteUnitShortcutLabel, SHORTCUT_KEY_LABELS } from "../shared/shortcutLabels.js";
import {
  handleOperatorAutoCapOnSpace,
  handleQuoteOvertype,
  isAtDeletableUnitBoundary,
  structuredUnitDelete,
} from "./editor.js";
import { buildPaletteModel } from "./model.js";
import type {
  ActiveVariantRing,
  PaletteContextInput,
  PaletteItem,
  PaletteKeyHint,
  ZeroMatchAction,
} from "./types.js";

export interface PaletteCaretLineInfo {
  line: number;
  total: number;
}

export interface PaletteSelectionRange {
  start: number | null;
  end: number | null;
}

export interface PaletteKeyEventLike {
  key: string;
  ctrlKey: boolean;
  metaKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
  preventDefault: () => void;
}

export type PaletteSessionStateInput = Omit<PaletteContextInput, "inputValue" | "caret"> & {
  paletteQuery: string;
};

export interface PaletteSessionHost {
  isMac: boolean;
  getState: () => PaletteSessionStateInput;
  onClose: () => void;
  resetFilters: () => void;
  copyServerPort: () => Promise<void> | void;
  exportFiltered: (format: "text" | "markdown") => void;
  cycleTheme: () => void;
  applyQuery: (query: string) => void;
  openSettings: () => void;
  openExternal: (url: string) => void;
  getInputSelection: () => PaletteSelectionRange | null;
  focusInputSelection: (start: number, end: number) => void;
  positionInputCaret: (position: number, maxLength: number) => number | null;
  resizeInput: () => void;
  syncMirrorScroll: () => void;
  getCaretLineInfo: () => PaletteCaretLineInfo | null;
  scrollItemIntoView: (id: string) => void;
  measureVariantOverflow: () => boolean;
  afterRender: (fn: () => void) => void;
  scheduleFrame: (fn: () => void) => void;
}

interface PaletteDraftHistoryEntry {
  value: string;
  caret: number;
}

const MAX_UNDO_ENTRIES = 100;
const DIAG_PULSE_MS = 320;

function getPaletteKeyHints(input: {
  locale: Locale;
  itemCount: number;
  selectedItem: PaletteItem | null;
  isMac: boolean;
  hasActiveVariants?: boolean;
  zeroMatchActionKind?: ZeroMatchAction["kind"] | null;
  hasOperatorTabFill?: boolean;
  canDeleteUnit?: boolean;
  isBlockedApply?: boolean;
}): PaletteKeyHint[] {
  const { locale, zeroMatchActionKind } = input;
  const hints: PaletteKeyHint[] = [];

  if (input.itemCount > 1) {
    hints.push({
      id: "navigate",
      keys: [...SHORTCUT_KEY_LABELS.navigate],
      label: t(locale, "palette.hintNavigate"),
    });
  }

  if (input.hasActiveVariants) {
    hints.push({
      id: "autocomplete",
      keys: [SHORTCUT_KEY_LABELS.tab, SHORTCUT_KEY_LABELS.reverseTab],
      label: t(locale, "palette.hintSwitchVariant"),
    });
  } else if (zeroMatchActionKind === "exit-quotes") {
    hints.push({
      id: "autocomplete",
      keys: [SHORTCUT_KEY_LABELS.tab],
      label: t(locale, "palette.hintExitQuotes"),
    });
  } else if (
    zeroMatchActionKind === "auto-quote" ||
    input.hasOperatorTabFill ||
    (input.selectedItem && !input.selectedItem.disabled && input.selectedItem.fillRule !== "none")
  ) {
    hints.push({
      id: "autocomplete",
      keys: [SHORTCUT_KEY_LABELS.tab],
      label: t(locale, "palette.hintFill"),
    });
  }

  const wouldApply =
    zeroMatchActionKind != null ||
    input.selectedItem?.execute.type === "apply-query" ||
    input.selectedItem?.id === "apply-query";
  if (input.isBlockedApply && (!input.selectedItem || input.selectedItem.disabled || wouldApply)) {
    hints.push({
      id: "execute",
      keys: [SHORTCUT_KEY_LABELS.enter],
      label: t(locale, "palette.hintJumpToError"),
    });
  } else if (zeroMatchActionKind != null) {
    hints.push({
      id: "execute",
      keys: [SHORTCUT_KEY_LABELS.enter],
      label: t(locale, "palette.hintApply"),
    });
  } else if (input.selectedItem && !input.selectedItem.disabled) {
    let label = t(locale, "palette.hintRun");
    switch (input.selectedItem.kind) {
      case "filter-facet":
      case "sort-field":
        label = t(locale, "palette.hintOpen");
        break;
      case "filter-value":
      case "sort-direction":
      case "variant":
      case "filter-fallback":
        label = t(locale, "palette.hintApply");
        break;
      case "mod":
        label = t(locale, "palette.hintOpenLink");
        break;
      case "action":
        label = t(
          locale,
          input.selectedItem.id === "apply-query" ? "palette.hintApply" : "palette.hintRun",
        );
        break;
    }
    hints.push({
      id: "execute",
      keys: [SHORTCUT_KEY_LABELS.enter],
      label,
    });
  }

  if (input.canDeleteUnit) {
    hints.push({
      id: "delete-unit",
      keys: [deleteUnitShortcutLabel(input.isMac)],
      label: t(locale, "palette.hintDeleteUnit"),
    });
  }

  hints.push({
    id: "close",
    keys: [SHORTCUT_KEY_LABELS.escape],
    label: t(locale, "palette.hintExit"),
  });

  return hints;
}

function serializeKeyHints(hints: readonly PaletteKeyHint[]): string {
  return hints.map((h) => `${h.id}:${h.keys.join("+")}:${h.label}`).join("|");
}

/** Deep reactive Command Palette session owning draft, history, navigation, dispatch, and hints. */
export function createPaletteSession(host: PaletteSessionHost) {
  let isOpen = $state(false);
  let searchValue = $state("");
  let caretIndex = $state(0);
  let selectionEnd = $state(0);
  let selectedId = $state("");
  let selectedVariantKey = $state("");
  let compactMeanings = $state(false);
  let diagPulse = $state(false);

  let pendingProgrammaticCaret = false;
  let undoStack: PaletteDraftHistoryEntry[] = [];
  let redoStack: PaletteDraftHistoryEntry[] = [];
  let lastSnapshot: PaletteDraftHistoryEntry = { value: "", caret: 0 };
  let lastPointerPos = { x: -1, y: -1 };
  let lastHintsSig = "";
  let cachedHints: PaletteKeyHint[] = [];
  let diagPulseTimer: ReturnType<typeof setTimeout> | undefined;
  let diagPulseToken = 0;

  const model = $derived.by(() => {
    const state = host.getState();
    return buildPaletteModel({
      inputValue: searchValue,
      caret: caretIndex,
      locale: state.locale,
      servers: state.servers,
      activeServer: state.activeServer,
      sideFilters: state.sideFilters,
      sideCounts: state.sideCounts,
      categoryFilters: state.categoryFilters,
      availableCategories: state.availableCategories,
      sortBy: state.sortBy,
      sortDir: state.sortDir,
      theme: state.theme,
      allowThemeToggle: state.allowThemeToggle,
      filteredCount: state.filteredCount,
    });
  });

  const activeVariants = $derived<ActiveVariantRing | null>(
    caretIndex === selectionEnd && !model.hasHardErrors && model.mode === "query"
      ? model.variantRing
      : null,
  );
  const showVariantRing = $derived(activeVariants !== null);
  const activeVariantKey = $derived(
    activeVariants
      ? `${activeVariants.blockStart}:${activeVariants.blockEnd}:${activeVariants.variants[activeVariants.activeIdx]?.id ?? ""}`
      : "",
  );
  const variantItems = $derived<PaletteItem[]>(
    activeVariants
      ? activeVariants.variants.map((variant, idx) => ({
          id: variant.id,
          groupId: "query-variants",
          kind: "variant" as const,
          primaryText: variant.query,
          active: idx === activeVariants.activeIdx,
          iconKey: "query" as const,
          fillRule: "query" as const,
          fillValue: variant.query,
          fillCaret: variant.caret,
          execute: {
            type: "apply-query" as const,
            query: canonicalizeQueryForApply(variant.query),
          },
        }))
      : [],
  );
  const enabledItems = $derived<PaletteItem[]>(
    showVariantRing
      ? [...variantItems, ...model.items.filter((item) => item.kind === "mod" && !item.disabled)]
      : model.items.filter((item) => !item.disabled),
  );
  const selectedItem = $derived.by<PaletteItem | null>(() => {
    if (activeVariants && activeVariantKey !== selectedVariantKey) {
      const activeOpt = activeVariants.variants[activeVariants.activeIdx];
      if (activeOpt) {
        return variantItems.find((item) => item.id === activeOpt.id) ?? enabledItems[0] ?? null;
      }
    }
    return enabledItems.find((item) => item.id === selectedId) ?? enabledItems[0] ?? null;
  });
  const selectedDomId = $derived(selectedItem ? `cmd-opt-${selectedItem.id}` : undefined);
  const canDeleteUnit = $derived(
    isAtDeletableUnitBoundary(model.analysis, caretIndex, selectionEnd),
  );

  const stableHints = $derived.by<PaletteKeyHint[]>(() => {
    if (!isOpen) return [];
    const nextHints = getPaletteKeyHints({
      locale: host.getState().locale,
      itemCount: enabledItems.length,
      selectedItem,
      isMac: host.isMac,
      hasActiveVariants: showVariantRing,
      zeroMatchActionKind: model.zeroMatchAction?.kind ?? null,
      hasOperatorTabFill: model.operatorTabFill !== null,
      canDeleteUnit,
      isBlockedApply: model.isBlockedApply,
    });
    const nextSig = serializeKeyHints(nextHints);
    if (nextSig !== lastHintsSig) {
      lastHintsSig = nextSig;
      cachedHints = nextHints;
    }
    return cachedHints;
  });

  function reconcileSelection(): void {
    if (enabledItems.length === 0) {
      selectedId = "";
      return;
    }
    if (activeVariants && activeVariantKey !== selectedVariantKey) {
      const activeOpt = activeVariants.variants[activeVariants.activeIdx];
      selectedId = activeOpt?.id ?? enabledItems[0].id;
      selectedVariantKey = activeVariantKey;
      return;
    }
    if (!enabledItems.some((item) => item.id === selectedId)) {
      selectedId = enabledItems[0].id;
    }
  }

  function clearDiagPulseTimer(): void {
    diagPulseToken += 1;
    if (diagPulseTimer) {
      clearTimeout(diagPulseTimer);
      diagPulseTimer = undefined;
    }
  }

  function pushUndo(nextValue: string, nextCaret: number): void {
    const prev = lastSnapshot;
    if (prev.value !== nextValue || prev.caret !== nextCaret) {
      undoStack.push(prev);
      if (undoStack.length > MAX_UNDO_ENTRIES) undoStack.shift();
      redoStack = [];
    }
    lastSnapshot = { value: nextValue, caret: nextCaret };
  }

  function focusInputAt(position = searchValue.length): void {
    host.afterRender(() => {
      const clamped = host.positionInputCaret(position, searchValue.length);
      if (clamped !== null) {
        caretIndex = clamped;
        selectionEnd = clamped;
      }
      pendingProgrammaticCaret = false;
      host.syncMirrorScroll();
    });
  }

  function applyDraft(nextValue: string, nextCaret: number): void {
    pushUndo(nextValue, nextCaret);
    pendingProgrammaticCaret = true;
    selectedVariantKey = "";
    searchValue = nextValue;
    caretIndex = nextCaret;
    selectionEnd = nextCaret;
    reconcileSelection();
    focusInputAt(nextCaret);
  }

  function restoreDraft(entry: PaletteDraftHistoryEntry): void {
    lastSnapshot = entry;
    pendingProgrammaticCaret = true;
    selectedVariantKey = "";
    searchValue = entry.value;
    caretIndex = entry.caret;
    selectionEnd = entry.caret;
    reconcileSelection();
    focusInputAt(entry.caret);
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

  function open(): void {
    const initial = host.getState().paletteQuery;
    clearDiagPulseTimer();
    isOpen = true;
    searchValue = initial;
    caretIndex = 0;
    selectionEnd = initial.length;
    undoStack = [];
    redoStack = [];
    lastSnapshot = { value: initial, caret: initial.length };
    pendingProgrammaticCaret = false;
    selectedId = "";
    selectedVariantKey = "";
    compactMeanings = false;
    diagPulse = false;
    lastPointerPos = { x: -1, y: -1 };
    lastHintsSig = "";
    cachedHints = [];
    host.afterRender(() => {
      host.focusInputSelection(0, searchValue.length);
    });
  }

  function close(): void {
    clearDiagPulseTimer();
    isOpen = false;
    selectedId = "";
    selectedVariantKey = "";
    diagPulse = false;
    compactMeanings = false;
    pendingProgrammaticCaret = false;
    lastPointerPos = { x: -1, y: -1 };
    lastHintsSig = "";
    cachedHints = [];
  }

  function requestClose(): void {
    close();
    host.onClose();
  }

  function select(id: string): void {
    selectedId = id;
    selectedVariantKey = activeVariantKey;
  }

  function moveSelection(delta: number): void {
    if (enabledItems.length === 0) return;
    const currentIdx = enabledItems.findIndex((item) => item.id === (selectedItem?.id ?? ""));
    const baseIdx = currentIdx === -1 ? 0 : currentIdx;
    const nextIdx = (baseIdx + delta + enabledItems.length) % enabledItems.length;
    const nextItem = enabledItems[nextIdx];
    if (!nextItem) return;
    select(nextItem.id);
    host.afterRender(() => host.scrollItemIntoView(nextItem.id));
  }

  function syncCaretState(): void {
    if (pendingProgrammaticCaret) return;
    const sel = host.getInputSelection();
    if (!sel) return;
    caretIndex = sel.start ?? caretIndex;
    selectionEnd = sel.end ?? selectionEnd;
    reconcileSelection();
  }

  function triggerDiagPulse(): void {
    diagPulse = false;
    clearDiagPulseTimer();
    const token = diagPulseToken;
    host.afterRender(() => {
      if (token !== diagPulseToken || !isOpen) return;
      diagPulse = true;
      diagPulseTimer = setTimeout(() => {
        if (token !== diagPulseToken) return;
        diagPulse = false;
        diagPulseTimer = undefined;
      }, DIAG_PULSE_MS);
    });
  }

  function jumpToPrimaryError(): void {
    const err = model.analysis.primaryError;
    if (!err) return;
    triggerDiagPulse();
    const alreadyInside = caretIndex >= err.start && caretIndex <= err.end;
    if (!alreadyInside) {
      focusInputAt(err.start);
    } else {
      host.focusInputSelection(caretIndex, selectionEnd);
    }
  }

  function isApplyBlocked(query: string): boolean {
    return model.isBlockedApply || analyzeQuery(query, undefined, { forApply: true }).hasHardErrors;
  }

  function executeItem(item: PaletteItem): void {
    if (item.disabled) {
      if (item.id === "apply-query" && model.isBlockedApply) {
        jumpToPrimaryError();
      }
      return;
    }
    const op = item.execute;
    if (op.type === "apply-query" && isApplyBlocked(op.query)) {
      jumpToPrimaryError();
      return;
    }
    select(item.id);
    switch (op.type) {
      case "fill":
        applyDraft(op.nextInput, op.caret ?? op.nextInput.length);
        return;
      case "action":
        switch (op.action) {
          case "reset-filters":
            host.resetFilters();
            break;
          case "copy-port":
            void host.copyServerPort();
            break;
          case "export-txt":
            host.exportFiltered("text");
            break;
          case "export-markdown":
            host.exportFiltered("markdown");
            break;
          case "open-settings":
            host.openSettings();
            break;
          case "cycle-theme":
            host.cycleTheme();
            break;
        }
        requestClose();
        return;
      case "apply-query":
        host.applyQuery(op.query);
        requestClose();
        return;
      case "open-mod":
        host.openExternal(getBestModLink(op.mod, host.getState().locale).url);
        requestClose();
        return;
    }
  }

  function handleCompletion(reverse: boolean): boolean {
    if (showVariantRing && activeVariants) {
      const total = activeVariants.variants.length;
      if (total === 0) return true;
      const nextIdx = (activeVariants.activeIdx + (reverse ? -1 : 1) + total) % total;
      const nextVariant = activeVariants.variants[nextIdx];
      if (nextVariant) {
        applyDraft(nextVariant.query, nextVariant.caret);
      }
      return true;
    }
    if (model.zeroMatchAction) {
      const { nextInput, caret } = model.zeroMatchAction.tabFill;
      applyDraft(nextInput, caret);
      return true;
    }
    if (model.operatorTabFill && !reverse) {
      const { nextInput, caret } = model.operatorTabFill;
      applyDraft(nextInput, caret);
      return true;
    }
    const item = selectedItem;
    if (!item || item.disabled || item.fillRule === "none" || item.fillValue === undefined) {
      return false;
    }
    applyDraft(item.fillValue, item.fillCaret ?? item.fillValue.length);
    return true;
  }

  function handleEnter(): void {
    if (model.zeroMatchAction) {
      const query = model.zeroMatchAction.enterApply;
      if (isApplyBlocked(query)) {
        jumpToPrimaryError();
        return;
      }
      host.applyQuery(query);
      requestClose();
      return;
    }
    if (selectedItem && !selectedItem.disabled) {
      executeItem(selectedItem);
      return;
    }
    if (model.isBlockedApply) {
      jumpToPrimaryError();
    }
  }

  function handleTextInput(nextValue: string, explicitCaret?: number): void {
    searchValue = nextValue;
    selectedVariantKey = "";
    pendingProgrammaticCaret = false;
    if (explicitCaret !== undefined) {
      caretIndex = explicitCaret;
      selectionEnd = explicitCaret;
    } else {
      const sel = host.getInputSelection();
      if (sel) {
        caretIndex = sel.start ?? nextValue.length;
        selectionEnd = sel.end ?? caretIndex;
      } else {
        caretIndex = nextValue.length;
        selectionEnd = nextValue.length;
      }
    }
    pushUndo(nextValue, caretIndex);
    reconcileSelection();
    host.resizeInput();
    if (nextValue.length > 0) host.syncMirrorScroll();
  }

  function handleKeydown(event: PaletteKeyEventLike): void {
    if (event.isComposing || event.keyCode === 229) return;

    const modPrimary = host.isMac
      ? event.metaKey && !event.ctrlKey
      : event.ctrlKey && !event.metaKey;
    const keyLower = event.key.toLowerCase();

    // Session Undo / Redo (Ctrl/Cmd+Z, Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y).
    if (modPrimary && !event.altKey && keyLower === "z") {
      event.preventDefault();
      if (event.shiftKey) {
        redo();
      } else {
        undo();
      }
      return;
    }
    if (!host.isMac && event.ctrlKey && !event.altKey && !event.shiftKey && keyLower === "y") {
      event.preventDefault();
      redo();
      return;
    }

    // Backspace modifier split: plain Backspace = native 1-char delete; Ctrl/Option+Backspace = unit delete.
    if (event.key === "Backspace") {
      const unitMod = host.isMac
        ? event.altKey && !event.metaKey && !event.ctrlKey
        : event.ctrlKey && !event.altKey && !event.metaKey;
      if (unitMod) {
        const sel = host.getInputSelection();
        if (sel) {
          event.preventDefault();
          const result = structuredUnitDelete(
            model.analysis,
            sel.start ?? caretIndex,
            sel.end ?? selectionEnd,
          );
          applyDraft(result.nextInput, result.caret);
        }
      }
      return;
    }

    // Quote overtype: `"` right before closing `"` inside quotes advances past it.
    if (event.key === '"' && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const sel = host.getInputSelection();
      if (sel) {
        const overtype = handleQuoteOvertype(
          model.analysis,
          sel.start ?? caretIndex,
          sel.end ?? selectionEnd,
        );
        if (overtype) {
          event.preventDefault();
          pendingProgrammaticCaret = true;
          focusInputAt(overtype.caret);
          return;
        }
      }
    }

    // Operator auto-capitalization on Space (`not ` -> `NOT `).
    if (event.key === " " && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const sel = host.getInputSelection();
      if (sel) {
        const start = sel.start ?? caretIndex;
        const end = sel.end ?? selectionEnd;
        if (start === end) {
          const autoCap = handleOperatorAutoCapOnSpace(model.analysis, start);
          if (autoCap) {
            event.preventDefault();
            applyDraft(autoCap.nextInput, autoCap.caret);
            return;
          }
        }
      }
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const sel = host.getInputSelection();
      const collapsed = sel !== null && sel.start === sel.end;
      const lines = collapsed ? host.getCaretLineInfo() : null;
      if (lines && lines.total > 1) {
        const atListEdge = delta > 0 ? lines.line === lines.total - 1 : lines.line === 0;
        if (!atListEdge) return;
      }
      event.preventDefault();
      moveSelection(delta);
      return;
    }

    // ArrowLeft/ArrowRight/Home/End are pure caret movement (never trigger completions).
    if (
      event.key === "ArrowLeft" ||
      event.key === "ArrowRight" ||
      event.key === "Home" ||
      event.key === "End"
    ) {
      host.scheduleFrame(() => syncCaretState());
      return;
    }

    if (event.key === "Tab") {
      if (handleCompletion(event.shiftKey)) {
        event.preventDefault();
      }
      return;
    }

    if (event.key === "Enter") {
      event.preventDefault();
      handleEnter();
    }
  }

  function handleRowPointerMove(
    event: Pick<PointerEvent, "clientX" | "clientY">,
    item: PaletteItem,
  ): void {
    if (item.disabled) return;
    if (event.clientX === lastPointerPos.x && event.clientY === lastPointerPos.y) return;
    lastPointerPos = { x: event.clientX, y: event.clientY };
    select(item.id);
  }

  function measureVariantOverflow(): void {
    compactMeanings = showVariantRing ? host.measureVariantOverflow() : false;
  }

  function setCompactMeanings(value: boolean): void {
    compactMeanings = value;
  }

  return {
    get isOpen() {
      return isOpen;
    },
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
    get model() {
      return model;
    },
    get activeVariants() {
      return activeVariants;
    },
    get showVariantRing() {
      return showVariantRing;
    },
    get activeVariantKey() {
      return activeVariantKey;
    },
    get variantItems() {
      return variantItems;
    },
    get enabledItems() {
      return enabledItems;
    },
    get selectedItem() {
      return selectedItem;
    },
    get selectedDomId() {
      return selectedDomId;
    },
    get compactMeanings() {
      return compactMeanings;
    },
    get diagPulse() {
      return diagPulse;
    },
    get stableHints() {
      return stableHints;
    },
    open,
    close,
    select,
    moveSelection,
    syncCaretState,
    resizeInput: () => host.resizeInput(),
    syncMirrorScroll: () => host.syncMirrorScroll(),
    handleTextInput,
    handleKeydown,
    handleRowPointerMove,
    executeItem,
    jumpToPrimaryError,
    measureVariantOverflow,
    setCompactMeanings,
  };
}

export type PaletteSession = ReturnType<typeof createPaletteSession>;
