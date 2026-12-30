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
  import { onMount, tick } from "svelte";
  import { getServerLoaders } from "../../domain/serverConfig.js";
  import { t } from "../../i18n/messages.js";
  import { createCatalogStore } from "../../state/catalog.svelte.js";
  import HybridModList from "./HybridModList.svelte";
  import ModVirtualList from "./ModVirtualList.svelte";
  import ServerHeader from "./ServerHeader.svelte";
  import Sidebar from "./Sidebar.svelte";
  import SortControls from "./SortControls.svelte";
  import { Button } from "../shadcn/lib/button.js";
  import { Input } from "../shadcn/lib/input.js";
  import { preloadCjkFonts, preloadLatinFonts } from "../shared/fontsPreload.js";
  import { catalogNeedsCjkFont } from "../shared/fontsSample.js";
  import { memoizeAsync, prefetchQuietly, scheduleIdlePrefetch } from "../shared/lazyPrefetch.js";
  import { setModDisplaySettings } from "../shared/modDisplaySettings.js";
  import { hidePopoverSafe, showPopoverSafe } from "../shared/popover.js";
  import { installDelegatedTooltips } from "../shared/tooltip.js";
  import type { SettingsSectionId } from "./settings/SettingsModal.svelte";
  import type { McOptionsSectionId } from "../views/minecraft/types.js";

  type SettingsModalComponent = typeof import("./settings/SettingsModal.svelte").default;
  type CommandPaletteComponent = typeof import("./commandPalette/CommandPalette.svelte").default;
  type CompanionOverlayComponent = typeof import("./companion/CompanionOverlay.svelte").default;
  type DataTableViewComponent = typeof import("./table/DataTableView.svelte").default;
  type MinecraftViewComponent = typeof import("./minecraft/MinecraftView.svelte").default;
  type FilterViewComponent = typeof import("./filterView/FilterView.svelte").default;

  const store = createCatalogStore();
  setModDisplaySettings(() => store.settings);
  let hybridListRef = $state<{ jumpToSection: (target: "mod" | "plugin") => void } | null>(null);
  let filterViewRef = $state<{ focusSearch: () => void } | null>(null);
  let dataTableRef = $state<{ focusSearch: () => void } | null>(null);
  let minecraftViewRef = $state<{
    focusSearch: () => void;
    openOptions: (section?: McOptionsSectionId) => void;
    hasOpenOverlay: () => boolean;
  } | null>(null);
  let settingsOpen = $state(false);
  let settingsModalRef = $state<{ openSection: (section: SettingsSectionId) => void } | null>(null);
  let previewDockOpen = $state(false);
  let commandPaletteOpen = $state(false);
  let shellReady = $state(false);
  let searchInputRef = $state<HTMLInputElement | null>(null);
  let headerCondensed = $state(false);
  let lastActiveServerId = "";
  let toastEl = $state<HTMLDivElement | null>(null);
  let stageEl = $state<HTMLDivElement | null>(null);
  let previousLocale = "";
  let localeFadeReady = false;
  let pendingSettingsRequest = 0;
  let pendingPaletteRequest = 0;

  let SettingsModalComponent = $state<SettingsModalComponent | null>(null);
  let CommandPaletteComponent = $state<CommandPaletteComponent | null>(null);
  let CompanionOverlayComponent = $state<CompanionOverlayComponent | null>(null);
  let DataTableViewComponent = $state<DataTableViewComponent | null>(null);
  let MinecraftViewComponent = $state<MinecraftViewComponent | null>(null);
  let FilterViewComponent = $state<FilterViewComponent | null>(null);

  function reportSurfaceLoadError(err: unknown): void {
    const error = err instanceof Error ? err.message : t(store.locale, "app.loadErrorFallback");
    store.showToast(t(store.locale, "app.loadFailed", { error }), "error");
  }

  const ensureCompanionState = memoizeAsync(async () => {
    const { companionState } = await import("../companion/state.svelte.js");
    companionState.init();
  });

  const ensureSettingsModal = memoizeAsync(async () => {
    const module = await import("./settings/SettingsModal.svelte");
    SettingsModalComponent = module.default;
    await tick();
  });

  const preloadCompanionSettings = memoizeAsync(async () => {
    await import("./companion/CompanionSettingsSection.svelte");
  });

  const ensureCommandPalette = memoizeAsync(async () => {
    const module = await import("./commandPalette/CommandPalette.svelte");
    CommandPaletteComponent = module.default;
    await tick();
  });

  const preloadCompanionOverlay = memoizeAsync(async () => {
    const [module] = await Promise.all([
      import("./companion/CompanionOverlay.svelte"),
      import("../companion/state.svelte.js"),
    ]);
    return module.default;
  });

  const ensureCompanionOverlay = memoizeAsync(async () => {
    const [component] = await Promise.all([preloadCompanionOverlay(), ensureCompanionState()]);
    CompanionOverlayComponent = component;
    await tick();
  });

  const ensureDataTableView = memoizeAsync(async () => {
    const module = await import("./table/DataTableView.svelte");
    DataTableViewComponent = module.default;
    await tick();
  });

  const ensureMinecraftView = memoizeAsync(async () => {
    const module = await import("./minecraft/MinecraftView.svelte");
    MinecraftViewComponent = module.default;
    await tick();
  });

  const ensureFilterView = memoizeAsync(async () => {
    const module = await import("./filterView/FilterView.svelte");
    FilterViewComponent = module.default;
    await tick();
  });

  const warmCommandPalette = () => prefetchQuietly(ensureCommandPalette);
  const warmSettingsModal = () => prefetchQuietly(ensureSettingsModal);
  const warmCompanionSettings = () => {
    prefetchQuietly(ensureSettingsModal);
    prefetchQuietly(preloadCompanionSettings);
  };
  const warmFilterView = () => prefetchQuietly(ensureFilterView);
  const warmDataTableView = () => prefetchQuietly(ensureDataTableView);
  const warmMinecraftView = () => prefetchQuietly(ensureMinecraftView);
  const warmCompanionOverlay = () => prefetchQuietly(preloadCompanionOverlay);

  function openSettings(): void {
    if (store.view === "minecraft" && store.activeMode !== "filter" && minecraftViewRef) {
      minecraftViewRef.openOptions();
      return;
    }
    const req = ++pendingSettingsRequest;
    settingsOpen = true;
    if (SettingsModalComponent) return;
    void ensureSettingsModal().then(
      () => {
        if (req !== pendingSettingsRequest) {
          settingsOpen = false;
        }
      },
      (err) => {
        if (req === pendingSettingsRequest) {
          settingsOpen = false;
        }
        reportSurfaceLoadError(err);
      },
    );
  }

  function openCompanionSettings(): void {
    if (store.view === "minecraft" && store.activeMode !== "filter" && minecraftViewRef) {
      minecraftViewRef.openOptions("companion");
      return;
    }
    if (settingsModalRef) {
      settingsModalRef.openSection("companion");
      return;
    }
    const req = ++pendingSettingsRequest;
    settingsOpen = true;
    prefetchQuietly(preloadCompanionSettings);
    prefetchQuietly(ensureCompanionState);
    void ensureSettingsModal().then(
      () => {
        if (req !== pendingSettingsRequest) {
          settingsOpen = false;
          return;
        }
        settingsModalRef?.openSection("companion");
      },
      (err) => {
        if (req === pendingSettingsRequest) {
          settingsOpen = false;
        }
        reportSurfaceLoadError(err);
      },
    );
  }

  function openCommandPalette(): void {
    const req = ++pendingPaletteRequest;
    commandPaletteOpen = true;
    warmFilterView();
    warmSettingsModal();
    if (CommandPaletteComponent) return;
    void ensureCommandPalette().then(
      () => {
        if (req !== pendingPaletteRequest) {
          commandPaletteOpen = false;
        }
      },
      (err) => {
        if (req === pendingPaletteRequest) {
          commandPaletteOpen = false;
        }
        reportSurfaceLoadError(err);
      },
    );
  }

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (event.key === "Escape") {
      if (settingsOpen && !SettingsModalComponent) {
        event.preventDefault();
        pendingSettingsRequest++;
        settingsOpen = false;
        return;
      }
      if (commandPaletteOpen && !CommandPaletteComponent) {
        event.preventDefault();
        pendingPaletteRequest++;
        commandPaletteOpen = false;
        return;
      }
    }

    const target = event.target as HTMLElement | null;
    const isTypingTarget =
      target !== null &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);

    if (!store.settings.keyboardShortcuts) return;

    if ((event.metaKey || event.ctrlKey) && eKeyLower(event) === "k" && !settingsOpen) {
      if (store.view === "minecraft" && store.activeMode !== "filter" && minecraftViewRef?.hasOpenOverlay()) {
        return;
      }
      event.preventDefault();
      if (commandPaletteOpen) {
        pendingPaletteRequest++;
        commandPaletteOpen = false;
      } else {
        openCommandPalette();
      }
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
      if (store.view === "minecraft" && store.activeMode !== "filter") {
        if (minecraftViewRef?.hasOpenOverlay()) return;
        event.preventDefault();
        if (minecraftViewRef) {
          minecraftViewRef.focusSearch();
        } else {
          void ensureMinecraftView()
            .then(() => minecraftViewRef?.focusSearch())
            .catch(reportSurfaceLoadError);
        }
        return;
      }
      event.preventDefault();
      if (store.activeMode === "filter") {
        if (filterViewRef) {
          filterViewRef.focusSearch();
        } else {
          void ensureFilterView()
            .then(() => filterViewRef?.focusSearch())
            .catch(reportSurfaceLoadError);
        }
        return;
      }
      if (store.view === "table") {
        if (dataTableRef) {
          dataTableRef.focusSearch();
        } else {
          void ensureDataTableView()
            .then(() => dataTableRef?.focusSearch())
            .catch(reportSurfaceLoadError);
        }
        return;
      }
      if (store.activeServer) {
        searchInputRef?.focus();
        searchInputRef?.select();
        return;
      }
      openCommandPalette();
    }
  }

  function eKeyLower(event: KeyboardEvent): string {
    return event.key.toLowerCase();
  }

  function handleListScroll(scrollTop: number, maxScroll: number): void {
    if (!headerCondensed && scrollTop > 36 && maxScroll >= 96) {
      headerCondensed = true;
    } else if (headerCondensed && (scrollTop < 12 || maxScroll < 64)) {
      headerCondensed = false;
    }
  }

  $effect(() => {
    if (!shellReady) return;
    const view = store.view;
    const activeMode = store.activeMode;
    const companionEnabled = store.settings.companionEnabled;
    if (view === "table" && activeMode !== "filter") {
      void ensureDataTableView().catch(reportSurfaceLoadError);
    }
    if (view === "minecraft" && activeMode !== "filter") {
      void ensureMinecraftView().catch(reportSurfaceLoadError);
    }
    if (activeMode === "filter") {
      void ensureFilterView().catch(reportSurfaceLoadError);
    }
    if (companionEnabled) {
      void ensureCompanionOverlay().catch(reportSurfaceLoadError);
    }
  });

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
    if (store.locale === "zh-CN") {
      void preloadCjkFonts();
    }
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
    if (!toastEl) return;
    if (message) {
      showPopoverSafe(toastEl);
    } else {
      hidePopoverSafe(toastEl);
    }
  });

  onMount(() => {
    let destroyed = false;
    let cancelIdlePrefetch: (() => void) | null = null;
    let cleanupDefaults: (() => void) | null = null;
    const cleanupTooltips = installDelegatedTooltips(document.body);
    void import("../defaults/index.js")
      .then(({ installBilingualDefaults }) => {
        if (!destroyed) {
          cleanupDefaults = installBilingualDefaults(document.body);
        }
      })
      .catch(() => {});
    store.initLocale();
    void preloadLatinFonts();
    if (store.locale === "zh-CN") {
      void preloadCjkFonts();
    }
    const cleanupTheme = store.initTheme();
    store.initView();
    store.initSettings();
    shellReady = true;
    void store.load().then(() => {
      if (store.locale !== "zh-CN" && catalogNeedsCjkFont(store.catalog, store.locale)) {
        void preloadCjkFonts();
      }
      if (!destroyed) {
        cancelIdlePrefetch = scheduleIdlePrefetch([
          ensureCommandPalette,
          ensureSettingsModal,
          ensureFilterView,
          ensureDataTableView,
          ensureMinecraftView,
          preloadCompanionOverlay,
          preloadCompanionSettings,
        ]);
      }
    });
    return () => {
      destroyed = true;
      cancelIdlePrefetch?.();
      cleanupDefaults?.();
      cleanupTooltips();
      cleanupTheme();
    };
  });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if store.loading}
  <div class="flex h-dvh items-center justify-center text-xs text-muted-foreground select-none">
    {t(store.locale, "app.loading")}
  </div>
{:else if store.loadError}
  <div class="flex h-dvh items-center justify-center p-6 text-xs text-destructive select-text">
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
        {#if DataTableViewComponent}
          <DataTableViewComponent
            bind:this={dataTableRef}
            {store}
            onOpenSettings={openSettings}
            onOpenCommandPalette={openCommandPalette}
            onPrefetchSettings={warmSettingsModal}
            onPrefetchCommandPalette={warmCommandPalette}
            onPrefetchFilterView={warmFilterView}
          />
        {:else}
          <div class="flex h-full min-h-0 min-w-0 flex-1 bg-background"></div>
        {/if}
      {:else if store.view === "minecraft" && store.activeMode !== "filter"}
        {#if MinecraftViewComponent}
          <MinecraftViewComponent
            bind:this={minecraftViewRef}
            {store}
            onOpenCommandPalette={openCommandPalette}
            onPrefetchCommandPalette={warmCommandPalette}
            onPrefetchFilterView={warmFilterView}
            onEnsureCompanionState={ensureCompanionState}
          />
        {:else}
          <div class="flex h-full min-h-0 min-w-0 flex-1 bg-[#1b130d]"></div>
        {/if}
      {:else}
        <Sidebar
          {store}
          onOpenSettings={openSettings}
          onOpenCommandPalette={openCommandPalette}
          onPrefetchSettings={warmSettingsModal}
          onPrefetchCommandPalette={warmCommandPalette}
          onPrefetchFilterView={warmFilterView}
        />

        <main class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">
          {#if store.activeMode === "filter"}
            {#if FilterViewComponent}
              <FilterViewComponent
                bind:this={filterViewRef}
                {store}
                onEditQuery={openCommandPalette}
                onPrefetchEditQuery={warmCommandPalette}
                onSelectServer={(serverId) => store.selectServer(serverId)}
                onClearFilterView={() => store.exitFilterView(true)}
              />
            {:else}
              <div class="flex-1 min-h-0"></div>
            {/if}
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
              class="shrink-0 flex flex-wrap items-center justify-between gap-2.5 select-none"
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
                    class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-muted-foreground [@media(pointer:coarse)]:hidden"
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
        {#if CompanionOverlayComponent}
          <CompanionOverlayComponent
            {stageEl}
            {store}
            {previewDockOpen}
            onOpenSettings={openCompanionSettings}
            onPrefetchSettings={warmCompanionSettings}
          />
        {/if}
      {/if}
    </div>
  </div>
{/if}

{#if SettingsModalComponent}
  <SettingsModalComponent
    bind:this={settingsModalRef}
    bind:open={settingsOpen}
    bind:previewDockOpen
    {store}
    {ensureCompanionState}
    onPrefetchDataTableView={warmDataTableView}
    onPrefetchMinecraftView={warmMinecraftView}
    onPrefetchCompanionOverlay={warmCompanionOverlay}
    onLoadError={reportSurfaceLoadError}
  />
{/if}
{#if CommandPaletteComponent}
  <CommandPaletteComponent
    bind:open={commandPaletteOpen}
    {store}
    onOpenSettings={openSettings}
  />
{/if}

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
  data-tone={store.toastTone}
  data-priority={store.toastTone === "error" ? "important" : "ambient"}
  class={[
    "app-toast items-center gap-2 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-md",
    store.toastMessage ? "" : "pointer-events-none",
  ].join(" ")}
>
  {#if store.toastMessage}
    <span class="mc-toast-chevron mc-toast-chevron-l" aria-hidden="true">&lt;</span>
    <span class="mc-toast-icon-slot" aria-hidden="true">
      {#if store.toastTone === "error"}
        <AlertCircle class="size-3.5 shrink-0 text-destructive" aria-hidden="true" />
      {:else}
        <Check class="size-3.5 shrink-0 text-emerald-500" aria-hidden="true" />
      {/if}
    </span>
    <div class="mc-toast-body">
      <span class="mc-toast-title">{t(store.locale, "toast.errorTitle")}</span>
      <span class="mc-toast-text">{store.toastMessage}</span>
    </div>
    <span class="mc-toast-chevron mc-toast-chevron-r" aria-hidden="true">&gt;</span>
    <button
      type="button"
      onclick={() => store.dismissToast()}
      aria-label={t(store.locale, "toast.dismiss")}
      class="mc-toast-dismiss touch-target-compact -mr-1 inline-flex min-h-6 min-w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
    >
      <X class="size-3.5" aria-hidden="true" />
    </button>
  {/if}
</div>
