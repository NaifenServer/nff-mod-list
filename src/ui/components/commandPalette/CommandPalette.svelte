<script lang="ts">
  import { tick, untrack } from "svelte";
  import { isDarkOnlyView } from "../../../domain/appearance.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { createPaletteController } from "../../commandPalette/controller.svelte.js";
  import {
    focusPaletteInputSelection,
    getPaletteCaretLineInfo,
    measurePaletteVariantOverflow,
    positionPaletteInputCaret,
    resizePaletteInput,
    scrollPaletteItemIntoView,
    syncPaletteMirrorScroll,
  } from "../../commandPalette/dom.js";
  import { createPaletteDraft } from "../../commandPalette/draft.svelte.js";
  import {
    isPaletteQueryApplyBlocked,
    resolvePaletteCompletion,
    resolvePaletteEnter,
    resolvePaletteKeydown,
  } from "../../commandPalette/keyboard.js";
  import { buildPaletteModel } from "../../commandPalette/model.js";
  import { runPaletteOp } from "../../commandPalette/operations.js";
  import type { PaletteItem } from "../../commandPalette/types.js";
  import {
    buildVariantPaletteItems,
    resolveActiveVariants,
    resolveEnabledItems,
    resolveSelectedDomId,
    resolveSelectedItem,
    resolveSelectionMove,
    resolveVariantKey,
  } from "../../commandPalette/view.js";
  import { isAtDeletableUnitBoundary } from "../../commandPalette/editor.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import * as Dialog from "../../shadcn/lib/dialog.js";
  import PaletteDiagnostics from "./PaletteDiagnostics.svelte";
  import PaletteInputBar from "./PaletteInputBar.svelte";
  import PaletteKeyHints from "./PaletteKeyHints.svelte";
  import PaletteResults from "./PaletteResults.svelte";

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
  const isMinecraft = $derived(store.view === "minecraft");
  const draft = createPaletteDraft();
  const controller = createPaletteController();

  let inputEl = $state<HTMLTextAreaElement | null>(null);
  let mirrorEl = $state<HTMLDivElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);
  let variantGridEl = $state<HTMLDivElement | null>(null);

  const model = $derived(
    buildPaletteModel({
      inputValue: draft.searchValue,
      caret: draft.caretIndex,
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
      allowThemeToggle: !isDarkOnlyView(store.view),
      filteredCount:
        store.activeMode === "filter" ? store.filterViewResults.length : store.filteredMods.length,
    }),
  );

  const activeVariants = $derived(resolveActiveVariants(model, draft.caretIndex, draft.selectionEnd));
  const showVariantRing = $derived(activeVariants !== null);
  const activeVariantKey = $derived(resolveVariantKey(activeVariants));
  const variantItems = $derived(buildVariantPaletteItems(activeVariants));
  const enabledItems = $derived(resolveEnabledItems(model, showVariantRing, variantItems));
  const selectedItem = $derived(resolveSelectedItem(enabledItems, controller.selectedId));
  const selectedDomId = $derived(resolveSelectedDomId(selectedItem));
  const canDeleteUnit = $derived(
    isAtDeletableUnitBoundary(model.analysis, draft.caretIndex, draft.selectionEnd),
  );

  $effect(() => {
    if (open) {
      const initial = untrack(() => store.paletteQuery);
      draft.reset(initial);
      controller.resetOpen();
      void tick().then(() => {
        if (!inputEl) return;
        focusPaletteInputSelection(inputEl, mirrorEl, 0, draft.searchValue.length);
      });
    } else {
      controller.resetClosed();
    }
  });

  // Preserve current selection as long as it remains valid; snap to active variant when a ring opens or switches.
  $effect(() => {
    if (!open) return;
    controller.reconcileSelection(enabledItems, activeVariantKey, activeVariants);
  });

  // Update footer keybind hints only when accepted keys or labels actually change.
  $effect(() => {
    if (!open) return;
    controller.syncHints({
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
  });

  // Measure whether Query Variants subgrid overflows and switch to A/B/C/D compression.
  function measureVariantOverflow(): void {
    if (!showVariantRing) {
      controller.setCompactMeanings(false);
      return;
    }
    controller.setCompactMeanings(measurePaletteVariantOverflow(variantGridEl, listEl));
  }

  $effect(() => {
    if (!open || !showVariantRing || !variantGridEl || !listEl) {
      controller.setCompactMeanings(false);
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

  $effect(() => {
    if (draft.searchValue.length > 0) syncMirrorScroll();
  });

  $effect(() => {
    const onResize = () => resizeInput();
    window.addEventListener("resize", onResize);
    void document.fonts.ready.then(() => resizeInput());
    return () => window.removeEventListener("resize", onResize);
  });

  function syncCaretState(): void {
    if (!inputEl) return;
    draft.syncCaret(inputEl.selectionStart, inputEl.selectionEnd);
  }

  function syncMirrorScroll(): void {
    syncPaletteMirrorScroll(inputEl, mirrorEl);
  }

  function resizeInput(): void {
    resizePaletteInput(inputEl, mirrorEl);
  }

  function focusInputAt(position = draft.searchValue.length): void {
    void tick().then(() => {
      if (!inputEl) {
        draft.releaseProgrammaticCaret();
        return;
      }
      const caret = positionPaletteInputCaret(inputEl, mirrorEl, position, draft.searchValue.length);
      draft.setCaret(caret);
      draft.releaseProgrammaticCaret();
      syncMirrorScroll();
    });
  }

  function scrollSelectedIntoView(id: string): void {
    void tick().then(() => scrollPaletteItemIntoView(listEl, id));
  }

  function moveSelection(delta: number): void {
    const nextItem = resolveSelectionMove(enabledItems, selectedItem, delta);
    if (!nextItem) return;
    controller.select(nextItem.id);
    scrollSelectedIntoView(nextItem.id);
  }

  const opHost = {
    resetFilters: () => store.resetFilters(),
    copyServerPort: () => void store.copyServerPort(),
    exportFiltered: (format: "text" | "markdown") => store.exportFiltered(format),
    cycleTheme: () => store.cycleTheme(),
    applyQuery: (query: string) => store.applyQuery(query),
    openSettings: () => onOpenSettings(),
    openExternal: (url: string) => window.open(url, "_blank", "noopener,noreferrer"),
  };

  function executeItem(item: PaletteItem): void {
    if (item.disabled) {
      if (item.id === "apply-query" && model.isBlockedApply) {
        jumpToPrimaryError();
      }
      return;
    }
    if (
      item.execute.type === "apply-query" &&
      isPaletteQueryApplyBlocked(model, item.execute.query)
    ) {
      jumpToPrimaryError();
      return;
    }
    controller.select(item.id);
    const outcome = runPaletteOp(item.execute, opHost);
    if (outcome.type === "fill") {
      applyDraft(outcome.nextInput, outcome.caret ?? outcome.nextInput.length);
    } else if (outcome.close) {
      open = false;
    }
  }

  function applyDraft(nextValue: string, nextCaret: number): void {
    draft.applyDraft(nextValue, nextCaret);
    focusInputAt(nextCaret);
  }

  function triggerDiagPulse(): void {
    controller.triggerDiagPulse();
  }

  function jumpToPrimaryError(): void {
    const err = model.analysis.primaryError;
    if (!err) return;
    triggerDiagPulse();
    const alreadyInside = draft.caretIndex >= err.start && draft.caretIndex <= err.end;
    if (!alreadyInside) {
      focusInputAt(err.start);
    } else {
      inputEl?.focus();
    }
  }

  function handleTextInput(nextValue: string): void {
    syncCaretState();
    draft.pushUndo(nextValue, draft.caretIndex);
    resizeInput();
  }

  function handleCompletion(reverse: boolean): boolean {
    const result = resolvePaletteCompletion({
      showVariantRing,
      activeVariants,
      model,
      selectedItem,
      searchValue: draft.searchValue,
      reverse,
    });
    if (result.draft) {
      applyDraft(result.draft.nextInput, result.draft.caret);
    }
    return result.handled;
  }

  function handleUndo(): boolean {
    if (!draft.undo()) return false;
    focusInputAt(draft.caretIndex);
    return true;
  }

  function handleRedo(): boolean {
    if (!draft.redo()) return false;
    focusInputAt(draft.caretIndex);
    return true;
  }

  function handleEnter(): void {
    const action = resolvePaletteEnter(model, selectedItem);
    if (!action) return;
    if (action.type === "jump-error") {
      jumpToPrimaryError();
      return;
    }
    if (action.type === "zero-match") {
      if (isPaletteQueryApplyBlocked(model, action.query)) {
        jumpToPrimaryError();
        return;
      }
      store.applyQuery(action.query);
      open = false;
      return;
    }
    executeItem(action.item);
  }

  function handleInputKeydown(event: KeyboardEvent): void {
    const decision = resolvePaletteKeydown(event, {
      isMac,
      searchValue: draft.searchValue,
      analysis: model.analysis,
      caretIndex: draft.caretIndex,
      selectionEnd: draft.selectionEnd,
      input: inputEl
        ? { selectionStart: inputEl.selectionStart, selectionEnd: inputEl.selectionEnd }
        : null,
      caretLineInfo: () => getPaletteCaretLineInfo(inputEl, mirrorEl),
    });

    switch (decision.type) {
      case "none":
        return;
      case "undo":
        event.preventDefault();
        handleUndo();
        return;
      case "redo":
        event.preventDefault();
        handleRedo();
        return;
      case "apply-draft":
        event.preventDefault();
        applyDraft(decision.nextInput, decision.caret);
        return;
      case "overtype-quote":
        event.preventDefault();
        draft.markProgrammatic();
        focusInputAt(decision.caret);
        return;
      case "move-selection":
        event.preventDefault();
        moveSelection(decision.delta);
        return;
      case "sync-caret":
        requestAnimationFrame(() => syncCaretState());
        return;
      case "completion":
        if (handleCompletion(decision.reverse)) {
          event.preventDefault();
        }
        return;
      case "enter":
        event.preventDefault();
        handleEnter();
        return;
    }
  }
</script>

{#snippet inputBar(minecraft: boolean)}
  <PaletteInputBar
    locale={store.locale}
    {model}
    {minecraft}
    bind:searchValue={draft.searchValue}
    caretIndex={draft.caretIndex}
    {selectedDomId}
    bind:inputEl={inputEl}
    bind:mirrorEl={mirrorEl}
    onKeydown={handleInputKeydown}
    onInput={handleTextInput}
    onCaretSync={syncCaretState}
    onMirrorScroll={syncMirrorScroll}
  />
{/snippet}

{#snippet diagnosticsStrip()}
  {#if model.analysis.primaryError}
    <PaletteDiagnostics
      diagnostic={model.analysis.primaryError}
      extraErrorCount={model.analysis.extraErrorCount}
      locale={store.locale}
      pulse={controller.diagPulse}
      onJump={jumpToPrimaryError}
    />
  {/if}
{/snippet}

{#snippet resultsList()}
  <PaletteResults
    {model}
    locale={store.locale}
    theme={store.theme}
    {activeVariants}
    {showVariantRing}
    {variantItems}
    enabledItemCount={enabledItems.length}
    selectedItemId={selectedItem?.id}
    compactMeanings={controller.compactMeanings}
    bind:listEl={listEl}
    bind:variantGridEl={variantGridEl}
    onPointerMove={controller.handleRowPointerMove}
    onExecute={executeItem}
  />
{/snippet}

<Dialog.Root bind:open>
  <Dialog.Content
    showCloseButton={false}
    overlayClass={isMinecraft ? "dialogOverlay bg-black/75 backdrop-blur-[2px]" : "dialogOverlay"}
    class={isMinecraft
    ? "dialogContent mcPaletteContent fixed left-5 right-auto bottom-4 top-auto z-50 flex max-h-[calc(100dvh-2rem)] w-[min(680px,calc(100vw-2.5rem))] translate-x-0 translate-y-0 flex-col overflow-visible overscroll-contain rounded-none border-0 bg-transparent text-white shadow-none focus:outline-none"
    : "dialogContent commandPaletteDialog fixed inset-x-0 mx-auto top-[12dvh] bottom-auto z-50 flex max-h-[calc(88dvh-1rem)] w-[min(680px,92vw)] translate-x-0 translate-y-0 flex-col overflow-hidden overscroll-contain rounded-xl border bg-popover text-popover-foreground shadow-lg focus:outline-none"}
  >
    <Dialog.Title class="sr-only">{t(store.locale, "palette.title")}</Dialog.Title>
    <Dialog.Description class="sr-only">
      {t(store.locale, "palette.description")}
    </Dialog.Description>

    {#if isMinecraft}
      <div class="mcChatStack">
        <div class="mcChatPanel">
          {@render resultsList()}
          {@render diagnosticsStrip()}
        </div>
        <div class="mcChatInputBar">
          {@render inputBar(true)}
        </div>
        <PaletteKeyHints locale={store.locale} hints={controller.stableHints} />
      </div>
    {:else}
      <div class="flex min-h-0 flex-col">
        {@render inputBar(false)}
        {@render diagnosticsStrip()}
        {@render resultsList()}
        <PaletteKeyHints locale={store.locale} hints={controller.stableHints} />
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>
