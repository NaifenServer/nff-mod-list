<script lang="ts">
  import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ArrowUpRight,
    Boxes,
    ChevronDown,
    ChevronRight,
    ChevronsDownUp,
    ChevronsUpDown,
    Pencil,
    Plug,
    RotateCcw,
    Search,
    X,
  } from "@lucide/svelte";
  import {
    getServerLoaders,
    groupEntriesByServer,
    isHybridServer,
  } from "../../domain/catalog.js";
  import { SORT_FIELD_ORDER } from "../../domain/schema.js";
  import { t } from "../../i18n/index.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { Button } from "../shadcn/button/index.js";
  import { Input } from "../shadcn/input/index.js";
  import ExportMenu from "./ExportMenu.svelte";
  import FilterQueryBar from "./FilterQueryBar.svelte";
  import ModRow from "./ModRow.svelte";

  let {
    store,
    onEditQuery,
    onSelectServer,
    onClearFilterView,
  }: {
    store: CatalogStore;
    onEditQuery: () => void;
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
  const sortDirectionTip = $derived(
    store.sortDir === "asc"
      ? t(store.locale, "toolbar.sortAscHint")
      : t(store.locale, "toolbar.sortDescHint"),
  );
</script>

<!-- Top Bar: Active Command Palette Query + Separate In-View Search & Controls -->
<div class="shrink-0 space-y-2.5">
  <div class="flex flex-wrap items-center gap-2">
    <div class="min-w-[240px] flex-1">
      <FilterQueryBar
        query={store.paletteQuery}
        locale={store.locale}
        onEdit={onEditQuery}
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
    <search class="relative flex-1 min-w-[200px]">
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
          class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground [@media(pointer:coarse)]:hidden"
        >
          /
        </kbd>
      {/if}
    </search>

    <div class="flex flex-wrap items-center gap-1.5">
      {#each SORT_FIELD_ORDER as field (field)}
        <Button
          variant={store.sortBy === field ? "secondary" : "outline"}
          size="sm"
          aria-pressed={store.sortBy === field}
          onclick={() => store.toggleSort(field)}
          data-tooltip={store.sortBy === field ? sortDirectionTip : undefined}
          data-tooltip-side={store.sortBy === field ? "bottom" : undefined}
        >
          {#if store.sortBy === field}
            {#if store.sortDir === "asc"}
              <ArrowUp aria-hidden="true" />
            {:else}
              <ArrowDown aria-hidden="true" />
            {/if}
          {:else}
            <ArrowUpDown aria-hidden="true" />
          {/if}
          <span>{t(store.locale, field === "name" ? "toolbar.sortName" : "toolbar.sortSide")}</span>
        </Button>
      {/each}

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
  <div class="flex-1 min-h-0 flex flex-col items-center justify-center rounded-xl border bg-card p-10 text-center text-xs text-muted-foreground shadow-xs gap-2">
    <p class="font-medium text-foreground">{t(store.locale, "filterView.emptyTitle")}</p>
    <p>{t(store.locale, "filterView.emptyHint")}</p>
    <div class="mt-2 flex flex-wrap items-center gap-2">
      <Button variant="outline" size="sm" onclick={() => store.resetFilters()}>
        <RotateCcw aria-hidden="true" />
        <span>{t(store.locale, "list.resetFilters")}</span>
      </Button>
      <Button variant="secondary" size="sm" onclick={onEditQuery}>
        <Pencil class="size-3.5" aria-hidden="true" />
        <span>{t(store.locale, "filterView.editQuery")}</span>
      </Button>
    </div>
  </div>
{:else}
  <div class="flex-1 min-h-0 overflow-y-auto space-y-4 pr-0.5">
    {#each groups as group (group.server.id)}
      {@const collapsed = !!collapsedServers[group.server.id]}
      {@const modEntries = group.entries.filter((e) => e.mod.kind !== "plugin")}
      {@const pluginEntries = group.entries.filter((e) => e.mod.kind === "plugin")}
      {@const hybrid = isHybridServer(group.server) || pluginEntries.length > 0}
      {@const loaders = getServerLoaders(group.server)}
      {@const modLoader = loaders.find((l) => l.kind === "mod")?.name ?? t(store.locale, "export.kindMod")}
      {@const pluginLoader =
      loaders.find((l) => l.kind === "plugin")?.name ?? t(store.locale, "export.kindPlugin")}
      <section class="rounded-xl border bg-card shadow-xs overflow-hidden">
        <div
          class={[
            "flex items-center justify-between gap-3 px-4 py-2.5",
            !collapsed ? "border-b" : "",
          ].join(" ")}
        >
          <button
            type="button"
            aria-expanded={!collapsed}
            onclick={() => toggleServerCollapse(group.server.id)}
            class="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
          >
            {#if collapsed}
              <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {:else}
              <ChevronDown class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
            {/if}
            <h3 class="truncate text-sm font-semibold text-foreground">{group.server.name}</h3>
            <span class="truncate text-xs text-muted-foreground">
              {group.server.loader} · MC {group.server.mcVersion}
            </span>
          </button>

          <button
            type="button"
            onclick={() => onSelectServer(group.server.id)}
            class="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <span>{t(store.locale, "filterView.openServer")}</span>
            <ArrowUpRight class="size-3" aria-hidden="true" />
          </button>
        </div>

        {#if !collapsed}
          {#if hybrid}
            {#if modEntries.length > 0}
              <div class="flex items-center gap-1.5 border-b border-sky-500/15 bg-sky-500/[0.07] px-4 py-1.5 text-[0.6875rem] font-medium text-sky-700 dark:text-sky-300">
                <Boxes class="size-3.5 shrink-0" aria-hidden="true" />
                <span>{t(store.locale, "list.modsSection", { loader: modLoader })}</span>
                <span class="font-mono text-[0.625rem] opacity-80">{modEntries.length}</span>
              </div>
              {#each modEntries as entry, idx (entry.key)}
                <div class={idx > 0 ? "border-t" : ""}>
                  <ModRow
                    mod={entry.mod}
                    locale={store.locale}
                    selectedSides={store.sideFilters}
                    selectedCategories={store.categoryFilters}
                    onToggleSide={(side) => store.toggleSideFilter(side)}
                    onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
                  />
                </div>
              {/each}
            {/if}

            {#if pluginEntries.length > 0}
              <div
                class={[
                  "flex items-center gap-1.5 border-b border-violet-500/15 bg-violet-500/[0.07] px-4 py-1.5 text-[0.6875rem] font-medium text-violet-700 dark:text-violet-300",
                  modEntries.length > 0 ? "border-t" : "",
                ].join(" ")}
              >
                <Plug class="size-3.5 shrink-0" aria-hidden="true" />
                <span>{t(store.locale, "list.pluginsSection", { loader: pluginLoader })}</span>
                <span class="font-mono text-[0.625rem] opacity-80">{pluginEntries.length}</span>
              </div>
              {#each pluginEntries as entry, idx (entry.key)}
                <div class={idx > 0 ? "border-t border-violet-500/10" : ""}>
                  <ModRow
                    mod={entry.mod}
                    locale={store.locale}
                    hideSideBadge={true}
                    selectedSides={store.sideFilters}
                    selectedCategories={store.categoryFilters}
                    onToggleSide={(side) => store.toggleSideFilter(side)}
                    onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
                  />
                </div>
              {/each}
            {/if}
          {:else}
            {#each group.entries as entry, idx (entry.key)}
              <div class={idx > 0 ? "border-t" : ""}>
                <ModRow
                  mod={entry.mod}
                  locale={store.locale}
                  selectedSides={store.sideFilters}
                  selectedCategories={store.categoryFilters}
                  onToggleSide={(side) => store.toggleSideFilter(side)}
                  onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
                />
              </div>
            {/each}
          {/if}
        {/if}
      </section>
    {/each}
  </div>
{/if}
