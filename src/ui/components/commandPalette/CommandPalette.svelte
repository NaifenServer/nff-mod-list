<script lang="ts">
  import { tick, untrack } from "svelte";
  import { isDarkOnlyView } from "../../../domain/appearance.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { createDomPaletteHost } from "../../commandPalette/dom.js";
  import { createPaletteSession } from "../../commandPalette/session.svelte.js";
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

  const isMinecraft = $derived(store.view === "minecraft");

  let inputEl = $state<HTMLTextAreaElement | null>(null);
  let mirrorEl = $state<HTMLDivElement | null>(null);
  let listEl = $state<HTMLDivElement | null>(null);
  let variantGridEl = $state<HTMLDivElement | null>(null);

  const session = createPaletteSession(
    createDomPaletteHost({
      isMac: isMacPlatform(),
      getState: () => ({
        paletteQuery: store.paletteQuery,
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
      onClose: () => {
        open = false;
      },
      resetFilters: () => store.resetFilters(),
      copyServerPort: () => void store.copyServerPort(),
      exportFiltered: (format) => store.exportFiltered(format),
      cycleTheme: () => store.cycleTheme(),
      applyQuery: (query) => store.applyQuery(query),
      openSettings: () => onOpenSettings(),
      getInputEl: () => inputEl,
      getMirrorEl: () => mirrorEl,
      getListEl: () => listEl,
      getVariantGridEl: () => variantGridEl,
    }),
  );

  $effect(() => {
    if (open) {
      untrack(() => session.open());
    } else {
      session.close();
    }
  });

  $effect(() => {
    if (!open || !session.showVariantRing || !variantGridEl || !listEl) {
      session.setCompactMeanings(false);
      return;
    }
    void session.activeVariantKey;
    void session.activeVariants?.variants.length;
    void store.locale;
    void tick().then(() => session.measureVariantOverflow());
    const observer = new ResizeObserver(() => session.measureVariantOverflow());
    observer.observe(listEl);
    return () => observer.disconnect();
  });

  $effect(() => {
    if (session.searchValue.length > 0) session.syncMirrorScroll();
  });

  $effect(() => {
    const onResize = () => session.resizeInput();
    window.addEventListener("resize", onResize);
    void document.fonts.ready.then(() => session.resizeInput());
    return () => window.removeEventListener("resize", onResize);
  });
</script>

{#snippet inputBar(minecraft: boolean)}
  <PaletteInputBar
    locale={store.locale}
    model={session.model}
    {minecraft}
    bind:searchValue={session.searchValue}
    caretIndex={session.caretIndex}
    selectedDomId={session.selectedDomId}
    bind:inputEl={inputEl}
    bind:mirrorEl={mirrorEl}
    onKeydown={session.handleKeydown}
    onInput={session.handleTextInput}
    onCaretSync={session.syncCaretState}
    onMirrorScroll={session.syncMirrorScroll}
  />
{/snippet}

{#snippet diagnosticsStrip()}
  {#if session.model.analysis.primaryError}
    <PaletteDiagnostics
      diagnostic={session.model.analysis.primaryError}
      extraErrorCount={session.model.analysis.extraErrorCount}
      locale={store.locale}
      pulse={session.diagPulse}
      onJump={session.jumpToPrimaryError}
    />
  {/if}
{/snippet}

{#snippet resultsList()}
  <PaletteResults
    model={session.model}
    locale={store.locale}
    theme={store.theme}
    activeVariants={session.activeVariants}
    showVariantRing={session.showVariantRing}
    variantItems={session.variantItems}
    enabledItemCount={session.enabledItems.length}
    selectedItemId={session.selectedItem?.id}
    compactMeanings={session.compactMeanings}
    bind:listEl={listEl}
    bind:variantGridEl={variantGridEl}
    onPointerMove={session.handleRowPointerMove}
    onExecute={session.executeItem}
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
        <PaletteKeyHints locale={store.locale} hints={session.stableHints} />
      </div>
    {:else}
      <div class="flex min-h-0 flex-col">
        {@render inputBar(false)}
        {@render diagnosticsStrip()}
        {@render resultsList()}
        <PaletteKeyHints locale={store.locale} hints={session.stableHints} />
      </div>
    {/if}
  </Dialog.Content>
</Dialog.Root>
