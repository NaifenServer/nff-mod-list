<script lang="ts">
  import {
    AlertCircle,
    Boxes,
    Check,
    Plug,
    RotateCcw,
    Search,
    X,
  } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { getServerLoaders } from "./domain/catalog.js";
  import { t } from "./i18n/index.js";
  import { createCatalogStore } from "./state/catalog.svelte.js";
  import CommandPalette from "./ui/components/CommandPalette.svelte";
  import CompanionOverlay from "./ui/companion/CompanionOverlay.svelte";
  import { companionState } from "./ui/companion/state.svelte.js";
  import FilterView from "./ui/components/FilterView.svelte";
  import HybridModList from "./ui/components/HybridModList.svelte";
  import ModVirtualList from "./ui/components/ModVirtualList.svelte";
  import ServerHeader from "./ui/components/ServerHeader.svelte";
  import SettingsModal, { type SettingsSectionId } from "./ui/components/SettingsModal.svelte";
  import Sidebar from "./ui/components/Sidebar.svelte";
  import SortControls from "./ui/components/SortControls.svelte";
  import DataTableView from "./ui/views/table/DataTableView.svelte";
  import { Button } from "./ui/shadcn/button/index.js";
  import { Input } from "./ui/shadcn/input/index.js";
  import { preloadRemoteFonts } from "./ui/shared/fonts.js";
  import { setModDisplaySettings } from "./ui/shared/modDisplaySettings.js";
  import { installDelegatedTooltips } from "./ui/shared/tooltip.js";

  const store = createCatalogStore();
  setModDisplaySettings(() => store.settings);
  let hybridListRef = $state<{ jumpToSection: (target: "mod" | "plugin") => void } | null>(null);
  let filterViewRef = $state<{ focusSearch: () => void } | null>(null);
  let dataTableRef = $state<{ focusSearch: () => void } | null>(null);
  let settingsOpen = $state(false);
  let settingsModalRef = $state<{ openSection: (section: SettingsSectionId) => void } | null>(null);
  let previewDockOpen = $state(false);
  let commandPaletteOpen = $state(false);
  let searchInputRef = $state<HTMLInputElement | null>(null);
  let headerCondensed = $state(false);
  let lastActiveServerId = "";
  let toastEl = $state<HTMLDivElement | null>(null);
  let stageEl = $state<HTMLDivElement | null>(null);
  let previousLocale = "";
  let localeFadeReady = false;

  function handleWindowKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const isTypingTarget =
      target !== null &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);

    if (!store.settings.keyboardShortcuts) return;

    if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k" && !settingsOpen) {
      event.preventDefault();
      commandPaletteOpen = !commandPaletteOpen;
      return;
    }

    if (
      event.key === "/" &&
      !event.ctrlKey &&
      !event.metaKey &&
      !event.altKey &&
      !isTypingTarget &&
      !settingsOpen &&
      !commandPaletteOpen
    ) {
      event.preventDefault();
      if (store.activeMode === "filter") {
        filterViewRef?.focusSearch();
        return;
      }
      if (store.view === "table") {
        dataTableRef?.focusSearch();
        return;
      }
      if (store.activeServer) {
        searchInputRef?.focus();
        searchInputRef?.select();
        return;
      }
      commandPaletteOpen = true;
    }
  }

  function handleListScroll(scrollTop: number, maxScroll: number): void {
    if (!headerCondensed && scrollTop > 36 && maxScroll >= 96) {
      headerCondensed = true;
    } else if (headerCondensed && (scrollTop < 12 || maxScroll < 64)) {
      headerCondensed = false;
    }
  }

  $effect(() => {
    const id = store.activeServer?.id ?? "";
    if (id !== lastActiveServerId) {
      lastActiveServerId = id;
      headerCondensed = false;
    }
  });

  $effect(() => {
    store.syncDocumentTitle(store.locale, store.activeServer);
  });

  $effect(() => {
    const locale = store.locale;
    if (!localeFadeReady) {
      if (!store.loading) {
        localeFadeReady = true;
        previousLocale = locale;
      }
      return;
    }
    if (locale === previousLocale) return;
    previousLocale = locale;
    if (typeof document === "undefined") return;
    const motion = document.documentElement.dataset.motion;
    const reduce =
      motion === "reduce" ||
      (motion !== "standard" &&
        window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    if (!reduce) {
      document.body.animate([{ opacity: 0.78 }, { opacity: 1 }], {
        duration: 150,
        easing: "ease-out",
      });
    }
  });

  $effect(() => {
    const message = store.toastMessage;
    const el = toastEl as
      | (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void })
      | null;
    if (!el) return;
    try {
      if (message) {
        el.showPopover?.();
      } else {
        el.hidePopover?.();
      }
    } catch {
      // Ignore when popover is already in target state or pre-polyfill.
    }
  });

  onMount(() => {
    const cleanupTooltips = installDelegatedTooltips(document.body);
    store.initLocale();
    const cleanupTheme = store.initTheme();
    store.initView();
    store.initSettings();
    companionState.init();
    void store.load().then(() => {
      if (store.catalog) {
        void preloadRemoteFonts(store.catalog);
      }
    });
    return () => {
      cleanupTooltips();
      cleanupTheme();
    };
  });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if store.loading}
  <div class="flex h-dvh items-center justify-center text-xs text-muted-foreground">
    {t(store.locale, "app.loading")}
  </div>
{:else if store.loadError}
  <div class="flex h-dvh items-center justify-center p-6 text-xs text-destructive">
    {t(store.locale, "app.loadFailed", { error: store.loadError })}
  </div>
{:else}
  <div
    class={[
      "h-dvh w-screen overflow-hidden transition-colors duration-300",
      previewDockOpen ? "bg-muted/45" : "bg-background",
    ].join(" ")}
  >
    <div
      bind:this={stageEl}
      class={[
        "relative overflow-hidden flex flex-col lg:flex-row motion-reduce:transition-none",
        previewDockOpen
          ? "h-[calc(66dvh-12px)] mx-2.5 mt-2.5 rounded-xl border bg-background shadow-sm transition-[height,margin,border-radius,box-shadow] duration-350 ease-[cubic-bezier(0.16,1,0.3,1)]"
          : "h-dvh transition-[height,margin,border-radius,box-shadow] duration-260 ease-out",
      ].join(" ")}
    >
      {#if store.view === "table" && store.activeMode !== "filter"}
        <DataTableView
          bind:this={dataTableRef}
          {store}
          onOpenSettings={() => (settingsOpen = true)}
          onOpenCommandPalette={() => (commandPaletteOpen = true)}
        />
      {:else}
        <Sidebar
          {store}
          onOpenSettings={() => (settingsOpen = true)}
          onOpenCommandPalette={() => (commandPaletteOpen = true)}
        />

        <main class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">
          {#if store.activeMode === "filter"}
            <FilterView
              bind:this={filterViewRef}
              {store}
              onEditQuery={() => (commandPaletteOpen = true)}
              onSelectServer={(serverId) => store.selectServer(serverId)}
              onClearFilterView={() => store.exitFilterView(true)}
            />
          {:else if store.activeServer}
            {@const srv = store.activeServer}
            {@const loaders = getServerLoaders(srv)}
            {@const modLoader = loaders.find((l) => l.kind === "mod")?.name ?? "Mod"}
            {@const pluginLoader = loaders.find((l) => l.kind === "plugin")?.name ?? "Plugin"}

            <ServerHeader
              server={srv}
              filteredCount={store.filteredMods.length}
              condensed={headerCondensed}
              locale={store.locale}
              onCopyPort={() => store.copyServerPort()}
              onExport={(fmt) => store.exportFiltered(fmt)}
            />

            <!-- Search + Quick-Jump + Sort Toolbar -->
            <div
              data-companion-surface="ledge"
              class="shrink-0 flex flex-wrap items-center justify-between gap-2.5"
            >
              <search class="relative flex-1 min-w-[220px]">
                <Search
                  class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                  aria-hidden="true"
                />
                <Input
                  bind:ref={searchInputRef}
                  type="search"
                  bind:value={store.searchQuery}
                  aria-label={store.isActiveHybrid
                  ? t(store.locale, "toolbar.searchLabelHybrid")
                  : t(store.locale, "toolbar.searchLabel")}
                  placeholder={store.isActiveHybrid
                  ? t(store.locale, "toolbar.searchPlaceholderHybrid")
                  : t(store.locale, "toolbar.searchPlaceholder")}
                  class="pl-8 pr-8"
                />
                {#if store.searchQuery}
                  <button
                    type="button"
                    onclick={() => (store.searchQuery = "")}
                    aria-label={t(store.locale, "toolbar.clearSearch")}
                    class="touch-target-compact absolute right-1 top-1/2 -translate-y-1/2 inline-flex min-h-6 min-w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
                  >
                    <X class="size-3.5" aria-hidden="true" />
                  </button>
                {:else}
                  <kbd
                    aria-hidden="true"
                    class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground [@media(pointer:coarse)]:hidden"
                  >
                    /
                  </kbd>
                {/if}
              </search>

              <div class="flex flex-wrap items-center gap-1.5">
                {#if store.isActiveHybrid}
                  <Button
                    variant="outline"
                    size="sm"
                    onclick={() => hybridListRef?.jumpToSection("mod")}
                    class="border-sky-500/35 text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
                  >
                    <Boxes aria-hidden="true" />
                    <span>{
                      t(store.locale, "toolbar.modsJump", { count: store.filteredModItems.length })
                    }</span>
                  </Button>
                  <Button
                    variant="outline"
                    size="sm"
                    onclick={() => hybridListRef?.jumpToSection("plugin")}
                    class="border-violet-500/35 text-violet-700 hover:bg-violet-500/10 dark:text-violet-300"
                  >
                    <Plug aria-hidden="true" />
                    <span>{
                      t(store.locale, "toolbar.pluginsJump", { count: store.filteredPluginItems.length })
                    }</span>
                  </Button>
                {:else if store.hasActiveFilters}
                  <span class="text-xs text-muted-foreground">
                    {
                      t(store.locale, "toolbar.showingCount", {
                        shown: store.filteredMods.length,
                        total: srv.mods.length,
                      })
                    }
                  </span>
                {/if}

                {#if store.hasActiveFilters}
                  <Button variant="ghost" size="sm" onclick={() => store.resetFilters()}>
                    <RotateCcw aria-hidden="true" />
                    <span>{t(store.locale, "toolbar.reset")}</span>
                  </Button>
                {/if}

                <SortControls
                  sortBy={store.sortBy}
                  sortDir={store.sortDir}
                  locale={store.locale}
                  onToggleSort={(field) => store.toggleSort(field)}
                />
              </div>
            </div>

            {#if store.isActiveHybrid}
              <HybridModList
                bind:this={hybridListRef}
                mods={store.filteredModItems}
                plugins={store.filteredPluginItems}
                {modLoader}
                {pluginLoader}
                serverId={srv.id}
                locale={store.locale}
                selectedSides={store.sideFilters}
                selectedCategories={store.categoryFilters}
                onToggleSide={(side) => store.toggleSideFilter(side)}
                onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
                onResetFilters={() => store.resetFilters()}
                onScrollChange={handleListScroll}
              />
            {:else}
              <ModVirtualList
                mods={store.filteredMods}
                serverId={srv.id}
                locale={store.locale}
                selectedSides={store.sideFilters}
                selectedCategories={store.categoryFilters}
                onToggleSide={(side) => store.toggleSideFilter(side)}
                onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
                onResetFilters={() => store.resetFilters()}
                onScrollChange={handleListScroll}
              />
            {/if}
          {/if}
        </main>
      {/if}

      {#if store.settings.companionEnabled}
        <CompanionOverlay
          {stageEl}
          {store}
          {previewDockOpen}
          onOpenSettings={() => settingsModalRef?.openSection("companion")}
        />
      {/if}
    </div>
  </div>
{/if}

<SettingsModal bind:this={settingsModalRef} bind:open={settingsOpen} bind:previewDockOpen {store} />
<CommandPalette
  bind:open={commandPaletteOpen}
  {store}
  onOpenSettings={() => (settingsOpen = true)}
/>

<div
  bind:this={toastEl}
  popover="manual"
  role="status"
  aria-live="polite"
  aria-atomic="true"
  onpointerenter={() => store.pauseToast()}
  onpointerleave={() => store.resumeToast()}
  onfocusin={() => store.pauseToast()}
  onfocusout={() => store.resumeToast()}
  class={[
    "app-toast items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-md",
    store.toastMessage ? "" : "pointer-events-none",
  ].join(" ")}
>
  {#if store.toastMessage}
    {#if store.toastTone === "error"}
      <AlertCircle class="size-3.5 shrink-0 text-destructive" aria-hidden="true" />
    {:else}
      <Check class="size-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
    {/if}
    <span>{store.toastMessage}</span>
    <button
      type="button"
      onclick={() => store.dismissToast()}
      aria-label={t(store.locale, "toast.dismiss")}
      class="touch-target-compact -mr-1 inline-flex min-h-6 min-w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
    >
      <X class="size-3.5" aria-hidden="true" />
    </button>
  {/if}
</div>
