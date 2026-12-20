<script lang="ts">
  import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Boxes,
    ChevronRight,
    Filter,
    Plug,
    RotateCcw,
    Search,
    X,
  } from "@lucide/svelte";
  import {
    type Column,
    type ColumnVisibilityState,
    createTable,
    createTableState,
    FlexRender,
    type Row,
    type SortingState,
    type Updater,
  } from "@tanstack/svelte-table";
  import { onDestroy, tick, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { getModDisplayNames, getServerLoaders } from "../../../domain/catalog.js";
  import { type ModItem, SIDE_FACET_ORDER, type SideTag } from "../../../domain/schema.js";
  import { t, translateSideTag } from "../../../i18n/index.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import PlatformLinks from "../../components/PlatformLinks.svelte";
  import SideBadge from "../../components/SideBadge.svelte";
  import { Badge } from "../../shadcn/badge/index.js";
  import { Button } from "../../shadcn/button/index.js";
  import { Input } from "../../shadcn/input/index.js";
  import { getModDisplaySettings } from "../../shared/modDisplaySettings.js";
  import {
    createTableColumns,
    type ModColumnMeta,
    TABLE_COLUMN_LABEL_KEYS,
    type TableColumnFeatures,
    tableColumnFeatures,
  } from "./columns.js";
  import TableCategoryPills from "./TableCategoryPills.svelte";
  import TableDetailRow from "./TableDetailRow.svelte";
  import TableHeader from "./TableHeader.svelte";
  import TableHeaderFilterPopover, { type FilterOption } from "./TableHeaderFilterPopover.svelte";
  import TableHybridGroupRow from "./TableHybridGroupRow.svelte";
  import TableSheetTabs from "./TableSheetTabs.svelte";
  import TableStatusBar from "./TableStatusBar.svelte";

  let {
    store,
    onOpenSettings,
    onOpenCommandPalette,
  }: {
    store: CatalogStore;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
  } = $props();

  const locale = $derived(store.locale);
  const columns = createTableColumns(() => locale);
  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());

  let searchInputRef = $state<HTMLInputElement | null>(null);

  export function focusSearch(): void {
    searchInputRef?.focus();
    searchInputRef?.select();
  }

  const [localSorting, setLocalSorting] = createTableState<SortingState>([]);
  let userColumnOverrides = $state<ColumnVisibilityState>({});

  const settingsColVis = $derived<Record<string, boolean>>({
    icon: settings.showModIcons,
    secondaryName: settings.showSecondaryName,
    version: settings.showVersion,
    side: settings.showSideBadges,
    categories: settings.showCategories,
    filename: settings.showFilenames,
    links: settings.platformLinksVisibility !== "hidden",
  });

  const effectiveColumnVisibility = $derived<ColumnVisibilityState>({
    ...settingsColVis,
    ...userColumnOverrides,
  });

  let prevSettingsColVis: Record<string, boolean> | null = null;
  $effect(() => {
    const current = settingsColVis;
    if (prevSettingsColVis !== null) {
      const overrides = untrack(() => userColumnOverrides);
      let changed = false;
      const nextOverrides: ColumnVisibilityState = { ...overrides };
      for (const key of Object.keys(current)) {
        if (prevSettingsColVis[key] !== current[key] && key in nextOverrides) {
          delete nextOverrides[key];
          changed = true;
        }
      }
      if (changed) {
        userColumnOverrides = nextOverrides;
      }
    }
    prevSettingsColVis = { ...current };
  });

  function handleColumnVisibilityChange(updater: Updater<ColumnVisibilityState>): void {
    const prev = effectiveColumnVisibility;
    const next = typeof updater === "function" ? updater(prev) : updater;
    const overrides: ColumnVisibilityState = { ...userColumnOverrides };
    for (const [key, val] of Object.entries(next)) {
      if (val === settingsColVis[key]) {
        delete overrides[key];
      } else {
        overrides[key] = val;
      }
    }
    userColumnOverrides = overrides;
  }

  function handleShowAllColumns(): void {
    const overrides: ColumnVisibilityState = {};
    for (const col of allLeafColumns) {
      if (col.getCanHide() && settingsColVis[col.id] === false) {
        overrides[col.id] = true;
      }
    }
    userColumnOverrides = overrides;
  }

  let prevStoreSort = "";
  $effect(() => {
    const key = `${store.sortBy}:${store.sortDir}`;
    if (prevStoreSort !== "" && key !== prevStoreSort) {
      setLocalSorting([]);
    }
    prevStoreSort = key;
  });

  const modData = $derived(store.isActiveHybrid ? store.filteredModItems : store.filteredMods);
  const pluginData = $derived(store.isActiveHybrid ? store.filteredPluginItems : ([] as ModItem[]));

  function createModTable(getData: () => ModItem[]) {
    return createTable({
      features: tableColumnFeatures,
      columns,
      get data() {
        return getData();
      },
      getRowId: (row) => row.id,
      state: {
        get sorting() {
          return localSorting();
        },
        get columnVisibility() {
          return effectiveColumnVisibility;
        },
      },
      onSortingChange: setLocalSorting,
      onColumnVisibilityChange: handleColumnVisibilityChange,
    });
  }

  const modTable = createModTable(() => modData);
  const pluginTable = createModTable(() => pluginData);

  const modRows = $derived(modTable.getRowModel().rows);
  const pluginRows = $derived(pluginTable.getRowModel().rows);
  const headerGroups = $derived(modTable.getHeaderGroups());
  const visibleColumnCount = $derived(modTable.getVisibleLeafColumns().length);
  const allLeafColumns = $derived(modTable.getAllLeafColumns());
  const hiddenColumnCount = $derived(
    allLeafColumns.filter((col) => col.getCanHide() && !col.getIsVisible()).length,
  );

  const expandedRowIds = new SvelteSet<string>();
  const expandedCategoryRowIds = new SvelteSet<string>();
  const collapsedRowIds = new SvelteSet<string>();
  const collapsedTimers = new Map<string, ReturnType<typeof setTimeout>>();
  let modsCollapsed = $state(false);
  let pluginsCollapsed = $state(false);
  let lastServerId = "";

  let gridScrollEl = $state<HTMLDivElement | null>(null);
  let theadEl = $state<HTMLTableSectionElement | null>(null);
  let theadHeight = $state(33);
  let modGroupEl = $state<HTMLTableRowElement | null>(null);
  let pluginGroupEl = $state<HTMLTableRowElement | null>(null);

  const filterPopoverId = $props.id();
  let activeFilterPopover = $state<{
    kind: "side" | "categories";
    anchorEl: HTMLElement;
  } | null>(null);

  function clearCollapsedState(): void {
    for (const timer of collapsedTimers.values()) {
      clearTimeout(timer);
    }
    collapsedTimers.clear();
    collapsedRowIds.clear();
  }

  onDestroy(() => {
    clearCollapsedState();
  });

  $effect(() => {
    const el = theadEl;
    if (!el) return;
    const measure = () => {
      theadHeight = Math.round(el.getBoundingClientRect().height);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  });

  $effect(() => {
    const serverId = store.activeServer?.id ?? "";
    if (serverId !== lastServerId) {
      lastServerId = serverId;
      expandedRowIds.clear();
      expandedCategoryRowIds.clear();
      clearCollapsedState();
      modsCollapsed = false;
      pluginsCollapsed = false;
      activeFilterPopover = null;
      gridScrollEl?.scrollTo({ top: 0 });
    }
  });

  function toggleRowExpand(rowId: string): void {
    const activeEl = typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const shouldRestoreFocus =
      activeEl !== null &&
      (activeEl.dataset.rowToggle === rowId ||
        Boolean(activeEl.closest("tr")?.querySelector(`[data-row-toggle="${CSS.escape(rowId)}"]`)));

    if (expandedRowIds.has(rowId)) {
      expandedRowIds.delete(rowId);
      const prevTimer = collapsedTimers.get(rowId);
      if (prevTimer) clearTimeout(prevTimer);
      collapsedRowIds.add(rowId);
      collapsedTimers.set(
        rowId,
        setTimeout(() => {
          collapsedRowIds.delete(rowId);
          collapsedTimers.delete(rowId);
        }, 180),
      );
    } else {
      const prevTimer = collapsedTimers.get(rowId);
      if (prevTimer) {
        clearTimeout(prevTimer);
        collapsedTimers.delete(rowId);
      }
      collapsedRowIds.delete(rowId);
      expandedRowIds.add(rowId);
    }

    if (shouldRestoreFocus) {
      void tick().then(() => {
        gridScrollEl
          ?.querySelector<HTMLButtonElement>(`button[data-row-toggle="${CSS.escape(rowId)}"]`)
          ?.focus();
      });
    }
  }

  function toggleCategoryExpand(rowId: string): void {
    if (expandedCategoryRowIds.has(rowId)) {
      expandedCategoryRowIds.delete(rowId);
    } else {
      expandedCategoryRowIds.add(rowId);
    }
  }

  function handleRowClick(rowId: string, event: MouseEvent): void {
    if ((event.target as HTMLElement | null)?.closest("a, button")) return;
    toggleRowExpand(rowId);
  }

  function handleHeaderSort(column: Column<TableColumnFeatures, ModItem, unknown>): void {
    const meta = column.columnDef.meta;
    if (meta?.storeSort) {
      setLocalSorting([]);
      store.toggleSort(meta.storeSort);
      return;
    }
    if (meta?.localSortable) {
      const current = localSorting().find((s) => s.id === column.id);
      if (!current) {
        setLocalSorting([{ id: column.id, desc: false }]);
      } else if (!current.desc) {
        setLocalSorting([{ id: column.id, desc: true }]);
      } else {
        setLocalSorting([]);
      }
    }
  }

  function getSortState(
    column: Column<TableColumnFeatures, ModItem, unknown>,
  ): "asc" | "desc" | null {
    const meta = column.columnDef.meta;
    const activeLocal = localSorting();
    if (activeLocal.length > 0) {
      const hit = activeLocal.find((s) => s.id === column.id);
      if (!hit) return null;
      return hit.desc ? "desc" : "asc";
    }
    if (meta?.storeSort && store.sortBy === meta.storeSort) {
      return store.sortDir;
    }
    return null;
  }

  function openFilterPopover(kind: "side" | "categories", target: HTMLElement): void {
    if (activeFilterPopover?.kind === kind) {
      activeFilterPopover = null;
      return;
    }
    activeFilterPopover = { kind, anchorEl: target };
  }

  function jumpToGroup(group: "mod" | "plugin"): void {
    const prefersReducedMotion =
      store.settings.motionMode === "reduce" ||
      (store.settings.motionMode === "system" &&
        typeof window !== "undefined" &&
        window.matchMedia?.("(prefers-reduced-motion: reduce)").matches);
    const behavior: ScrollBehavior = prefersReducedMotion ? "auto" : "smooth";
    if (group === "mod") {
      modsCollapsed = false;
      modGroupEl?.scrollIntoView({ behavior, block: "start" });
    } else {
      pluginsCollapsed = false;
      pluginGroupEl?.scrollIntoView({ behavior, block: "start" });
    }
  }

  function handleResetAll(): void {
    store.resetFilters();
  }

  const sideOptions = $derived<FilterOption[]>(
    SIDE_FACET_ORDER.map((tag) => ({
      value: tag,
      label: translateSideTag(tag, locale),
      count: store.sideCounts[tag],
    })),
  );

  const categoryOptions = $derived<FilterOption[]>(
    store.availableCategories.map((cat) => ({
      value: cat.id,
      label: cat.label,
      count: cat.count,
    })),
  );

  const loaders = $derived(store.activeServer ? getServerLoaders(store.activeServer) : []);
  const modLoaderName = $derived(
    loaders.find((l) => l.kind === "mod")?.name ?? t(locale, "export.kindMod"),
  );
  const pluginLoaderName = $derived(
    loaders.find((l) => l.kind === "plugin")?.name ?? t(locale, "export.kindPlugin"),
  );
</script>

{#snippet dataRows(rows: Row<TableColumnFeatures, ModItem>[], isPluginGroup: boolean)}
  {#each rows as row (row.id)}
    {@const mod = row.original}
    {@const names = getModDisplayNames(mod, locale)}
    {@const expanded = expandedRowIds.has(row.id)}
    {#if expanded}
      <TableDetailRow
        {mod}
        colspan={visibleColumnCount}
        selectedSides={store.sideFilters}
        selectedCategories={store.categoryFilters}
        {locale}
        {isPluginGroup}
        onToggleSide={(side) => store.toggleSideFilter(side)}
        onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
        onCollapse={() => toggleRowExpand(row.id)}
      />
    {:else}
      {@const justCollapsed = collapsedRowIds.has(row.id)}
      <tr
        onclick={(event) => handleRowClick(row.id, event)}
        class={[
          "group cursor-pointer transition-colors",
          isPluginGroup
            ? "bg-background hover:bg-violet-500/5"
            : "bg-background hover:bg-muted/50",
          justCollapsed ? (isPluginGroup ? "rowJustCollapsedPlugin" : "rowJustCollapsed") : "",
        ].join(" ")}
      >
        {#each row.getVisibleCells() as cell (cell.id)}
          {@const colId = cell.column.id}
          {@const meta = cell.column.columnDef.meta as ModColumnMeta | undefined}
          {@const compact = settings.listDensity === "compact"}
          <td
            class={[
              compact ? "h-8" : "h-10",
              "border-b border-border/80 border-r border-border/50 align-middle last:border-r-0",
              colId === "secondaryName" || colId === "version" || colId === "filename"
                ? "p-0"
                : colId === "name"
                  ? "px-2.5 py-0"
                  : compact
                    ? "px-2.5 py-1"
                    : "px-2.5 py-2",
              meta?.align === "center" ? "text-center" : "text-left",
            ].join(" ")}
          >
            {#if colId === "name"}
              <div class="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  data-row-toggle={row.id}
                  onclick={() => toggleRowExpand(row.id)}
                  aria-expanded={false}
                  aria-label={names.primary}
                  class="touch-target-compact inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <span
                    class={["inline-flex", justCollapsed ? "rowChevronCollapse" : ""].join(" ")}
                  >
                    <ChevronRight class="size-3.5" aria-hidden="true" />
                  </span>
                </button>
                <span
                  class={[
                    "truncate text-[0.78125rem] font-medium text-foreground",
                    compact ? "py-1.5" : "py-2",
                  ].join(" ")}
                  data-tooltip={names.primary}
                  data-tooltip-overflow=""
                  data-tooltip-side="top"
                >
                  {names.primary}
                </span>
                {#if settings.showMissingZhBadge && locale === "zh-CN" && !mod.nameZh}
                  <Badge variant="muted" class="min-h-4 px-1 text-[0.625rem] font-normal">
                    {t(locale, "mod.missingZhBadge")}
                  </Badge>
                {/if}
              </div>
            {:else if colId === "secondaryName"}
              {#if names.secondary}
                <div
                  class={[
                    "truncate px-2.5 text-xs text-muted-foreground",
                    compact ? "py-1.5" : "py-2",
                  ].join(" ")}
                  data-tooltip={names.secondary}
                  data-tooltip-overflow=""
                  data-tooltip-side="top"
                >
                  {names.secondary}
                </div>
              {:else}
                <div class={compact ? "px-2.5 py-1" : "px-2.5 py-2"}>
                  <span class="text-[0.6875rem] text-muted-foreground">—</span>
                </div>
              {/if}
            {:else if colId === "version"}
              <div
                class={[
                  "truncate px-2.5 font-mono text-[0.71875rem] text-foreground",
                  compact ? "py-1.5" : "py-2.5",
                ].join(" ")}
                data-tooltip={mod.version}
                data-tooltip-overflow=""
                data-tooltip-side="top"
              >
                {mod.version}
              </div>
            {:else if colId === "side"}
              {#if isPluginGroup}
                <span class="text-[0.6875rem] text-muted-foreground">—</span>
              {:else}
                <SideBadge
                  side={mod.side}
                  activeSides={store.sideFilters}
                  {locale}
                  onToggleSide={(side) => store.toggleSideFilter(side)}
                />
              {/if}
            {:else if colId === "categories"}
              <TableCategoryPills
                categories={mod.categories}
                selectedCategories={store.categoryFilters}
                {locale}
                mode="cell"
                expanded={expandedCategoryRowIds.has(row.id)}
                onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
                onToggleExpand={() => toggleCategoryExpand(row.id)}
              />
            {:else if colId === "filename"}
              <div
                class={[
                  "truncate px-2.5 font-mono text-[0.6875rem] text-muted-foreground",
                  compact ? "py-1.5" : "py-2.5",
                ].join(" ")}
                data-tooltip={mod.filename}
                data-tooltip-overflow=""
                data-tooltip-side="top"
              >
                {mod.filename}
              </div>
            {:else if colId === "links"}
              <div
                class={settings.platformLinksVisibility === "hover"
                ? "[@media(hover:hover)]:sm:opacity-0 transition-opacity duration-150 ease-out motion-reduce:transition-none [@media(hover:hover)]:sm:group-hover:opacity-100 [@media(hover:hover)]:sm:group-focus-within:opacity-100"
                : ""}
              >
                <PlatformLinks
                  {mod}
                  {locale}
                  showSearchFallbacks={settings.showSearchFallbacks}
                  compact
                />
              </div>
            {:else}
              <FlexRender {cell} />
            {/if}
          </td>
        {/each}
      </tr>
    {/if}
  {/each}
{/snippet}

<div class="data-table-root flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
  <TableHeader
    server={store.activeServer}
    {locale}
    {allLeafColumns}
    {hiddenColumnCount}
    exportDisabled={!store.activeServer || store.filteredMods.length === 0}
    onCopyPort={() => store.copyServerPort()}
    onExport={(fmt) => {
      const displayedMods = store.isActiveHybrid
        ? [...modRows.map((r) => r.original), ...pluginRows.map((r) => r.original)]
        : modRows.map((r) => r.original);
      store.exportFiltered(fmt, displayedMods);
    }}
    onShowAllColumns={handleShowAllColumns}
  />

  <main class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <!-- Formula / Filter Toolbar Strip -->
    <div class="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-3 py-1">
      <search class="relative flex-1 min-w-[200px]">
        <Search
          class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          bind:ref={searchInputRef}
          type="search"
          bind:value={store.searchQuery}
          aria-label={t(locale, store.isActiveHybrid ? "toolbar.searchLabelHybrid" : "toolbar.searchLabel")}
          placeholder={t(locale, store.isActiveHybrid ? "toolbar.searchPlaceholderHybrid" : "toolbar.searchPlaceholder")}
          class="pl-8 pr-8"
        />
        {#if store.searchQuery}
          <button
            type="button"
            onclick={() => (store.searchQuery = "")}
            aria-label={t(locale, "toolbar.clearSearch")}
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

      {#if store.isActiveHybrid}
        <div class="flex items-center gap-1.5 sm:border-l sm:border-border sm:pl-2">
          <Button
            variant="outline"
            size="xs"
            onclick={() => jumpToGroup("mod")}
            class="min-h-7 border-sky-500/35 px-2 text-[0.6875rem] text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
          >
            <Boxes class="size-3" aria-hidden="true" />
            <span>{t(locale, "toolbar.modsJump", { count: modRows.length })}</span>
          </Button>
          <Button
            variant="outline"
            size="xs"
            onclick={() => jumpToGroup("plugin")}
            class="min-h-7 border-violet-500/35 px-2 text-[0.6875rem] text-violet-700 hover:bg-violet-500/10 dark:text-violet-300"
          >
            <Plug class="size-3" aria-hidden="true" />
            <span>{t(locale, "toolbar.pluginsJump", { count: pluginRows.length })}</span>
          </Button>
        </div>
      {/if}

      {#if store.hasActiveFilters}
        <div class="flex shrink-0 items-center border-l border-border pl-2.5">
          <Button
            variant="outline"
            size="xs"
            onclick={handleResetAll}
            class="touch-target-compact min-h-6 px-2 text-[0.6875rem]"
          >
            <RotateCcw class="size-3" aria-hidden="true" />
            <span>{t(locale, "list.resetFilters")}</span>
          </Button>
        </div>
      {/if}
    </div>

    <!-- Main Spreadsheet Grid -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      bind:this={gridScrollEl}
      role="region"
      aria-label={store.activeServer?.name ?? t(locale, "app.title")}
      tabindex="0"
      class="min-h-0 flex-1 overflow-auto bg-background"
    >
      <table class="w-full min-w-[1040px] table-fixed border-separate border-spacing-0 text-left">
        <thead bind:this={theadEl}>
          {#each headerGroups as headerGroup (headerGroup.id)}
            <tr>
              {#each headerGroup.headers as header (header.id)}
                {@const meta = header.column.columnDef.meta as ModColumnMeta | undefined}
                {@const sortDir = getSortState(header.column)}
                {@const isSortable = Boolean(meta?.storeSort || meta?.localSortable)}
                {@const filterKind = meta?.filterKind}
                {@const activeFilterCount =
                filterKind === "side"
                  ? store.sideFilters.length
                  : filterKind === "categories"
                    ? store.categoryFilters.length
                    : 0}
                {@const colLabel = meta ? t(locale, TABLE_COLUMN_LABEL_KEYS[meta.id]) : ""}
                <th
                  scope="col"
                  aria-sort={sortDir === "asc" ? "ascending" : sortDir === "desc" ? "descending" : undefined}
                  class={[
                    "sticky top-0 z-20 min-h-8 border-b border-border border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none last:border-r-0",
                    meta?.widthClass ?? "",
                  ].join(" ")}
                >
                  {#if header.column.id === "icon"}
                    <div class="min-h-8">
                      <span class="sr-only">{t(locale, "table.colIcon")}</span>
                    </div>
                  {:else}
                    <div
                      class={[
                        "flex min-h-8 items-center justify-between",
                        sortDir ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]" : "",
                      ].join(" ")}
                    >
                      {#if isSortable}
                        <button
                          type="button"
                          onclick={() => handleHeaderSort(header.column)}
                          data-tooltip={sortDir
                          ? t(locale, sortDir === "asc" ? "toolbar.sortAscHint" : "toolbar.sortDescHint")
                          : undefined}
                          data-tooltip-side="bottom"
                          class="group flex min-h-8 min-w-0 flex-1 cursor-pointer items-center justify-between gap-1 px-2.5 text-left transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-foreground/[0.06] dark:hover:bg-foreground/[0.08]"
                        >
                          <span
                            class={[
                              "truncate transition-colors duration-150 ease-out motion-reduce:transition-none",
                              sortDir
                                ? "text-foreground"
                                : "text-muted-foreground group-hover:text-foreground",
                            ].join(" ")}
                          >
                            {colLabel}
                          </span>
                          <span class="shrink-0">
                            {#if sortDir === "asc"}
                              <ArrowUp
                                class="size-3.5 text-primary transition-transform duration-150 ease-out motion-reduce:transition-none group-hover:-translate-y-0.5"
                                aria-hidden="true"
                              />
                            {:else if sortDir === "desc"}
                              <ArrowDown
                                class="size-3.5 text-primary transition-transform duration-150 ease-out motion-reduce:transition-none group-hover:translate-y-0.5"
                                aria-hidden="true"
                              />
                            {:else}
                              <ArrowUpDown
                                class="size-3 text-muted-foreground/60 transition-[color,opacity,transform] duration-150 ease-out motion-reduce:transition-none group-hover:scale-110 group-hover:text-foreground"
                                aria-hidden="true"
                              />
                            {/if}
                          </span>
                        </button>
                      {:else}
                        <div class="flex min-h-8 min-w-0 flex-1 items-center px-2.5">
                          <span class="truncate">{colLabel}</span>
                        </div>
                      {/if}

                      {#if filterKind}
                        <button
                          type="button"
                          onclick={(e) => {
                            e.stopPropagation();
                            openFilterPopover(filterKind, e.currentTarget);
                          }}
                          aria-haspopup="dialog"
                          aria-expanded={activeFilterPopover?.kind === filterKind}
                          aria-controls={activeFilterPopover?.kind === filterKind ? filterPopoverId : undefined}
                          aria-label={t(locale, "table.filterColumn", { column: colLabel })}
                          data-tooltip={t(locale, "table.filterColumn", { column: colLabel })}
                          data-tooltip-side="bottom"
                          class={[
                            "touch-target-compact flex min-h-8 min-w-7 self-stretch shrink-0 cursor-pointer items-center justify-center gap-0.5 px-2 transition-colors duration-150 ease-out motion-reduce:transition-none",
                            activeFilterCount > 0 || activeFilterPopover?.kind === filterKind
                              ? "bg-primary/15 text-primary"
                              : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-foreground/[0.08]",
                          ].join(" ")}
                        >
                          <Filter class="size-3" aria-hidden="true" />
                          {#if activeFilterCount > 0}
                            <span class="font-mono text-[0.625rem] font-semibold">
                              {activeFilterCount}
                            </span>
                          {/if}
                        </button>
                      {/if}
                    </div>
                  {/if}
                </th>
              {/each}
            </tr>
          {/each}
        </thead>

        {#if modRows.length === 0 && pluginRows.length === 0}
          <tbody>
            <tr>
              <td colspan={visibleColumnCount} class="py-20 text-center">
                <div class="mx-auto flex max-w-sm flex-col items-center gap-2.5 text-xs text-muted-foreground">
                  <p>{t(locale, store.isActiveHybrid ? "list.emptyHybrid" : "list.emptyMods")}</p>
                  <Button variant="outline" size="sm" onclick={handleResetAll}>
                    <RotateCcw class="size-3.5" aria-hidden="true" />
                    <span>{t(locale, "list.resetFilters")}</span>
                  </Button>
                </div>
              </td>
            </tr>
          </tbody>
        {:else if store.isActiveHybrid}
          {#if modRows.length > 0}
            <tbody data-group="mods">
              <TableHybridGroupRow
                bind:rowEl={modGroupEl}
                kind="mod"
                loaderName={modLoaderName}
                count={modRows.length}
                collapsed={modsCollapsed}
                colspan={visibleColumnCount}
                {theadHeight}
                {locale}
                onToggle={() => (modsCollapsed = !modsCollapsed)}
              />
              {#if !modsCollapsed}
                {@render dataRows(modRows, false)}
              {/if}
            </tbody>
          {/if}

          {#if pluginRows.length > 0}
            <tbody data-group="plugins">
              <TableHybridGroupRow
                bind:rowEl={pluginGroupEl}
                kind="plugin"
                loaderName={pluginLoaderName}
                count={pluginRows.length}
                collapsed={pluginsCollapsed}
                colspan={visibleColumnCount}
                {theadHeight}
                {locale}
                onToggle={() => (pluginsCollapsed = !pluginsCollapsed)}
              />
              {#if !pluginsCollapsed}
                {@render dataRows(pluginRows, true)}
              {/if}
            </tbody>
          {/if}
        {:else}
          <tbody>
            {@render dataRows(modRows, false)}
          </tbody>
        {/if}
      </table>
    </div>
  </main>

  <!-- Bottom Server Sheet Tabs -->
  <TableSheetTabs
    servers={store.servers}
    activeServerId={store.activeServer?.id ?? ""}
    {locale}
    hasActiveFilterView={store.paletteQuery.trim().length > 0}
    filterMatchCount={store.filterViewResults.length}
    filterTotalCount={store.filterViewPool.length}
    onSelect={(id) => store.selectServer(id)}
    onOpenFilterView={() => store.openFilterView()}
    onClearFilterView={() => store.exitFilterView(true)}
  />

  <!-- Bottom Status Bar -->
  <TableStatusBar
    server={store.activeServer}
    filteredCount={store.filteredMods.length}
    filteredModCount={store.filteredModItems.length}
    filteredPluginCount={store.filteredPluginItems.length}
    {locale}
    {onOpenSettings}
    {onOpenCommandPalette}
  />
</div>

{#if activeFilterPopover}
  {@const isSide = activeFilterPopover.kind === "side"}
  <TableHeaderFilterPopover
    id={filterPopoverId}
    anchorEl={activeFilterPopover.anchorEl}
    title={t(locale, isSide ? "table.filterSideTitle" : "table.filterCategoryTitle")}
    options={isSide ? sideOptions : categoryOptions}
    selected={isSide ? store.sideFilters : store.categoryFilters}
    {locale}
    dimZeroCount={isSide}
    onToggle={(value) => {
      if (isSide) {
        store.toggleSideFilter(value as SideTag);
      } else {
        store.toggleCategoryFilter(value);
      }
    }}
    onClear={() => {
      if (isSide) {
        store.clearSideFilters();
      } else {
        store.clearCategoryFilters();
      }
    }}
    onClose={() => (activeFilterPopover = null)}
  />
{/if}

<style>
.data-table-root :global(.font-mono.truncate) {
  line-height: 1.3;
  text-box-trim: none;
}

@media (prefers-reduced-motion: no-preference) {
  :global(:root:not([data-motion="reduce"])) .rowChevronCollapse {
    animation: rowChevronCollapse 120ms cubic-bezier(0.2, 0, 0, 1) backwards;
  }

  :global(:root:not([data-motion="reduce"])) .rowJustCollapsed {
    animation: rowSettle 160ms ease-out;
  }

  :global(:root:not([data-motion="reduce"])) .rowJustCollapsedPlugin {
    animation: rowSettlePlugin 160ms ease-out;
  }
}

:global(:root[data-motion="standard"]) .rowChevronCollapse {
  animation: rowChevronCollapse 120ms cubic-bezier(0.2, 0, 0, 1) backwards;
}

:global(:root[data-motion="standard"]) .rowJustCollapsed {
  animation: rowSettle 160ms ease-out;
}

:global(:root[data-motion="standard"]) .rowJustCollapsedPlugin {
  animation: rowSettlePlugin 160ms ease-out;
}

@keyframes rowChevronCollapse {
  from {
    transform: rotate(90deg);
  }
  to {
    transform: rotate(0deg);
  }
}

@keyframes rowSettle {
  from {
    background-color: color-mix(in oklab, var(--accent) 40%, var(--background));
  }
}

@keyframes rowSettlePlugin {
  from {
    background-color: color-mix(in oklab, rgb(139 92 246) 8%, var(--background));
  }
}
</style>
