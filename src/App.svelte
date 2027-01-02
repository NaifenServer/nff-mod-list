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
  import { getServerLoaders } from "./domain/shared/serverConfig.js";
  import { t } from "./i18n/messages.js";
  import { createCatalogStore } from "./state/catalog.svelte.js";
  import HybridModList from "./ui/views/list/HybridModList.svelte";
  import ModVirtualList from "./ui/views/list/ModVirtualList.svelte";
  import ServerHeader from "./ui/views/list/ServerHeader.svelte";
  import Sidebar from "./ui/views/list/Sidebar.svelte";
  import SortControls from "./ui/views/list/SortControls.svelte";
  import { Button } from "./ui/shadcn/lib/button.js";
  import { Input } from "./ui/shadcn/lib/input.js";
  import { preloadCjkFonts, preloadLatinFonts } from "./ui/fonts/fontsPreload.js";
  import { catalogNeedsCjkFont } from "./ui/fonts/fontsSample.js";
  import { memoizeAsync, prefetchQuietly, scheduleIdlePrefetch } from "./ui/shared/lazyPrefetch.js";
  import { setModDisplaySettings } from "./ui/settings/modDisplaySettings.js";
  import { isReducedMotion } from "./ui/shared/motionPolicy.js";
  import { hidePopoverSafe, showPopoverSafe } from "./ui/shared/popover.js";
  import { installDelegatedTooltips } from "./ui/shared/tooltip.js";
  import { resolveLoaderNames } from "./ui/shared/catalogPresentation.js";
  import type { SettingsSectionId } from "./ui/settings/settingsCatalog.js";

  type SettingsModalComponent = typeof import("./ui/settings/SettingsModal.svelte").default;
  type CommandPaletteComponent = typeof import("./ui/command-palette/CommandPalette.svelte").default;
  type CompanionOverlayComponent = typeof import("./ui/companion/CompanionOverlay.svelte").default;
  type DataTableViewComponent = typeof import("./ui/views/table/TableView.svelte").default;
  type MinecraftViewComponent = typeof import("./ui/views/minecraft/MinecraftView.svelte").default;
  type FilterViewComponent = typeof import("./ui/views/filter/FilterView.svelte").default;

  const store = createCatalogStore();
  setModDisplaySettings(() => store.settings);
  let hybridListRef = $state<{ jumpToSection: (target: "mod" | "plugin") => void } | null>(null);
  let filterViewRef = $state<{ focusSearch: () => void } | null>(null);
  let dataTableRef = $state<{ focusSearch: () => void } | null>(null);
  let minecraftViewRef = $state<{
    focusSearch: () => void;
    openOptions: (section?: SettingsSectionId) => void;
    hasOpenOverlay: () => boolean;
  } | null>(null);
  let settingsOpen = $state(false);
  let settingsModalRef = $state<{ openSection: (section: SettingsSectionId) => void } | null>(null);
  let previewDockOpen = $state(false);
  let commandPaletteOpen = $state(false);
  let shellReady = $state(false);
  let searchInputRef = $state<HTMLInputElement | null>(null);
  let narrowSearchOpen = $state(false);
  let headerCondensed = $state(false);
  let lastActiveServerId = "";
  const showNarrowSearchInput = $derived(narrowSearchOpen || store.searchQuery.length > 0);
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
    const { companionState } = await import("./ui/companion/state.svelte.js");
    companionState.init();
  });

  const ensureSettingsModal = memoizeAsync(async () => {
    const module = await import("./ui/settings/SettingsModal.svelte");
    SettingsModalComponent = module.default;
    await tick();
  });

  const preloadCompanionSettings = memoizeAsync(async () => {
    await import("./ui/companion/CompanionSettingsSection.svelte");
  });

  const ensureCommandPalette = memoizeAsync(async () => {
    const module = await import("./ui/command-palette/CommandPalette.svelte");
    CommandPaletteComponent = module.default;
    await tick();
  });

  const preloadCompanionOverlay = memoizeAsync(async () => {
    const [module] = await Promise.all([
      import("./ui/companion/CompanionOverlay.svelte"),
      import("./ui/companion/state.svelte.js"),
    ]);
    return module.default;
  });

  const ensureCompanionOverlay = memoizeAsync(async () => {
    const [component] = await Promise.all([preloadCompanionOverlay(), ensureCompanionState()]);
    CompanionOverlayComponent = component;
    await tick();
  });

  const ensureDataTableView = memoizeAsync(async () => {
    const module = await import("./ui/views/table/TableView.svelte");
    DataTableViewComponent = module.default;
    await tick();
  });

  const ensureMinecraftView = memoizeAsync(async () => {
    const module = await import("./ui/views/minecraft/MinecraftView.svelte");
    MinecraftViewComponent = module.default;
    await tick();
  });

  const ensureFilterView = memoizeAsync(async () => {
    const module = await import("./ui/views/filter/FilterView.svelte");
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
    if (store.view === "minecraft" && minecraftViewRef) {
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
    if (store.view === "minecraft" && minecraftViewRef) {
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
      if (store.view === "minecraft" && minecraftViewRef?.hasOpenOverlay()) {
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
      if (store.view === "minecraft") {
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
      if (store.view === "table") {
        event.preventDefault();
        if (dataTableRef) {
          dataTableRef.focusSearch();
        } else {
          void ensureDataTableView()
            .then(() => dataTableRef?.focusSearch())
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
      if (store.activeServer) {
        narrowSearchOpen = true;
        void tick().then(() => {
          searchInputRef?.focus();
          searchInputRef?.select();
        });
        return;
      }
      openCommandPalette();
    }
  }

  function eKeyLower(event: KeyboardEvent): string {
    return event.key.toLowerCase();
  }

  function handleListScroll(scrollTop: number, maxScroll: number): void {
    if (!headerCondensed && scrollTop > 28 && maxScroll >= 72) {
      headerCondensed = true;
    } else if (headerCondensed && (scrollTop < 10 || maxScroll < 48)) {
      headerCondensed = false;
    }
  }

  $effect(() => {
    if (!shellReady) return;
    const view = store.view;
    const activeMode = store.activeMode;
    const companionEnabled = store.settings.companionEnabled;
    if (view === "table") {
      void ensureDataTableView().catch(reportSurfaceLoadError);
    }
    if (view === "minecraft") {
      void ensureMinecraftView().catch(reportSurfaceLoadError);
    }
    if (view === "list" && activeMode === "filter") {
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
      narrowSearchOpen = false;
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
    if (!isReducedMotion()) {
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
    void import("./ui/enhancements/index.js")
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
      {#if store.view === "table"}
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
      {:else if store.view === "minecraft"}
        {#if MinecraftViewComponent}
          <MinecraftViewComponent
            bind:this={minecraftViewRef}
            {store}
            onOpenCommandPalette={openCommandPalette}
            onPrefetchCommandPalette={warmCommandPalette}
            onEnsureCompanionState={ensureCompanionState}
            onLoadError={reportSurfaceLoadError}
          />
        {:else}
          <div class="flex h-full min-h-0 min-w-0 flex-1 bg-[#1b130d]"></div>
        {/if}
      {:else}
        <div class="list-stage-backdrop flex h-full min-h-0 min-w-0 flex-1 overflow-hidden">
          <div class="list-stage-frame mx-auto flex h-full w-full max-w-[90rem] min-h-0 flex-col overflow-hidden bg-background lg:flex-row">
            <Sidebar
              {store}
              onOpenSettings={openSettings}
              onOpenCommandPalette={openCommandPalette}
              onPrefetchSettings={warmSettingsModal}
              onPrefetchCommandPalette={warmCommandPalette}
              onPrefetchFilterView={warmFilterView}
            />

            <main class="list-main flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden">
              <div class="list-main-inner flex h-full w-full min-h-0 flex-col">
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
                  {const srv = $derived(store.activeServer)}
                  {const loaders = $derived(getServerLoaders(srv))}
                  {const loaderNames = $derived(resolveLoaderNames(loaders, store.locale))}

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
                    class="list-toolbar shrink-0 flex flex-nowrap items-center justify-between gap-1.5 sm:flex-wrap sm:gap-2.5 select-none"
                  >
                    {#if !showNarrowSearchInput}
                      <Button
                        variant="outline"
                        size="sm"
                        onclick={() => {
                          narrowSearchOpen = true;
                          void tick().then(() => {
                            searchInputRef?.focus();
                            searchInputRef?.select();
                          });
                        }}
                        aria-label={store.isActiveHybrid
                        ? t(store.locale, "toolbar.searchLabelHybrid")
                        : t(store.locale, "toolbar.searchLabel")}
                        class="inline-flex h-8 min-w-8 flex-1 items-center justify-start gap-1.5 overflow-hidden px-2.5 font-normal text-muted-foreground sm:hidden"
                      >
                        <Search class="size-3.5 shrink-0" aria-hidden="true" />
                        <span class="truncate text-xs">
                          {
                            store.isActiveHybrid
                            ? t(store.locale, "toolbar.searchPlaceholderHybrid")
                            : t(store.locale, "toolbar.searchPlaceholder")
                          }
                        </span>
                      </Button>
                    {/if}

                    <search
                      class={[
                        "relative min-w-0 sm:block sm:w-auto sm:min-w-[220px] sm:flex-1",
                        showNarrowSearchInput ? "block w-full" : "hidden",
                      ].join(" ")}
                    >
                      <Search
                        class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
                        aria-hidden="true"
                      />
                      <Input
                        bind:ref={searchInputRef}
                        type="search"
                        bind:value={store.searchQuery}
                        onblur={() => {
                          if (!store.searchQuery) narrowSearchOpen = false;
                        }}
                        onkeydown={(e) => {
                          if (e.key === "Escape" && !store.searchQuery) {
                            narrowSearchOpen = false;
                            e.currentTarget.blur();
                          }
                        }}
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
                        {#if narrowSearchOpen}
                          <button
                            type="button"
                            onpointerdown={(e) => e.preventDefault()}
                            onclick={() => {
                              narrowSearchOpen = false;
                              searchInputRef?.blur();
                            }}
                            aria-label={t(store.locale, "toolbar.clearSearch")}
                            class="touch-target-compact absolute right-1 top-1/2 -translate-y-1/2 inline-flex min-h-6 min-w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer sm:hidden"
                          >
                            <X class="size-3.5" aria-hidden="true" />
                          </button>
                        {/if}
                        <kbd
                          aria-hidden="true"
                          class="pointer-events-none hidden sm:block absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-muted-foreground [@media(pointer:coarse)]:hidden"
                        >
                          /
                        </kbd>
                      {/if}
                    </search>

                    <div
                      class={[
                        "shrink-0 items-center gap-1 sm:flex sm:flex-wrap sm:gap-1.5",
                        showNarrowSearchInput ? "hidden sm:flex" : "flex flex-nowrap",
                      ].join(" ")}
                    >
                      {#if store.isActiveHybrid}
                        <Button
                          variant="outline"
                          size="sm"
                          onclick={() => hybridListRef?.jumpToSection("mod")}
                          class="gap-1 border-sky-500/35 px-1.5 text-[0.6875rem] text-sky-700 hover:bg-sky-500/10 sm:gap-1.5 sm:px-2.5 sm:text-xs dark:text-sky-300"
                        >
                          <Boxes class="size-3 sm:size-3.5" aria-hidden="true" />
                          <span>{
                            t(store.locale, "toolbar.modsJump", { count: store.filteredModItems.length })
                          }</span>
                        </Button>
                        <Button
                          variant="outline"
                          size="sm"
                          onclick={() => hybridListRef?.jumpToSection("plugin")}
                          class="gap-1 border-violet-500/35 px-1.5 text-[0.6875rem] text-violet-700 hover:bg-violet-500/10 sm:gap-1.5 sm:px-2.5 sm:text-xs dark:text-violet-300"
                        >
                          <Plug class="size-3 sm:size-3.5" aria-hidden="true" />
                          <span>{
                            t(store.locale, "toolbar.pluginsJump", { count: store.filteredPluginItems.length })
                          }</span>
                        </Button>
                      {:else if store.hasActiveFilters}
                        <span class="hidden text-xs text-muted-foreground sm:inline">
                          {
                            t(store.locale, "toolbar.showingCount", {
                              shown: store.filteredMods.length,
                              total: srv.mods.length,
                            })
                          }
                        </span>
                      {/if}

                      {#if store.hasActiveFilters}
                        <Button
                          variant="ghost"
                          size="sm"
                          onclick={() => store.resetFilters()}
                          class="px-2 sm:px-2.5"
                        >
                          <RotateCcw aria-hidden="true" />
                          <span class="hidden sm:inline">{t(store.locale, "toolbar.reset")}</span>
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
                      modLoader={loaderNames.mod}
                      pluginLoader={loaderNames.plugin}
                      motionMode={store.settings.motionMode}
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
              </div>
            </main>
          </div>
        </div>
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
