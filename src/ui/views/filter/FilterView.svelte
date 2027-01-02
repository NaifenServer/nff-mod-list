<script lang="ts">
  import { ChevronsDownUp, ChevronsUpDown, Search, X } from "@lucide/svelte";
  import { groupEntriesByServer } from "../../../domain/crossServer.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { Input } from "../../shadcn/lib/input.js";
  import ExportMenu from "../list/ExportMenu.svelte";
  import FilterQueryBar from "./FilterQueryBar.svelte";
  import SortControls from "../list/SortControls.svelte";
  import FilterViewEmptyState from "./FilterViewEmptyState.svelte";
  import FilterViewServerSection from "./FilterViewServerSection.svelte";

  let {
    store,
    onEditQuery,
    onPrefetchEditQuery,
    onSelectServer,
    onClearFilterView,
  }: {
    store: CatalogStore;
    onEditQuery: () => void;
    onPrefetchEditQuery?: () => void;
    onSelectServer: (serverId: string) => void;
    onClearFilterView: () => void;
  } = $props();

  let searchInputRef = $state<HTMLInputElement | null>(null);
  let collapsedServers = $state<Record<string, boolean>>({});

  export function focusSearch(): void {
    searchInputRef?.focus();
    searchInputRef?.select();
  }

  const groups = $derived(
    groupEntriesByServer(
      store.filterViewResults,
      store.servers,
      store.sortBy,
      store.sortDir,
      store.locale,
    ),
  );

  const anyExpanded = $derived(groups.some((g) => !collapsedServers[g.server.id]));

  function toggleServerCollapse(serverId: string): void {
    collapsedServers = {
      ...collapsedServers,
      [serverId]: !collapsedServers[serverId],
    };
  }

  function toggleAllCollapsed(): void {
    const nextState = anyExpanded;
    const updated: Record<string, boolean> = {};
    for (const g of groups) {
      updated[g.server.id] = nextState;
    }
    collapsedServers = updated;
  }
</script>

<!-- Top Bar: Active Command Palette Query + Separate In-View Search & Controls -->
<div data-companion-surface="ledge" class="shrink-0 space-y-2.5 select-none">
  <div class="flex flex-wrap items-center gap-2">
    <div class="min-w-0 w-full sm:w-auto sm:min-w-[240px] sm:flex-1">
      <FilterQueryBar
        query={store.paletteQuery}
        locale={store.locale}
        onEdit={onEditQuery}
        onPrefetchEdit={onPrefetchEditQuery}
        onClear={onClearFilterView}
      />
    </div>
    <ExportMenu
      onExport={(fmt) => store.exportFiltered(fmt)}
      count={store.filterViewResults.length}
      locale={store.locale}
    />
  </div>

  <div class="flex flex-wrap items-center justify-between gap-2">
    <search class="relative min-w-0 w-full sm:w-auto sm:min-w-[200px] sm:flex-1">
      <Search
        class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        bind:ref={searchInputRef}
        type="search"
        bind:value={store.filterViewSearch}
        aria-label={t(store.locale, "filterView.searchPlaceholder")}
        placeholder={t(store.locale, "filterView.searchPlaceholder")}
        class="pl-8 pr-8"
      />
      {#if store.filterViewSearch}
        <button
          type="button"
          onclick={() => (store.filterViewSearch = "")}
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
      <SortControls
        sortBy={store.sortBy}
        sortDir={store.sortDir}
        locale={store.locale}
        onToggleSort={(field) => store.toggleSort(field)}
      />

      {#if groups.length > 0}
        <Button variant="outline" size="sm" onclick={toggleAllCollapsed}>
          {#if anyExpanded}
            <ChevronsDownUp class="size-3.5" aria-hidden="true" />
            <span>{t(store.locale, "filterView.collapseAll")}</span>
          {:else}
            <ChevronsUpDown class="size-3.5" aria-hidden="true" />
            <span>{t(store.locale, "filterView.expandAll")}</span>
          {/if}
        </Button>
      {/if}
    </div>
  </div>
</div>

<!-- Detached Elevated Card per Matched Server -->
{#if groups.length === 0}
  <FilterViewEmptyState
    locale={store.locale}
    onResetFilters={() => store.resetFilters()}
    {onEditQuery}
  />
{:else}
  <div data-companion-scroll="" class="relative flex-1 min-h-0 overflow-y-auto pr-0.5">
    <div class="space-y-4">
      {#each groups as group (group.server.id)}
        <FilterViewServerSection
          {group}
          collapsed={!!collapsedServers[group.server.id]}
          locale={store.locale}
          selectedSides={store.sideFilters}
          selectedCategories={store.categoryFilters}
          onToggleCollapse={() => toggleServerCollapse(group.server.id)}
          onSelectServer={() => onSelectServer(group.server.id)}
          onToggleSide={(side) => store.toggleSideFilter(side)}
          onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
        />
      {/each}
    </div>
  </div>
{/if}
