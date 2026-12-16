<script lang="ts">
  import { ArrowUpDown, Boxes, Check, Plug, Search } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { getServerLoaders } from "./domain/catalog.js";
  import { SORT_FIELD_ORDER } from "./domain/schema.js";
  import { t } from "./i18n/index.js";
  import { createCatalogStore } from "./state/catalog.svelte.js";
  import CommandPalette from "./ui/components/CommandPalette.svelte";
  import FilterView from "./ui/components/FilterView.svelte";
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
  let filterViewRef = $state<{ focusSearch: () => void } | null>(null);
  let settingsOpen = $state(false);
  let commandPaletteOpen = $state(false);
  let searchInputRef = $state<HTMLInputElement | null>(null);

  function handleWindowKeydown(event: KeyboardEvent): void {
    const target = event.target as HTMLElement | null;
    const isTypingTarget =
      target !== null &&
      (target.tagName === "INPUT" ||
        target.tagName === "TEXTAREA" ||
        target.tagName === "SELECT" ||
        target.isContentEditable);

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
      if (store.activeView === "filter") {
        filterViewRef?.focusSearch();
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

  onMount(() => {
    installDelegatedTooltips(document.body);
    store.initLocale();
    const cleanupTheme = store.initTheme();
    store.initLayout();
    void store.load().then(() => {
      if (store.catalog) {
        void preloadRemoteFonts(store.catalog);
      }
    });
    return cleanupTheme;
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
  <div class="h-dvh overflow-hidden flex flex-col lg:flex-row">
    <Sidebar
      {store}
      onOpenSettings={() => (settingsOpen = true)}
      onOpenCommandPalette={() => (commandPaletteOpen = true)}
    />

    <main class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">
      {#if store.activeView === "filter"}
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
          locale={store.locale}
          onCopyPort={() => void store.copyServerPort()}
          onExport={(fmt) => store.exportFiltered(fmt)}
        />

        <!-- Search + Quick-Jump + Sort Toolbar -->
        <div class="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <div class="relative flex-1 min-w-[220px]">
            <Search
              class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              bind:ref={searchInputRef}
              bind:value={store.searchQuery}
              placeholder={store.isActiveHybrid
              ? t(store.locale, "toolbar.searchPlaceholderHybrid")
              : t(store.locale, "toolbar.searchPlaceholder")}
              class="pl-8 pr-8"
            />
            <kbd
              class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
            >
              /
            </kbd>
          </div>

          <div class="flex flex-wrap items-center gap-1.5">
            {#if store.isActiveHybrid}
              <Button
                variant="outline"
                size="sm"
                onclick={() => hybridListRef?.jumpToSection("mod")}
                class="border-sky-500/35 text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
              >
                <Boxes />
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
                <Plug />
                <span>{
                  t(store.locale, "toolbar.pluginsJump", { count: store.filteredPluginItems.length })
                }</span>
              </Button>
            {:else}
              <span class="text-xs text-muted-foreground">
                {
                  t(store.locale, "toolbar.showingCount", {
                    shown: store.filteredMods.length,
                    total: srv.mods.length,
                  })
                }
              </span>
            {/if}

            {#each SORT_FIELD_ORDER as field (field)}
              <Button
                variant={store.sortBy === field ? "secondary" : "outline"}
                size="sm"
                onclick={() => store.toggleSort(field)}
              >
                <ArrowUpDown />
                <span>{
                  t(store.locale, field === "name" ? "toolbar.sortName" : "toolbar.sortSide")
                }</span>
              </Button>
            {/each}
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
          />
        {/if}
      {/if}
    </main>
  </div>
{/if}

<SettingsModal bind:open={settingsOpen} {store} />
<CommandPalette
  bind:open={commandPaletteOpen}
  {store}
  onOpenSettings={() => (settingsOpen = true)}
/>

{#if store.toastMessage}
  <div
    class="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-md"
    role="status"
  >
    <Check class="size-3.5 text-emerald-500" />
    <span>{store.toastMessage}</span>
  </div>
{/if}
