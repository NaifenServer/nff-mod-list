<script lang="ts">
  import { ArrowUpDown, Boxes, Check, Plug, Search } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { getServerLoaders } from "./domain/catalog.js";
  import { createCatalogStore } from "./state/catalog.svelte.js";
  import HybridModList from "./ui/components/HybridModList.svelte";
  import ModVirtualList from "./ui/components/ModVirtualList.svelte";
  import ServerHeader from "./ui/components/ServerHeader.svelte";
  import SettingsModal from "./ui/components/SettingsModal.svelte";
  import Sidebar from "./ui/components/Sidebar.svelte";
  import { Button } from "./ui/shadcn/button/index.js";
  import { Input } from "./ui/shadcn/input/index.js";
  import { preloadRemoteFonts } from "./ui/shared/fonts.js";
  import { getCopy } from "./ui/shared/i18n.js";
  import { installDelegatedTooltips } from "./ui/shared/tooltip.js";

  const store = createCatalogStore();
  let hybridListRef = $state<{ jumpToSection: (target: "mod" | "plugin") => void } | null>(null);
  let settingsOpen = $state(false);
  let headerCondensed = $state(false);
  let lastActiveServerId = "";
  const t = $derived(getCopy(store.language));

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

  onMount(() => {
    installDelegatedTooltips(document.body);
    const cleanupTheme = store.initTheme();
    store.initLayout();
    store.initLanguage();
    void store.load().then(() => {
      if (store.catalog) {
        void preloadRemoteFonts(store.catalog);
      }
    });
    return cleanupTheme;
  });
</script>

{#if store.loading}
  <div class="flex h-dvh items-center justify-center text-xs text-muted-foreground">
    {t.loadingCatalog}
  </div>
{:else if store.loadError}
  <div class="flex h-dvh items-center justify-center p-6 text-xs text-destructive">
    {t.loadErrorPrefix}{store.loadError}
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

        <ServerHeader
          server={srv}
          filteredCount={store.filteredMods.length}
          condensed={headerCondensed}
          language={store.language}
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
              bind:value={store.searchQuery}
              placeholder={store.isActiveHybrid ? t.searchPlaceholderHybrid : t.searchPlaceholder}
              class="pl-8"
            />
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
                <span>{t.modsLabel} ({store.filteredModItems.length})</span>
              </Button>
              <Button
                variant="outline"
                size="sm"
                onclick={() => hybridListRef?.jumpToSection("plugin")}
                class="border-violet-500/35 text-violet-700 hover:bg-violet-500/10 dark:text-violet-300"
              >
                <Plug />
                <span>{t.pluginsLabel} ({store.filteredPluginItems.length})</span>
              </Button>
            {:else}
              <span class="text-xs text-muted-foreground">
                {t.showingCount(store.filteredMods.length, srv.mods.length)}
              </span>
            {/if}

            <Button
              variant={store.sortBy === "name" ? "secondary" : "outline"}
              size="sm"
              onclick={() => store.toggleSort("name")}
            >
              <ArrowUpDown />
              <span>{t.sortName}</span>
            </Button>
            <Button
              variant={store.sortBy === "side" ? "secondary" : "outline"}
              size="sm"
              onclick={() => store.toggleSort("side")}
            >
              <ArrowUpDown />
              <span>{t.sortSide}</span>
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
            selectedSides={store.sideFilters}
            selectedCategories={store.categoryFilters}
            language={store.language}
            onToggleSide={(side) => store.toggleSideFilter(side)}
            onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
            onResetFilters={() => store.resetFilters()}
            onScrollChange={handleListScroll}
          />
        {:else}
          <ModVirtualList
            mods={store.filteredMods}
            serverId={srv.id}
            selectedSides={store.sideFilters}
            selectedCategories={store.categoryFilters}
            language={store.language}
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

{#if store.toastMessage}
  <div
    class="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-md"
    role="status"
  >
    <Check class="size-3.5 text-emerald-500" />
    <span>{store.toastMessage}</span>
  </div>
{/if}
