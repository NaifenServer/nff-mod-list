<script lang="ts">
  import { RotateCcw } from "@lucide/svelte";
  import {
    createTable,
    type Row,
  } from "@tanstack/svelte-table";
  import { onDestroy } from "svelte";
  import type { ModItem } from "../../../domain/catalogSchema.js";
  import { getServerDisplayName } from "../../../domain/localize/catalog.js";
  import type { SideTag } from "../../../domain/side.js";
  import { getServerLoaders } from "../../../domain/serverConfig.js";
  import { t } from "../../../i18n/messages.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { resolveLoaderNames } from "../../shared/catalogPresentation.js";
  import { getModDisplaySettings } from "../../shared/modDisplaySettings.js";
  import { resolveScrollBehavior } from "../../shared/motionPolicy.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    buildCategoryFilterOptions,
    buildSideFilterOptions,
    collectDisplayedMods,
    createDataTableController,
    type FilterKind,
    type FilterOption,
  } from "../../views/table/controller.svelte.js";
  import {
    computeTableColumnWidths,
    MIN_TABLE_WIDTH,
  } from "../../views/table/columnSizing.js";
  import {
    createTableColumns,
    type TableColumnFeatures,
    type TableColumnId,
    tableColumnFeatures,
  } from "../../views/table/columns.js";
  import DataTableFilterView from "./DataTableFilterView.svelte";
  import TableDataRows from "./TableDataRows.svelte";
  import TableGridHeader from "./TableGridHeader.svelte";
  import TableHeader from "./TableHeader.svelte";
  import TableHeaderFilterPopover from "./TableHeaderFilterPopover.svelte";
  import TableHybridGroupRow from "./TableHybridGroupRow.svelte";
  import TableSheetTabs from "./TableSheetTabs.svelte";
  import TableStatusBar from "./TableStatusBar.svelte";
  import TableToolbar from "./TableToolbar.svelte";

  let {
    store,
    onOpenSettings,
    onOpenCommandPalette,
    onPrefetchSettings,
    onPrefetchCommandPalette,
    onPrefetchFilterView,
  }: {
    store: CatalogStore;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
    onPrefetchSettings?: () => void;
    onPrefetchCommandPalette?: () => void;
    onPrefetchFilterView?: () => void;
  } = $props();

  const locale = $derived(store.locale);
  const columns = createTableColumns(() => locale);
  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());

  let searchInputRef = $state<HTMLInputElement | null>(null);
  let filterHostRef = $state<{ focusSearch: () => void } | null>(null);

  export function focusSearch(): void {
    if (store.activeMode === "filter") {
      filterHostRef?.focusSearch();
      return;
    }
    searchInputRef?.focus();
    searchInputRef?.select();
  }

  let gridScrollEl = $state<HTMLDivElement | null>(null);
  let gridWidth = $state(MIN_TABLE_WIDTH);
  let theadEl = $state<HTMLTableSectionElement | null>(null);
  let theadHeight = $state(33);
  let modGroupEl = $state<HTMLTableRowElement | null>(null);
  let pluginGroupEl = $state<HTMLTableRowElement | null>(null);

  const tableController = createDataTableController({
    getSettings,
    getStoreSort: () => ({ sortBy: store.sortBy, sortDir: store.sortDir }),
    onStoreSort: (field) => store.toggleSort(field),
    getScrollContainer: () => gridScrollEl,
  });

  $effect(() => {
    tableController.columnVisibility.reconcileSettings();
  });

  $effect(() => {
    tableController.syncStoreSort();
  });

  function handleShowAllColumns(): void {
    tableController.columnVisibility.showAll(
      allLeafColumns.filter((col) => col.getCanHide()).map((col) => col.id),
    );
  }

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
          return tableController.localSorting;
        },
        get columnVisibility() {
          return tableController.columnVisibility.effectiveVisibility;
        },
      },
      onSortingChange: tableController.setLocalSorting,
      onColumnVisibilityChange: tableController.columnVisibility.applyUpdater,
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

  let modsCollapsed = $state(false);
  let pluginsCollapsed = $state(false);
  let lastServerId = "";

  const displayedMods = $derived(collectDisplayedMods(store.isActiveHybrid, modRows, pluginRows));
  const visibleColumnIds = $derived(
    modTable.getVisibleLeafColumns().map((col) => col.id as TableColumnId),
  );
  const columnSizing = $derived(
    computeTableColumnWidths({
      visibleColumnIds,
      mods: displayedMods,
      locale,
      showMissingZhBadge: settings.showMissingZhBadge,
      containerWidth: gridWidth,
    }),
  );

  const filterPopoverId = $props.id();
  let activeFilterPopover = $state<{
    kind: FilterKind;
    anchorEl: HTMLElement;
  } | null>(null);

  onDestroy(() => {
    tableController.expansion.destroy();
  });

  $effect(() => {
    const el = gridScrollEl;
    if (!el) return;
    const measure = () => {
      gridWidth = Math.max(0, el.clientWidth);
    };
    measure();
    if (typeof ResizeObserver === "undefined") return;
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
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
      tableController.expansion.reset();
      modsCollapsed = false;
      pluginsCollapsed = false;
      activeFilterPopover = null;
      gridScrollEl?.scrollTo({ top: 0 });
    }
  });

  function openFilterPopover(kind: FilterKind, target: HTMLElement): void {
    if (activeFilterPopover?.kind === kind) {
      activeFilterPopover = null;
      return;
    }
    activeFilterPopover = { kind, anchorEl: target };
  }

  function jumpToGroup(group: "mod" | "plugin"): void {
    const behavior = resolveScrollBehavior({ motionMode: store.settings.motionMode });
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
    buildSideFilterOptions(store.sideCounts, locale),
  );

  const categoryOptions = $derived<FilterOption[]>(
    buildCategoryFilterOptions(store.availableCategories),
  );

  const loaders = $derived(store.activeServer ? getServerLoaders(store.activeServer) : []);
  const loaderNames = $derived(resolveLoaderNames(loaders, locale));
</script>

{#snippet dataRows(rows: readonly Row<TableColumnFeatures, ModItem>[], isPluginGroup: boolean)}
  <TableDataRows
    {rows}
    {isPluginGroup}
    {locale}
    selectedSides={store.sideFilters}
    selectedCategories={store.categoryFilters}
    onToggleSide={(side) => store.toggleSideFilter(side)}
    onToggleCategory={(category) => store.toggleCategoryFilter(category)}
    {visibleColumnCount}
    maxCategoryPills={columnSizing.maxVisibleCategoryPills}
    expandedRowIds={tableController.expansion.expandedRowIds}
    collapsedRowIds={tableController.expansion.collapsedRowIds}
    expandedCategoryRowIds={tableController.expansion.expandedCategoryRowIds}
    onToggleRow={tableController.expansion.toggleRow}
    onRowClick={tableController.expansion.handleRowClick}
    onToggleCategoryExpand={tableController.expansion.toggleCategory}
  />
{/snippet}

{#if store.activeMode === "filter"}
  <DataTableFilterView
    bind:this={filterHostRef}
    {store}
    {onOpenSettings}
    {onOpenCommandPalette}
    {onPrefetchSettings}
    {onPrefetchCommandPalette}
    {onPrefetchFilterView}
  />
{:else}
  <div class="data-table-root flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
    <TableHeader
      server={store.activeServer}
      {locale}
      {allLeafColumns}
      {hiddenColumnCount}
      exportDisabled={!store.activeServer || store.filteredMods.length === 0}
      onCopyPort={() => store.copyServerPort()}
      onExport={(fmt) => {
        store.exportFiltered(fmt, displayedMods);
      }}
      onShowAllColumns={handleShowAllColumns}
      {onOpenSettings}
      {onOpenCommandPalette}
      {onPrefetchSettings}
      {onPrefetchCommandPalette}
    />

    <main class="flex min-h-0 flex-1 flex-col overflow-hidden">
      <TableToolbar
        {store}
        {locale}
        modCount={modRows.length}
        pluginCount={pluginRows.length}
        bind:searchInputRef={searchInputRef}
        onJumpToGroup={jumpToGroup}
        onResetAll={handleResetAll}
      />

      <!-- Main Spreadsheet Grid -->
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <div
        bind:this={gridScrollEl}
        data-companion-scroll=""
        role="region"
        aria-label={store.activeServer
        ? getServerDisplayName(store.activeServer, locale)
        : t(locale, "app.title")}
        tabindex="0"
        class="relative min-h-0 flex-1 overflow-auto bg-background"
      >
        <table
          style:width={`${columnSizing.totalWidth}px`}
          class="table-fixed border-separate border-spacing-0 text-left"
        >
          <colgroup>
            {#each visibleColumnIds as colId (colId)}
              <col style:width={`${columnSizing.widths[colId]}px`} />
            {/each}
          </colgroup>
          <TableGridHeader
            bind:theadEl={theadEl}
            {headerGroups}
            {locale}
            sideFilters={store.sideFilters}
            categoryFilters={store.categoryFilters}
            activeFilterKind={activeFilterPopover?.kind ?? null}
            {filterPopoverId}
            getSortState={tableController.getColumnSortState}
            onSort={tableController.handleHeaderSort}
            onOpenFilter={openFilterPopover}
          />

          {#if modRows.length === 0 && pluginRows.length === 0}
            <tbody>
              <tr>
                <td colspan={visibleColumnCount} class="py-20 text-center select-none">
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
                  loaderName={loaderNames.mod}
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
                  loaderName={loaderNames.plugin}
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
      {onPrefetchFilterView}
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
      {onPrefetchSettings}
      {onPrefetchCommandPalette}
    />
  </div>

  {#if activeFilterPopover}
    {const isSide = $derived(activeFilterPopover.kind === "side")}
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
{/if}

<style>
.data-table-root :global(.font-mono.truncate) {
  line-height: 1.3;
  text-box-trim: none;
}
</style>
