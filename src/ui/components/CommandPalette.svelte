<script lang="ts">
  import {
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
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import {
    applyTabCompletion,
    buildPaletteModel,
    getPaletteKeyHints,
    type PaletteItem,
    type PaletteKeyHint,
    type PaletteOpHost,
    runPaletteOp,
    serializeKeyHints,
  } from "../shared/commandPalette.js";
  import { t } from "../../i18n/index.js";
  import { queryActiveSegmentIndexes, tokenizeQueryHighlight } from "../shared/queryHighlight.js";

  let {
    open = $bindable(false),
    store,
    onOpenSettings,
  }: {
    open: boolean;
    store: CatalogStore;
    onOpenSettings: () => void;
  } = $props();

  let searchValue = $state("");
  let selectedId = $state("");
  let caretIndex = $state(0);
  let caretAtEnd = $state(true);
  let inputEl = $state<HTMLTextAreaElement | null>(null);
  let mirrorEl = $state<HTMLDivElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);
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

  const highlightSegments = $derived(tokenizeQueryHighlight(searchValue));
  const activeHighlightIndexes = $derived(queryActiveSegmentIndexes(highlightSegments, caretIndex));
  const enabledItems = $derived(model.items.filter((item) => !item.disabled));
  const selectedItem = $derived(
    enabledItems.find((item) => item.id === selectedId) ?? enabledItems[0] ?? null,
  );
  const selectedDomId = $derived(selectedItem ? `cmd-opt-${selectedItem.id}` : undefined);

  $effect(() => {
    if (open) {
      searchValue = untrack(() => store.paletteQuery);
      caretIndex = 0;
      selectedId = "";
      lastPointerPos = { x: -1, y: -1 };
      void tick().then(() => {
        if (!inputEl) return;
        resizeInput();
        inputEl.focus();
        inputEl.setSelectionRange(0, searchValue.length);
        caretAtEnd = searchValue.length === 0;
      });
    } else {
      selectedId = "";
      lastHintsSig = "";
      stableHints = [];
    }
  });

  // Preserve current selection as long as it remains valid; fall back to first enabled item.
  $effect(() => {
    if (!open) return;
    const valid = enabledItems;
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
      caretAtEnd,
      canGoBack: searchValue.length > 0 && caretAtEnd,
    });
    const nextSig = serializeKeyHints(nextHints);
    if (nextSig !== lastHintsSig) {
      lastHintsSig = nextSig;
      stableHints = nextHints;
    }
  });

  function syncCaretState(): void {
    if (!inputEl) return;
    const start = inputEl.selectionStart;
    const end = inputEl.selectionEnd;
    if (start !== null) caretIndex = start;
    caretAtEnd = start !== null && end !== null && start === end && end === searchValue.length;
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

  // Re-apply after DOM updates: a paste can replace the mirror text without a matching scroll
  // event, leaving the decoration layer offset from the input text.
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
      if (!inputEl) return;
      resizeInput();
      inputEl.focus();
      const caret = Math.min(Math.max(position, 0), searchValue.length);
      inputEl.setSelectionRange(caret, caret);
      caretIndex = caret;
      caretAtEnd = caret === searchValue.length;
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

  function executeItem(item: PaletteItem): void {
    if (item.disabled) return;
    selectedId = item.id;

    const outcome = runPaletteOp(item.execute, opHost);
    if (outcome.type === "fill") {
      searchValue = outcome.nextInput;
      focusInputAt(outcome.caret);
    } else if (outcome.close) {
      open = false;
    }
  }

  function handleCompletion(): boolean {
    const item = selectedItem;
    if (!item || item.disabled) return false;
    const next = applyTabCompletion(searchValue, item);
    if (next === null) return false;
    searchValue = next;
    focusInputAt(item.fillCaret);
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

  function handleInputKeydown(event: KeyboardEvent): void {
    if (event.isComposing || event.keyCode === 229) return;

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

    if (event.key === "Tab") {
      if (handleCompletion()) {
        event.preventDefault();
      }
      return;
    }

    if (event.key === "ArrowRight") {
      syncCaretState();
      if (caretAtEnd && handleCompletion()) {
        event.preventDefault();
      }
      return;
    }

    if (event.key === "Enter") {
      if (selectedItem && !selectedItem.disabled) {
        event.preventDefault();
        executeItem(selectedItem);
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
</script>

<Dialog.Root bind:open>
  <Dialog.Portal>
    <Dialog.Overlay
      class="commandPaletteOverlay fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]"
    />
    <Dialog.Content
      class="commandPaletteContent fixed left-1/2 top-[12vh] z-50 w-[min(660px,92vw)] -translate-x-1/2 overflow-hidden overscroll-contain rounded-xl border bg-popover text-popover-foreground shadow-lg focus:outline-none"
    >
      <Dialog.Title class="sr-only">{t(store.locale, "palette.title")}</Dialog.Title>
      <Dialog.Description class="sr-only">
        {t(store.locale, "palette.description")}
      </Dialog.Description>

      <div class="flex flex-col">
        <!-- Input Bar (no Esc pill inside input bar) -->
        <div class="group flex items-center gap-2.5 border-b px-3.5 py-2.5">
          <Search
            aria-hidden="true"
            class="commandPaletteSearchIcon size-4 shrink-0 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground"
          />
          <div class="relative min-w-0 flex-1">
            {#if searchValue.length > 0}
              <div
                bind:this={mirrorEl}
                aria-hidden="true"
                class="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden whitespace-pre-wrap text-sm leading-5 text-transparent [overflow-wrap:anywhere]"
              >
                {#each highlightSegments as segment, index (index)}<span
                    class={segment.kind === "plain"
                    ? undefined
                    : `queryToken queryToken${segment.colorIndex ?? 0}${activeHighlightIndexes.includes(index) ? " queryTokenActive" : ""}`}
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
              autocomplete="off"
              autocorrect="off"
              spellcheck={false}
              placeholder={t(store.locale, "palette.inputPlaceholder")}
              onkeydown={handleInputKeydown}
              oninput={() => {
                syncCaretState();
                resizeInput();
              }}
              onclick={syncCaretState}
              onkeyup={syncCaretState}
              onselect={syncCaretState}
              onscroll={syncMirrorScroll}
              class="relative z-10 block w-full resize-none overflow-hidden bg-transparent p-0 text-sm leading-5 text-foreground placeholder:text-muted-foreground focus:outline-none [overflow-wrap:anywhere]"
            ></textarea>
          </div>
          {#if model.mode === "query" || model.matchedModsCount > 0}
            <span
              class="shrink-0 rounded border bg-muted/60 px-1.5 py-0.5 font-mono text-[0.65625rem] text-muted-foreground"
            >
              {model.matchedModsCount}
            </span>
          {/if}
        </div>

        <!-- Results Listbox -->
        <div
          bind:this={listEl}
          id="command-palette-listbox"
          role="listbox"
          aria-label={t(store.locale, "palette.title")}
          class="max-h-[400px] overflow-y-auto overscroll-contain p-1.5"
        >
          {#if model.items.length === 0}
            <div class="commandPaletteEmpty py-10 text-center text-xs text-muted-foreground">
              {t(store.locale, "palette.empty")}
            </div>
          {:else}
            {#each model.groups as group, groupIdx (group.id)}
              {#if groupIdx > 0}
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
                      class="commandPaletteRow group flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:opacity-40 cursor-pointer"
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
