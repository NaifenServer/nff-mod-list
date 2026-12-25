<script lang="ts">
  import {
    AlertCircle,
    ArrowUpDown,
    Boxes,
    Check,
    ChevronRight,
    Copy,
    Download,
    ExternalLink,
    FileText,
    Filter,
    FolderTree,
    Monitor,
    Moon,
    Plug,
    RotateCcw,
    Search,
    Server,
    Settings,
    SlidersHorizontal,
    Sun,
    Tag,
  } from "@lucide/svelte";
  import { Dialog } from "bits-ui";
  import { tick, untrack } from "svelte";
  import {
    analyzeQuery,
    canonicalizeQueryForApply,
    formatQueryDiagnostic,
  } from "../../domain/query.js";
  import { t } from "../../i18n/index.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import {
    applyTabCompletion,
    buildPaletteModel,
    getPaletteKeyHints,
    handleOperatorAutoCapOnSpace,
    handleQuoteOvertype,
    isAtDeletableUnitBoundary,
    type PaletteItem,
    type PaletteKeyHint,
    type PaletteOpHost,
    runPaletteOp,
    serializeKeyHints,
    structuredUnitDelete,
    type VariantFormulaToken,
    type VariantMeaningPart,
  } from "../shared/commandPalette.js";
  import { isMacPlatform } from "../shared/platform.js";
  import {
    queryActiveSegmentIndexes,
    querySegmentClass,
    tokenizeQueryHighlight,
  } from "../shared/queryHighlight.js";

  interface HistoryEntry {
    value: string;
    caret: number;
  }

  let {
    open = $bindable(false),
    store,
    onOpenSettings,
  }: {
    open: boolean;
    store: CatalogStore;
    onOpenSettings: () => void;
  } = $props();

  const isMac = isMacPlatform();
  const PLACEHOLDER_TOKEN = "__KEY__";

  let searchValue = $state("");
  let selectedId = $state("");
  let caretIndex = $state(0);
  let selectionEnd = $state(0);
  let compactMeanings = $state(false);
  let diagPulse = $state(false);
  let diagPulseTimer: ReturnType<typeof setTimeout> | undefined;

  let undoStack: HistoryEntry[] = [];
  let redoStack: HistoryEntry[] = [];
  let lastSnapshot: HistoryEntry = { value: "", caret: 0 };
  let pendingProgrammaticCaret = false;
  let lastActiveVariantKey = "";

  let inputEl = $state<HTMLTextAreaElement | null>(null);
  let mirrorEl = $state<HTMLDivElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);
  let variantGridEl = $state<HTMLDivElement | null>(null);
  let lastPointerPos = { x: -1, y: -1 };
  let stableHints = $state<PaletteKeyHint[]>([]);
  let lastHintsSig = "";

  const model = $derived(
    buildPaletteModel({
      inputValue: searchValue,
      caret: caretIndex,
      locale: store.locale,
      servers: store.servers,
      activeServer: store.activeServer,
      sideFilters: store.sideFilters,
      sideCounts: store.sideCounts,
      categoryFilters: store.categoryFilters,
      availableCategories: store.availableCategories,
      sortBy: store.sortBy,
      sortDir: store.sortDir,
      theme: store.theme,
      filteredCount:
        store.activeMode === "filter" ? store.filterViewResults.length : store.filteredMods.length,
    }),
  );

  const highlightSegments = $derived(tokenizeQueryHighlight(searchValue, caretIndex));
  const activeHighlightIndexes = $derived(
    queryActiveSegmentIndexes(highlightSegments, caretIndex),
  );
  const activeVariants = $derived(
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

  const variantItems = $derived.by((): PaletteItem[] => {
    if (!showVariantRing || !activeVariants) return [];
    return activeVariants.variants.map((variant, idx) => ({
      id: variant.id,
      groupId: "query-variants",
      kind: "variant" as const,
      primaryText: variant.query,
      active: idx === activeVariants!.activeIdx,
      iconKey: "query" as const,
      fillRule: "query" as const,
      fillValue: variant.query,
      fillCaret: variant.caret,
      execute: {
        type: "apply-query" as const,
        query: canonicalizeQueryForApply(variant.query),
      },
    }));
  });

  const enabledItems = $derived.by((): PaletteItem[] => {
    if (showVariantRing) {
      const previewMods = model.items.filter((item) => item.kind === "mod" && !item.disabled);
      return [...variantItems, ...previewMods];
    }
    return model.items.filter((item) => !item.disabled);
  });

  const selectedItem = $derived(
    enabledItems.find((item) => item.id === selectedId) ?? enabledItems[0] ?? null,
  );
  const selectedDomId = $derived(selectedItem ? `cmd-opt-${selectedItem.id}` : undefined);
  const placeholderParts = $derived.by(() => {
    const template = t(store.locale, "palette.inputPlaceholder", { key: PLACEHOLDER_TOKEN });
    const idx = template.indexOf(PLACEHOLDER_TOKEN);
    if (idx === -1) return { before: template, hasKey: false, after: "" };
    return {
      before: template.slice(0, idx),
      hasKey: true,
      after: template.slice(idx + PLACEHOLDER_TOKEN.length),
    };
  });

  const canDeleteUnit = $derived(isAtDeletableUnitBoundary(searchValue, caretIndex, selectionEnd));

  $effect(() => {
    if (open) {
      const initial = untrack(() => store.paletteQuery);
      searchValue = initial;
      caretIndex = 0;
      selectionEnd = initial.length;
      selectedId = "";
      compactMeanings = false;
      diagPulse = false;
      undoStack = [];
      redoStack = [];
      lastSnapshot = { value: initial, caret: initial.length };
      lastActiveVariantKey = "";
      lastPointerPos = { x: -1, y: -1 };
      void tick().then(() => {
        if (!inputEl) return;
        resizeInput();
        inputEl.focus();
        inputEl.setSelectionRange(0, searchValue.length);
      });
    } else {
      selectedId = "";
      diagPulse = false;
      lastActiveVariantKey = "";
      lastHintsSig = "";
      stableHints = [];
      if (diagPulseTimer) {
        clearTimeout(diagPulseTimer);
        diagPulseTimer = undefined;
      }
    }
  });

  // Preserve current selection as long as it remains valid; snap to active variant when a ring opens or switches.
  $effect(() => {
    if (!open) return;
    const valid = enabledItems;
    if (activeVariantKey !== lastActiveVariantKey) {
      lastActiveVariantKey = activeVariantKey;
      if (activeVariants) {
        const activeOpt = activeVariants.variants[activeVariants.activeIdx];
        if (activeOpt) {
          selectedId = activeOpt.id;
          return;
        }
      }
    }
    if (valid.length === 0) {
      if (selectedId !== "") selectedId = "";
      return;
    }
    if (!valid.some((item) => item.id === selectedId)) {
      selectedId = valid[0].id;
    }
  });

  // Update footer keybind hints only when accepted keys or labels actually change.
  $effect(() => {
    if (!open) return;
    const nextHints = getPaletteKeyHints({
      locale: store.locale,
      itemCount: enabledItems.length,
      selectedItem,
      isMac,
      hasActiveVariants: showVariantRing,
      zeroMatchActionKind: model.zeroMatchAction?.kind ?? null,
      hasOperatorTabFill: model.operatorTabFill !== null,
      canDeleteUnit,
      isBlockedApply: model.isBlockedApply,
    });
    const nextSig = serializeKeyHints(nextHints);
    if (nextSig !== lastHintsSig) {
      lastHintsSig = nextSig;
      stableHints = nextHints;
    }
  });

  // Measure whether Query Variants subgrid overflows and switch to A/B/C/D compression.
  function measureVariantOverflow(): void {
    const grid = variantGridEl;
    const list = listEl;
    if (!grid || !list || !showVariantRing) {
      compactMeanings = false;
      return;
    }
    grid.classList.add("variantRowsMeasuring");
    try {
      const rows = Array.from(grid.querySelectorAll<HTMLElement>(".variantRow"));
      if (rows.length === 0) {
        compactMeanings = false;
        return;
      }
      const available = list.clientWidth - 12;
      const overflows =
        grid.scrollWidth > available ||
        rows.some((row) => {
          let total = 18 + 32;
          for (const child of Array.from(row.children)) {
            if (child.classList.contains("variantRowSpacer")) continue;
            total += Math.ceil(child.getBoundingClientRect().width);
          }
          return total > available;
        });
      compactMeanings = overflows;
    } finally {
      grid.classList.remove("variantRowsMeasuring");
    }
  }

  $effect(() => {
    if (!open || !showVariantRing || !variantGridEl || !listEl) {
      compactMeanings = false;
      return;
    }
    void activeVariantKey;
    void activeVariants?.variants.length;
    void store.locale;
    void tick().then(() => measureVariantOverflow());
    const observer = new ResizeObserver(() => measureVariantOverflow());
    observer.observe(listEl);
    return () => observer.disconnect();
  });

  function pushUndo(nextValue: string, nextCaret: number): void {
    const prev = lastSnapshot;
    if (prev.value !== nextValue || prev.caret !== nextCaret) {
      undoStack.push(prev);
      if (undoStack.length > 100) undoStack.shift();
      redoStack = [];
    }
    lastSnapshot = { value: nextValue, caret: nextCaret };
  }

  function applyDraft(nextValue: string, nextCaret: number): void {
    pushUndo(nextValue, nextCaret);
    pendingProgrammaticCaret = true;
    searchValue = nextValue;
    caretIndex = nextCaret;
    selectionEnd = nextCaret;
    focusInputAt(nextCaret);
  }

  function triggerDiagPulse(): void {
    diagPulse = false;
    if (diagPulseTimer) clearTimeout(diagPulseTimer);
    void tick().then(() => {
      diagPulse = true;
      diagPulseTimer = setTimeout(() => {
        diagPulse = false;
        diagPulseTimer = undefined;
      }, 320);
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
      inputEl?.focus();
    }
  }

  function syncCaretState(): void {
    if (!inputEl || pendingProgrammaticCaret) return;
    const start = inputEl.selectionStart;
    const end = inputEl.selectionEnd;
    if (start !== null) caretIndex = start;
    if (end !== null) selectionEnd = end;
  }

  function syncMirrorScroll(): void {
    if (!inputEl || !mirrorEl) return;
    mirrorEl.scrollLeft = inputEl.scrollLeft;
    mirrorEl.scrollTop = inputEl.scrollTop;
  }

  function resizeInput(): void {
    if (!inputEl) return;
    inputEl.style.height = "auto";
    inputEl.style.height = `${inputEl.scrollHeight}px`;
    syncMirrorScroll();
  }

  $effect(() => {
    if (searchValue.length > 0) syncMirrorScroll();
  });

  $effect(() => {
    const onResize = () => resizeInput();
    window.addEventListener("resize", onResize);
    void document.fonts.ready.then(() => resizeInput());
    return () => window.removeEventListener("resize", onResize);
  });

  function focusInputAt(position = searchValue.length): void {
    void tick().then(() => {
      if (!inputEl) {
        pendingProgrammaticCaret = false;
        return;
      }
      resizeInput();
      inputEl.focus();
      const caret = Math.min(Math.max(position, 0), searchValue.length);
      inputEl.setSelectionRange(caret, caret);
      caretIndex = caret;
      selectionEnd = caret;
      pendingProgrammaticCaret = false;
      syncMirrorScroll();
    });
  }

  function scrollSelectedIntoView(id: string): void {
    void tick().then(() => {
      const container = listEl;
      if (!container) return;
      const target = container.querySelector<HTMLElement>(`[data-item-id="${CSS.escape(id)}"]`);
      target?.scrollIntoView({ block: "nearest" });
    });
  }

  function moveSelection(delta: number): void {
    const valid = enabledItems;
    if (valid.length === 0) return;
    const currentIdx = valid.findIndex((item) => item.id === (selectedItem?.id ?? ""));
    const baseIdx = currentIdx === -1 ? 0 : currentIdx;
    const nextIdx = (baseIdx + delta + valid.length) % valid.length;
    const nextItem = valid[nextIdx];
    selectedId = nextItem.id;
    scrollSelectedIntoView(nextItem.id);
  }

  const opHost: PaletteOpHost = {
    resetFilters: () => store.resetFilters(),
    copyServerPort: () => void store.copyServerPort(),
    exportFiltered: (format) => store.exportFiltered(format),
    cycleTheme: () => store.cycleTheme(),
    applyQuery: (query) => store.applyQuery(query),
    openSettings: () => onOpenSettings(),
    openExternal: (url) => window.open(url, "_blank", "noopener,noreferrer"),
  };

  function isQueryApplyBlocked(query: string): boolean {
    return model.isBlockedApply || analyzeQuery(query, undefined, { forApply: true }).hasHardErrors;
  }

  function executeItem(item: PaletteItem): void {
    if (item.disabled) {
      if (item.id === "apply-query" && model.isBlockedApply) {
        jumpToPrimaryError();
      }
      return;
    }
    if (item.execute.type === "apply-query" && isQueryApplyBlocked(item.execute.query)) {
      jumpToPrimaryError();
      return;
    }
    selectedId = item.id;
    const outcome = runPaletteOp(item.execute, opHost);
    if (outcome.type === "fill") {
      applyDraft(outcome.nextInput, outcome.caret ?? outcome.nextInput.length);
    } else if (outcome.close) {
      open = false;
    }
  }

  function cycleVariantRing(delta: number): void {
    if (!activeVariants || activeVariants.variants.length === 0) return;
    const total = activeVariants.variants.length;
    const nextIdx = (activeVariants.activeIdx + delta + total) % total;
    const nextVariant = activeVariants.variants[nextIdx];
    applyDraft(nextVariant.query, nextVariant.caret);
  }

  function handleCompletion(reverse: boolean): boolean {
    if (showVariantRing && activeVariants) {
      cycleVariantRing(reverse ? -1 : 1);
      return true;
    }
    if (model.zeroMatchAction) {
      const { nextInput, caret } = model.zeroMatchAction.tabFill;
      applyDraft(nextInput, caret);
      return true;
    }
    if (model.operatorTabFill && !reverse) {
      applyDraft(model.operatorTabFill.nextInput, model.operatorTabFill.caret);
      return true;
    }
    const item = selectedItem;
    if (!item || item.disabled) return false;
    const next = applyTabCompletion(searchValue, item);
    if (next === null) return false;
    applyDraft(next, item.fillCaret ?? next.length);
    return true;
  }

  function caretLineInfo(): { line: number; total: number } | null {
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

  function restoreDraft(entry: HistoryEntry): void {
    lastSnapshot = entry;
    pendingProgrammaticCaret = true;
    searchValue = entry.value;
    caretIndex = entry.caret;
    selectionEnd = entry.caret;
    focusInputAt(entry.caret);
  }

  function handleUndo(): boolean {
    if (undoStack.length === 0) return false;
    redoStack.push({ value: searchValue, caret: caretIndex });
    restoreDraft(undoStack.pop()!);
    return true;
  }

  function handleRedo(): boolean {
    if (redoStack.length === 0) return false;
    undoStack.push({ value: searchValue, caret: caretIndex });
    restoreDraft(redoStack.pop()!);
    return true;
  }

  function handleInputKeydown(event: KeyboardEvent): void {
    if (event.isComposing || event.keyCode === 229) return;

    const modPrimary = isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
    const keyLower = event.key.toLowerCase();

    // Session Undo / Redo (Ctrl/Cmd+Z, Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y).
    if (modPrimary && !event.altKey && keyLower === "z") {
      event.preventDefault();
      if (event.shiftKey) handleRedo();
      else handleUndo();
      return;
    }
    if (!isMac && event.ctrlKey && !event.altKey && !event.shiftKey && keyLower === "y") {
      event.preventDefault();
      handleRedo();
      return;
    }

    // Backspace modifier split: plain Backspace = native 1-char delete; Ctrl/Option+Backspace = unit delete.
    if (event.key === "Backspace") {
      const unitMod = isMac ? event.altKey && !event.metaKey && !event.ctrlKey : event.ctrlKey && !event.altKey && !event.metaKey;
      if (unitMod && inputEl) {
        event.preventDefault();
        const result = structuredUnitDelete(
          searchValue,
          inputEl.selectionStart ?? caretIndex,
          inputEl.selectionEnd ?? selectionEnd,
        );
        applyDraft(result.nextInput, result.caret);
      }
      return;
    }

    // Quote overtype: `"` right before closing `"` inside quotes advances past it.
    if (event.key === '"' && !event.ctrlKey && !event.metaKey && !event.altKey && inputEl) {
      const overtype = handleQuoteOvertype(
        searchValue,
        inputEl.selectionStart ?? caretIndex,
        inputEl.selectionEnd ?? selectionEnd,
      );
      if (overtype) {
        event.preventDefault();
        pendingProgrammaticCaret = true;
        focusInputAt(overtype.caret);
        return;
      }
    }

    // Operator auto-capitalization on Space (`not ` -> `NOT `).
    if (event.key === " " && !event.ctrlKey && !event.metaKey && !event.altKey && inputEl) {
      const start = inputEl.selectionStart ?? caretIndex;
      const end = inputEl.selectionEnd ?? selectionEnd;
      if (start === end) {
        const autoCap = handleOperatorAutoCapOnSpace(searchValue, start);
        if (autoCap) {
          event.preventDefault();
          applyDraft(autoCap.nextInput, autoCap.caret);
          return;
        }
      }
    }

    if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      const delta = event.key === "ArrowDown" ? 1 : -1;
      const collapsed = inputEl !== null && inputEl.selectionStart === inputEl.selectionEnd;
      const lines = collapsed ? caretLineInfo() : null;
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
      requestAnimationFrame(() => syncCaretState());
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
      if (model.zeroMatchAction) {
        if (isQueryApplyBlocked(model.zeroMatchAction.enterApply)) {
          jumpToPrimaryError();
          return;
        }
        store.applyQuery(model.zeroMatchAction.enterApply);
        open = false;
        return;
      }
      if (selectedItem && !selectedItem.disabled) {
        executeItem(selectedItem);
        return;
      }
      if (model.isBlockedApply) {
        jumpToPrimaryError();
      }
      return;
    }
  }

  function handleRowPointerMove(event: PointerEvent, item: PaletteItem): void {
    if (item.disabled) return;
    if (event.clientX === lastPointerPos.x && event.clientY === lastPointerPos.y) return;
    lastPointerPos = { x: event.clientX, y: event.clientY };
    selectedId = item.id;
  }

  function formulaTokenClass(token: VariantFormulaToken): string {
    const base =
      token.kind === "paren"
        ? "vt vtParen"
        : token.kind === "slot"
          ? "vt vtSlot"
          : token.text === "NOT"
            ? "vt vtNot"
            : token.text === "OR"
              ? "vt vtOr"
              : "vt vtAnd";
    return token.diff ? `${base} vtDiff` : base;
  }

  function meaningPartClass(part: VariantMeaningPart): string {
    switch (part.kind) {
      case "exclude":
        return "mpExclude";
      case "include":
        return "mpInclude";
      case "and":
        return "mpAnd";
      case "or":
        return "mpOr";
      case "paren":
        return "mpParen";
      case "val":
        return "mpVal";
      case "punct":
        return "mpPunct";
    }
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Portal>
    <Dialog.Overlay class="dialogOverlay fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
    <Dialog.Content
      class="dialogContent fixed left-1/2 top-[12vh] z-50 w-[min(680px,92vw)] -translate-x-1/2 overflow-hidden overscroll-contain rounded-xl border bg-popover text-popover-foreground shadow-lg focus:outline-none"
    >
      <Dialog.Title class="sr-only">{t(store.locale, "palette.title")}</Dialog.Title>
      <Dialog.Description class="sr-only">
        {t(store.locale, "palette.description")}
      </Dialog.Description>

      <div class="flex flex-col">
        <!-- Input Bar -->
        <div class="group flex items-center gap-2.5 border-b px-3.5 py-2.5">
          <Search
            aria-hidden="true"
            class="commandPaletteSearchIcon size-4 shrink-0 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground"
          />
          <div class="relative min-w-0 flex-1">
            {#if searchValue.length === 0}
              <div
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 z-0 flex items-center gap-1 select-none text-sm leading-5 text-muted-foreground"
              >
                <span>{placeholderParts.before}</span>{#if placeholderParts.hasKey}<kbd
                    class="rounded border bg-background px-1 py-0 font-mono text-[0.6875rem] leading-4 text-foreground shadow-2xs [@media(pointer:coarse)]:hidden"
                  >:</kbd><span class="hidden [@media(pointer:coarse)]:inline">:</span>{/if}<span>{
                  placeholderParts.after
                }</span>
              </div>
            {:else}
              <div
                bind:this={mirrorEl}
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden whitespace-pre-wrap text-sm leading-5 text-transparent [overflow-wrap:anywhere]"
              >
                {#each highlightSegments as segment, index (index)}<span
                    class={querySegmentClass(segment, activeHighlightIndexes.includes(index))}
                  >{segment.text}</span>{/each}
              </div>
            {/if}
            <textarea
              bind:this={inputEl}
              bind:value={searchValue}
              rows={1}
              role="combobox"
              aria-label={t(store.locale, "palette.title")}
              aria-expanded="true"
              aria-autocomplete="list"
              aria-controls="command-palette-listbox"
              aria-activedescendant={selectedDomId}
              aria-describedby={model.analysis.primaryError ? "command-palette-diagnostic" : undefined}
              autocomplete="off"
              autocorrect="off"
              spellcheck={false}
              placeholder=""
              onkeydown={handleInputKeydown}
              oninput={() => {
                syncCaretState();
                pushUndo(searchValue, caretIndex);
                resizeInput();
              }}
              onclick={syncCaretState}
              onkeyup={syncCaretState}
              onselect={syncCaretState}
              onscroll={syncMirrorScroll}
              class="relative z-10 block w-full resize-none overflow-hidden bg-transparent p-0 text-sm leading-5 text-foreground focus:outline-none [overflow-wrap:anywhere]"
            ></textarea>
          </div>
          {#if !model.hasHardErrors && (model.mode === "query" || model.matchedModsCount > 0)}
            <span
              class="shrink-0 rounded border bg-muted/60 px-1.5 py-0.5 font-mono text-[0.65625rem] text-muted-foreground"
            >
              {model.matchedModsCount}
            </span>
          {/if}
        </div>

        <!-- Compact single-line diagnostic strip (only on live hard syntax errors) -->
        {#if model.analysis.primaryError}
          <div
            id="command-palette-diagnostic"
            role="status"
            aria-live="polite"
            class={`commandPaletteDiag border-b${diagPulse ? " commandPaletteDiagPulse" : ""}`}
          >
            <button
              type="button"
              onclick={jumpToPrimaryError}
              class="touch-target-compact flex w-full items-center justify-between gap-2 px-3.5 py-1.5 text-left text-[0.6875rem] cursor-pointer"
            >
              <span class="flex min-w-0 items-center gap-1.5">
                <AlertCircle class="size-3.5 shrink-0" aria-hidden="true" />
                <span class="truncate font-medium">
                  {formatQueryDiagnostic(model.analysis.primaryError, store.locale)}
                </span>
              </span>
              {#if model.analysis.extraErrorCount > 0}
                <span
                  class="shrink-0 rounded border border-destructive/35 px-1 py-0 font-mono text-[0.625rem]"
                >
                  +{model.analysis.extraErrorCount}
                </span>
              {/if}
            </button>
          </div>
        {/if}

        <!-- Results Listbox -->
        <div
          bind:this={listEl}
          id="command-palette-listbox"
          role="listbox"
          aria-label={t(store.locale, "palette.title")}
          class="max-h-[400px] overflow-y-auto overscroll-contain p-1.5"
        >
          {#if enabledItems.length === 0 && model.items.length === 0}
            <div class="commandPaletteEmpty py-10 text-center text-xs text-muted-foreground">
              {t(store.locale, "palette.empty")}
            </div>
          {:else}
            {#if showVariantRing && activeVariants}
              <div role="group" aria-labelledby="cmd-group-query-variants">
                <div
                  id="cmd-group-query-variants"
                  class="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[0.6875rem] font-medium text-muted-foreground"
                >
                  <span>{t(store.locale, "palette.variantsHeading")}</span>
                  <kbd
                    class="rounded border bg-muted/60 px-1.5 py-0.5 font-mono text-[0.625rem] [@media(pointer:coarse)]:hidden"
                  >
                    Tab ↻ {activeVariants.activeIdx + 1}/{activeVariants.variants.length}
                  </kbd>
                </div>
                <div
                  bind:this={variantGridEl}
                  class="variantRowsGrid"
                  data-compact-meanings={compactMeanings ? "true" : "false"}
                >
                  {#each activeVariants.variants as variant, idx (variant.id)}
                    {@const isSelected = selectedItem?.id === variant.id}
                    {@const isActive = idx === activeVariants.activeIdx}
                    <button
                      id={`cmd-opt-${variant.id}`}
                      type="button"
                      role="option"
                      tabindex={-1}
                      aria-selected={isSelected}
                      data-item-id={variant.id}
                      data-selected={isSelected ? "" : undefined}
                      data-active={isActive ? "" : undefined}
                      onpointermove={(e) => handleRowPointerMove(e, variantItems[idx])}
                      onclick={() => executeItem(variantItems[idx])}
                      class="variantRow touch-target-compact"
                    >
                      <span class="variantCheck" aria-hidden="true">{isActive ? "✓" : ""}</span>
                      <span class="variantFormulaCol">
                        {#each variant.formula as token, tIdx (tIdx)}<span
                            class={formulaTokenClass(token)}
                          >{token.text}</span>{/each}
                      </span>
                      <span class="variantRowSpacer" aria-hidden="true"></span>
                      <span class="variantMeaningCol">
                        <span class="variantMeaningFull">
                          {#each variant.meaningParts as part, pIdx (pIdx)}<span
                              class={meaningPartClass(part)}
                            >{part.text}</span>{/each}
                        </span>
                        <span class="variantMeaningCompact">
                          {#each variant.meaningParts as part, pIdx (pIdx)}<span
                              class={meaningPartClass(part)}
                            >{
                              part.kind === "val" && part.slot ? part.slot : part.text
                            }</span>{/each}
                        </span>
                      </span>
                      <span class="variantCount">{variant.matches}</span>
                    </button>
                  {/each}
                </div>
              </div>
            {/if}

            {#each model.groups as group, groupIdx (group.id)}
              {#if showVariantRing && group.id === "query-apply"}
                <!-- Query Variants ring replaces the duplicate Apply Query row -->
              {:else}
                {#if groupIdx > 0 || (showVariantRing && group.id !== "query-apply")}
                  <div class="my-1.5 h-px bg-border" aria-hidden="true"></div>
                {/if}
                <div role="group" aria-labelledby={`cmd-group-${group.id}`}>
                  <div
                    id={`cmd-group-${group.id}`}
                    class="px-2.5 py-1.5 text-[0.6875rem] font-medium text-muted-foreground"
                  >
                    {group.heading}
                  </div>
                  <div class="space-y-0.5">
                    {#each group.items as item (item.id)}
                      {@const isSelected = selectedItem?.id === item.id}
                      <button
                        id={`cmd-opt-${item.id}`}
                        type="button"
                        role="option"
                        tabindex={-1}
                        aria-selected={isSelected}
                        aria-disabled={item.disabled ? "true" : undefined}
                        disabled={item.disabled}
                        data-item-id={item.id}
                        data-selected={isSelected ? "" : undefined}
                        data-disabled={item.disabled ? "" : undefined}
                        onpointermove={(e) => handleRowPointerMove(e, item)}
                        onclick={() => executeItem(item)}
                        class="commandPaletteRow touch-target-compact group flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:opacity-40 cursor-pointer"
                      >
                        <span class="flex min-w-0 items-center gap-2">
                          {#if item.iconKey === "sorts"}
                            <SlidersHorizontal class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "filters"}
                            <FolderTree class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "reset"}
                            <RotateCcw class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "copy"}
                            <Copy class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "export-txt"}
                            <Download class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "export-md"}
                            <FileText class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "settings"}
                            <Settings class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "theme"}
                            {#if store.theme === "light"}
                              <Sun class="size-3.5 shrink-0" aria-hidden="true" />
                            {:else if store.theme === "dark"}
                              <Moon class="size-3.5 shrink-0" aria-hidden="true" />
                            {:else}
                              <Monitor class="size-3.5 shrink-0" aria-hidden="true" />
                            {/if}
                          {:else if item.iconKey === "sort"}
                            <ArrowUpDown class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "server"}
                            <Server class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "side"}
                            <Filter class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "category"}
                            <Tag class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "mod"}
                            <Boxes class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "plugin"}
                            <Plug class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else if item.iconKey === "query"}
                            <Check class="size-3.5 shrink-0" aria-hidden="true" />
                          {:else}
                            <Search class="size-3.5 shrink-0" aria-hidden="true" />
                          {/if}

                          <span class="truncate font-medium text-foreground">
                            {item.primaryText}
                          </span>
                          {#if item.secondaryText}
                            <span class="truncate text-[0.6875rem] text-muted-foreground">
                              {item.secondaryText}
                            </span>
                          {/if}
                        </span>

                        <span class="flex shrink-0 items-center gap-1.5">
                          {#if item.trailingText}
                            <span class="font-mono text-[0.6875rem]">{item.trailingText}</span>
                          {/if}
                          {#if item.active}
                            <Check class="size-3.5 text-primary" aria-hidden="true" />
                          {/if}
                          {#if item.kind === "filter-facet"}
                            <ChevronRight
                              class="commandPaletteChevron size-3.5 opacity-70"
                              aria-hidden="true"
                            />
                          {:else if item.kind === "mod"}
                            <ExternalLink class="size-3 opacity-75" aria-hidden="true" />
                          {/if}
                        </span>
                      </button>
                    {/each}
                  </div>
                </div>
              {/if}
            {/each}
          {/if}
        </div>

        <!-- Dynamic Keyboard Controls Footer -->
        <div class="flex flex-wrap items-center justify-between gap-2 border-t bg-muted/35 px-3.5 py-2 text-[0.6875rem] text-muted-foreground">
          <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
            {#each stableHints as hint (hint.id)}
              <span class="commandPaletteHint inline-flex items-center gap-1">
                {#each hint.keys as k (k)}
                  <kbd
                    class="rounded border bg-background px-1.5 py-0.5 font-mono text-[0.625rem] text-foreground shadow-2xs [@media(pointer:coarse)]:hidden"
                  >
                    {k}
                  </kbd>
                {/each}
                <span>{hint.label}</span>
              </span>
            {/each}
          </div>
          <span class="hidden sm:inline font-mono text-[0.625rem] opacity-70">
            {t(store.locale, "palette.booleanHint")}
          </span>
        </div>
      </div>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
