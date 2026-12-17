<script lang="ts">
  import {
    AlertCircle,
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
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
  import HybridModList from "./ui/components/HybridModList.svelte";
  import ModVirtualList from "./ui/components/ModVirtualList.svelte";
  import ServerHeader from "./ui/components/ServerHeader.svelte";
  import SettingsModal from "./ui/components/SettingsModal.svelte";
  import Sidebar from "./ui/components/Sidebar.svelte";
  import { Button } from "./ui/shadcn/button/index.js";
  import { Input } from "./ui/shadcn/input/index.js";
  import { preloadRemoteFonts } from "./ui/shared/fonts.js";
  import { installDelegatedTooltips } from "./ui/shared/tooltip.js";

  const store = createCatalogStore();
  let hybridListRef = $state<{ jumpToSection: (target: "mod" | "plugin") => void } | null>(null);
  let settingsOpen = $state(false);
  let headerCondensed = $state(false);
  let lastActiveServerId = "";
  let toastEl = $state<HTMLDivElement | null>(null);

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
    store.initLayout();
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

{#if store.loading}
  <div class="flex h-dvh items-center justify-center text-xs text-muted-foreground">
    {t(store.locale, "app.loading")}
  </div>
{:else if store.loadError}
  <div class="flex h-dvh items-center justify-center p-6 text-xs text-destructive">
    {t(store.locale, "app.loadFailed", { error: store.loadError })}
  </div>
{:else}
  <div class="h-dvh overflow-hidden flex flex-col lg:flex-row">
    <Sidebar {store} onOpenSettings={() => (settingsOpen = true)} />

    <main class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">
      {#if store.activeServer}
        {@const srv = store.activeServer}
        {@const loaders = getServerLoaders(srv)}
        {@const modLoader = loaders.find((l) => l.kind === "mod")?.name ?? "Mod"}
        {@const pluginLoader = loaders.find((l) => l.kind === "plugin")?.name ?? "Plugin"}
        {@const sortDirectionTip = store.sortDir === "asc"
        ? t(store.locale, "toolbar.sortAscHint")
        : t(store.locale, "toolbar.sortDescHint")}

        <ServerHeader
          server={srv}
          filteredCount={store.filteredMods.length}
          condensed={headerCondensed}
          locale={store.locale}
          onCopyPort={() => store.copyServerPort()}
          onExport={(fmt) => store.exportFiltered(fmt)}
        />

        <!-- Search + Quick-Jump + Sort Toolbar -->
        <div class="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <search class="relative flex-1 min-w-[220px]">
            <Search
              class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              bind:value={store.searchQuery}
              aria-label={store.isActiveHybrid
              ? t(store.locale, "toolbar.searchLabelHybrid")
              : t(store.locale, "toolbar.searchLabel")}
              placeholder={store.isActiveHybrid
              ? t(store.locale, "toolbar.searchPlaceholderHybrid")
              : t(store.locale, "toolbar.searchPlaceholder")}
              class={store.searchQuery ? "pl-8 pr-8" : "pl-8"}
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

            <Button
              variant={store.sortBy === "name" ? "secondary" : "outline"}
              size="sm"
              aria-pressed={store.sortBy === "name"}
              onclick={() => store.toggleSort("name")}
              data-tooltip={store.sortBy === "name" ? sortDirectionTip : undefined}
              data-tooltip-side={store.sortBy === "name" ? "bottom" : undefined}
            >
              {#if store.sortBy === "name"}
                {#if store.sortDir === "asc"}
                  <ArrowUp aria-hidden="true" />
                {:else}
                  <ArrowDown aria-hidden="true" />
                {/if}
              {:else}
                <ArrowUpDown aria-hidden="true" />
              {/if}
              <span>{t(store.locale, "toolbar.sortName")}</span>
            </Button>
            <Button
              variant={store.sortBy === "side" ? "secondary" : "outline"}
              size="sm"
              aria-pressed={store.sortBy === "side"}
              onclick={() => store.toggleSort("side")}
              data-tooltip={store.sortBy === "side" ? sortDirectionTip : undefined}
              data-tooltip-side={store.sortBy === "side" ? "bottom" : undefined}
            >
              {#if store.sortBy === "side"}
                {#if store.sortDir === "asc"}
                  <ArrowUp aria-hidden="true" />
                {:else}
                  <ArrowDown aria-hidden="true" />
                {/if}
              {:else}
                <ArrowUpDown aria-hidden="true" />
              {/if}
              <span>{t(store.locale, "toolbar.sortSide")}</span>
            </Button>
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
  </div>
{/if}

<SettingsModal bind:open={settingsOpen} {store} />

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
