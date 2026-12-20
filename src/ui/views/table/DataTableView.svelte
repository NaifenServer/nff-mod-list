<script lang="ts">
  import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Boxes,
    Check,
    ChevronDown,
    ChevronRight,
    Columns3,
    Copy,
    Download,
    FileText,
    Filter,
    Plug,
    RotateCcw,
    Search,
    X,
  } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import {
    type Column,
    type ColumnVisibilityState,
    createTable,
    createTableState,
    FlexRender,
    type Row,
    type SortingState,
  } from "@tanstack/svelte-table";
  import { getModDisplayNames, getServerLoaders } from "../../../domain/catalog.js";
  import {
    type Locale,
    type ModItem,
    SIDE_FACET_ORDER,
    type SideTag,
  } from "../../../domain/schema.js";
  import { t, translateCategory, translateSideTag } from "../../../i18n/index.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { getModDisplaySettings } from "../../shared/modDisplaySettings.js";
  import { hasLoaderIcon } from "../../shared/brandIcons.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import SideBadge from "../../components/SideBadge.svelte";
  import { Badge, badgeVariants } from "../../shadcn/badge/index.js";
  import { Button } from "../../shadcn/button/index.js";
  import { Input } from "../../shadcn/input/index.js";
  import {
    createLedgerColumns,
    type LedgerFeatures,
    ledgerFeatures,
    type ModColumnMeta,
    TABLE_COLUMN_LABEL_KEYS,
  } from "./columns.js";
  import ExpandableIconButton from "./ExpandableIconButton.svelte";
  import ExpandableIconGroup from "./ExpandableIconGroup.svelte";
  import TableCellLinks from "./TableCellLinks.svelte";
  import TableDetailRow from "./TableDetailRow.svelte";
  import TableHeaderFilterPopover, { type FilterOption } from "./TableHeaderFilterPopover.svelte";
  import TableSheetTabs from "./TableSheetTabs.svelte";
  import TableStatusBar from "./TableStatusBar.svelte";

  let {
    store,
    locale,
    onOpenSettings,
    onOpenCommandPalette,
  }: {
    store: CatalogStore;
    locale: Locale;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
  } = $props();

  const columns = createLedgerColumns(() => locale);
  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());

  let searchInputRef = $state<HTMLInputElement | null>(null);

  export function focusSearch(): void {
    searchInputRef?.focus();
    searchInputRef?.select();
  }

  const [localSorting, setLocalSorting] = createTableState<SortingState>([]);
  const [columnVisibility, setColumnVisibility] = createTableState<ColumnVisibilityState>({});

  const modData = $derived(
    store.isActiveHybrid ? store.filteredModItems : store.filteredMods,
  );
  const pluginData = $derived(
    store.isActiveHybrid ? store.filteredPluginItems : ([] as ModItem[]),
  );

  const modTable = createTable({
    features: ledgerFeatures,
    columns,
    get data() {
      return modData;
    },
    getRowId: (row) => row.id,
    state: {
      get sorting() {
        return localSorting();
      },
      get columnVisibility() {
        return columnVisibility();
      },
    },
    onSortingChange: setLocalSorting,
    onColumnVisibilityChange: setColumnVisibility,
  });

  const pluginTable = createTable({
    features: ledgerFeatures,
    columns,
    get data() {
      return pluginData;
    },
    getRowId: (row) => row.id,
    state: {
      get sorting() {
        return localSorting();
      },
      get columnVisibility() {
        return columnVisibility();
      },
    },
    onSortingChange: setLocalSorting,
    onColumnVisibilityChange: setColumnVisibility,
  });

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

  let columnsMenuOpen = $state(false);
  let columnsBtnEl = $state<HTMLButtonElement | null>(null);
  let columnsMenuEl = $state<HTMLDivElement | null>(null);

  let activeFilterPopover = $state<{
    kind: "side" | "categories";
    anchorEl: HTMLElement;
  } | null>(null);

  let portCopied = $state(false);
  let portCopyTimer: ReturnType<typeof setTimeout> | undefined;

  function clearPortCopyTimer(): void {
    if (portCopyTimer) {
      clearTimeout(portCopyTimer);
      portCopyTimer = undefined;
    }
  }

  async function handleCopyPort(): Promise<void> {
    const ok = await store.copyServerPort();
    if (!ok) return;
    clearPortCopyTimer();
    portCopied = true;
    portCopyTimer = setTimeout(() => {
      portCopied = false;
      portCopyTimer = undefined;
    }, 2000);
  }

  function clearCollapsedState(): void {
    for (const timer of collapsedTimers.values()) {
      clearTimeout(timer);
    }
    collapsedTimers.clear();
    collapsedRowIds.clear();
  }

  onDestroy(() => {
    clearPortCopyTimer();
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
      clearPortCopyTimer();
      portCopied = false;
      gridScrollEl?.scrollTo({ top: 0 });
    }
  });

  $effect(() => {
    if (!columnsMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (columnsMenuEl?.contains(target) || columnsBtnEl?.contains(target)) return;
      columnsMenuOpen = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") columnsMenuOpen = false;
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });

  function toggleRowExpand(rowId: string): void {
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

  function handleHeaderSort(column: Column<LedgerFeatures, ModItem, unknown>): void {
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

  function getSortState(column: Column<LedgerFeatures, ModItem, unknown>): "asc" | "desc" | null {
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
    if (group === "mod") {
      modsCollapsed = false;
      modGroupEl?.scrollIntoView({ behavior: "smooth", block: "start" });
    } else {
      pluginsCollapsed = false;
      pluginGroupEl?.scrollIntoView({ behavior: "smooth", block: "start" });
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

  const hasActiveFilters = $derived(
    store.searchQuery.trim().length > 0 ||
      store.sideFilters.length > 0 ||
      store.categoryFilters.length > 0,
  );

  const loaders = $derived(store.activeServer ? getServerLoaders(store.activeServer) : []);
  const modLoaderName = $derived(
    loaders.find((l) => l.kind === "mod")?.name ?? t(locale, "export.kindMod"),
  );
  const pluginLoaderName = $derived(
    loaders.find((l) => l.kind === "plugin")?.name ?? t(locale, "export.kindPlugin"),
  );
</script>

{#snippet dataRows(rows: Row<LedgerFeatures, ModItem>[], isPluginGroup: boolean)}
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
        showSearchFallbacks={settings.showSearchFallbacks}
        showMissingZhBadge={settings.showMissingZhBadge}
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
          "cursor-pointer transition-colors",
          isPluginGroup
            ? "bg-background hover:bg-violet-500/5"
            : "bg-background hover:bg-muted/50",
          justCollapsed ? (isPluginGroup ? "rowJustCollapsedPlugin" : "rowJustCollapsed") : "",
        ].join(" ")}
      >
        {#each row.getVisibleCells() as cell (cell.id)}
          {@const colId = cell.column.id}
          {@const meta = cell.column.columnDef.meta as ModColumnMeta | undefined}
          <td
            class={[
              "h-9 border-b border-border/80 border-r border-border/50 align-middle last:border-r-0",
              colId === "secondaryName" || colId === "version" || colId === "filename"
                ? "p-0"
                : colId === "name"
                  ? "px-2.5 py-0"
                  : "px-2.5 py-1.5",
              meta?.align === "center" ? "text-center" : "text-left",
            ].join(" ")}
          >
            {#if colId === "name"}
              <div class="flex min-w-0 items-center gap-1.5">
                <button
                  type="button"
                  onclick={() => toggleRowExpand(row.id)}
                  aria-expanded={false}
                  aria-label={names.primary}
                  class="inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground"
                >
                  <span
                    class={["inline-flex", justCollapsed ? "rowChevronCollapse" : ""].join(" ")}
                  >
                    <ChevronRight class="size-3.5" aria-hidden="true" />
                  </span>
                </button>
                <span
                  class="truncate py-2 text-[0.78125rem] font-medium text-foreground"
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
                  class="truncate px-2.5 py-2 text-xs text-muted-foreground"
                  data-tooltip={names.secondary}
                  data-tooltip-overflow=""
                  data-tooltip-side="top"
                >
                  {names.secondary}
                </div>
              {:else}
                <div class="px-2.5 py-1.5">
                  <span class="text-[0.6875rem] text-muted-foreground">—</span>
                </div>
              {/if}
            {:else if colId === "version"}
              <div
                class="truncate px-2.5 py-2.5 font-mono text-[0.71875rem] text-foreground"
                data-tooltip={mod.version}
                data-tooltip-overflow=""
                data-tooltip-side="top"
              >
                {mod.version}
              </div>
            {:else if colId === "side"}
              <SideBadge
                side={mod.side}
                activeSides={store.sideFilters}
                {locale}
                onToggleSide={(side) => store.toggleSideFilter(side)}
              />
            {:else if colId === "categories"}
              {#if mod.categories.length === 0}
                <span class="text-[0.6875rem] text-muted-foreground">—</span>
              {:else if expandedCategoryRowIds.has(row.id)}
                <div class="flex flex-wrap items-center gap-1 py-0.5">
                  {#each mod.categories as cat (cat)}
                    {@const active = store.categoryFilters.includes(cat)}
                    <button
                      type="button"
                      onclick={() => store.toggleCategoryFilter(cat)}
                      aria-pressed={active}
                      class={[
                        badgeVariants({ variant: active ? "default" : "secondary" }),
                        "max-w-full truncate cursor-pointer font-normal",
                      ].join(" ")}
                    >
                      <span class="truncate">{translateCategory(cat, locale)}</span>
                    </button>
                  {/each}
                  <button
                    type="button"
                    onclick={() => toggleCategoryExpand(row.id)}
                    aria-expanded="true"
                    aria-label={t(locale, "table.colCategories")}
                    class={[
                      badgeVariants({ variant: "outline" }),
                      "shrink-0 cursor-pointer px-1.5 font-mono text-[0.625rem] font-normal text-muted-foreground",
                    ].join(" ")}
                  >
                    −
                  </button>
                </div>
              {:else}
                <div class="flex min-w-0 items-center gap-1 overflow-hidden">
                  {#each mod.categories.slice(0, 2) as cat (cat)}
                    {@const active = store.categoryFilters.includes(cat)}
                    <button
                      type="button"
                      onclick={() => store.toggleCategoryFilter(cat)}
                      aria-pressed={active}
                      class={[
                        badgeVariants({ variant: active ? "default" : "secondary" }),
                        "max-w-[82px] truncate cursor-pointer font-normal",
                      ].join(" ")}
                    >
                      <span class="truncate">{translateCategory(cat, locale)}</span>
                    </button>
                  {/each}
                  {#if mod.categories.length > 2}
                    <button
                      type="button"
                      onclick={() => toggleCategoryExpand(row.id)}
                      aria-expanded="false"
                      data-tooltip={mod.categories.slice(2).map((c) => translateCategory(c, locale)).join(" / ")}
                      data-tooltip-side="top"
                      class={[
                        badgeVariants({ variant: "outline" }),
                        "shrink-0 cursor-pointer px-1.5 font-mono text-[0.625rem] font-normal text-muted-foreground",
                      ].join(" ")}
                    >
                      +{mod.categories.length - 2}
                    </button>
                  {/if}
                </div>
              {/if}
            {:else if colId === "filename"}
              <div
                class="truncate px-2.5 py-2.5 font-mono text-[0.6875rem] text-muted-foreground"
                data-tooltip={mod.filename}
                data-tooltip-overflow=""
                data-tooltip-side="top"
              >
                {mod.filename}
              </div>
            {:else if colId === "links"}
              <TableCellLinks {mod} {locale} showSearchFallbacks={settings.showSearchFallbacks} />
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
  <!-- Top Workbook Header -->
  <header class="flex min-h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/60 px-3 py-1">
    <div class="flex min-w-0 items-center gap-2.5">
      <div class="flex shrink-0 items-center font-semibold text-foreground">
        <span class="text-xs tracking-tight">{t(locale, "app.title")}</span>
      </div>

      {#if store.activeServer}
        <span class="h-4 w-px shrink-0 bg-border"></span>
        <div class="flex min-w-0 items-center gap-1.5">
          <h1 class="truncate text-xs font-semibold text-foreground">
            {store.activeServer.name}
          </h1>
          {#each loaders as loader (`${loader.kind}:${loader.name}`)}
            <Badge variant="secondary" class="hidden sm:inline-flex">
              <LoaderIcon name={loader.name} size="xs" />
              {loader.name}
            </Badge>
          {/each}
          <Badge variant="outline" class="hidden font-mono text-muted-foreground md:inline-flex">
            MC {store.activeServer.mcVersion}
          </Badge>
        </div>
      {/if}
    </div>

    <!-- Port Copy, Exports + Column Visibility Menu -->
    <div class="flex shrink-0 items-center gap-2">
      {#if store.activeServer?.port != null}
        <div class="hidden items-center gap-1 whitespace-nowrap sm:flex">
          <span class="text-[0.6875rem] text-muted-foreground">{
            t(locale, "header.portLabel")
          }</span>
          <Button
            variant="outline"
            size="xs"
            onclick={() => void handleCopyPort()}
            aria-label={t(locale, "header.copyPortAria", { port: store.activeServer.port })}
            data-tooltip={portCopied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
            data-tooltip-side="bottom"
            class="min-h-7 px-2 font-mono text-xs"
          >
            <span>{store.activeServer.port}</span>
            {#if portCopied}
              <Check class="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {:else}
              <Copy class="size-3 text-muted-foreground" aria-hidden="true" />
            {/if}
          </Button>
        </div>
      {/if}

      <ExpandableIconGroup class="shrink-0 gap-2">
        <ExpandableIconButton
          label={t(locale, "export.textButton")}
          disabled={!store.activeServer || store.filteredMods.length === 0}
          size="sm"
          onclick={() => store.exportFiltered("text")}
        >
          <Download class="size-3.5" aria-hidden="true" />
        </ExpandableIconButton>

        <ExpandableIconButton
          label={t(locale, "export.markdownButton")}
          disabled={!store.activeServer || store.filteredMods.length === 0}
          size="sm"
          onclick={() => store.exportFiltered("markdown")}
        >
          <FileText class="size-3.5" aria-hidden="true" />
        </ExpandableIconButton>
      </ExpandableIconGroup>

      <div class="relative">
        <Button
          bind:ref={columnsBtnEl}
          variant={hiddenColumnCount > 0 || columnsMenuOpen ? "secondary" : "outline"}
          size="xs"
          onclick={() => (columnsMenuOpen = !columnsMenuOpen)}
          aria-expanded={columnsMenuOpen}
          class="min-h-7 px-2.5 text-xs"
        >
          <Columns3 class="size-3.5" aria-hidden="true" />
          <span>{t(locale, "table.columnsButton")}</span>
          {#if hiddenColumnCount > 0}
            <span class="font-mono text-[0.6875rem]">
              {allLeafColumns.length - hiddenColumnCount}/{allLeafColumns.length}
            </span>
          {/if}
        </Button>

        {#if columnsMenuOpen}
          <div
            bind:this={columnsMenuEl}
            role="menu"
            class="absolute right-0 top-[calc(100%+4px)] z-50 w-48 rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-md"
          >
            <div class="flex items-center justify-between border-b border-border px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
              <span>{t(locale, "table.showColumnsTitle")}</span>
              {#if hiddenColumnCount > 0}
                <button
                  type="button"
                  onclick={() => setColumnVisibility({})}
                  class="cursor-pointer font-medium text-primary hover:underline"
                >
                  {t(locale, "table.showAllColumns")}
                </button>
              {/if}
            </div>
            <div class="py-1">
              {#each allLeafColumns as col (col.id)}
                {@const meta = col.columnDef.meta as ModColumnMeta | undefined}
                {@const visible = col.getIsVisible()}
                {@const canHide = col.getCanHide()}
                <button
                  type="button"
                  disabled={!canHide}
                  onclick={() => col.toggleVisibility()}
                  class="flex min-h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
                >
                  <span class="flex items-center gap-2">
                    <span
                      aria-hidden="true"
                      class={[
                        "flex size-3.5 items-center justify-center rounded-[3px] border",
                        visible
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background",
                      ].join(" ")}
                    >
                      {#if visible}
                        <Check class="size-2.5 stroke-[3]" />
                      {/if}
                    </span>
                    <span>{meta ? t(locale, TABLE_COLUMN_LABEL_KEYS[meta.id]) : col.id}</span>
                  </span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </header>

  <!-- Formula / Filter Toolbar Strip -->
  <div class="flex min-h-10 shrink-0 items-center justify-between gap-2 border-b border-border bg-background px-3 py-1">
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
      <div class="hidden items-center gap-1.5 border-l border-border pl-2 sm:flex">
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

    {#if hasActiveFilters}
      <div class="flex shrink-0 items-center border-l border-border pl-2.5">
        <Button
          variant="outline"
          size="xs"
          onclick={handleResetAll}
          class="min-h-6 px-2 text-[0.6875rem]"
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
                        aria-label={t(locale, "table.filterColumn", { column: colLabel })}
                        data-tooltip={t(locale, "table.filterColumn", { column: colLabel })}
                        data-tooltip-side="bottom"
                        class={[
                          "flex min-h-8 min-w-7 self-stretch shrink-0 cursor-pointer items-center justify-center gap-0.5 px-2 transition-colors duration-150 ease-out motion-reduce:transition-none",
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
            <tr bind:this={modGroupEl} style={`scroll-margin-top: ${theadHeight}px;`}>
              <td
                colspan={visibleColumnCount}
                style={`top: ${theadHeight}px;`}
                class="sticky z-10 p-0"
              >
                <button
                  type="button"
                  aria-expanded={!modsCollapsed}
                  onclick={() => (modsCollapsed = !modsCollapsed)}
                  class="flex w-full flex-wrap items-center justify-between gap-2 border-b border-sky-500/20 bg-sky-500/[0.08] px-4 py-2.5 text-left backdrop-blur cursor-pointer hover:bg-sky-500/[0.12]"
                >
                  <span class="flex items-center gap-2">
                    {#if modsCollapsed}
                      <ChevronRight
                        class="size-4 text-sky-600 dark:text-sky-300"
                        aria-hidden="true"
                      />
                    {:else}
                      <ChevronDown
                        class="size-4 text-sky-600 dark:text-sky-300"
                        aria-hidden="true"
                      />
                    {/if}
                    <span
                      class="inline-flex size-5 items-center justify-center rounded bg-sky-500/20 text-sky-700 dark:text-sky-300"
                    >
                      {#if hasLoaderIcon(modLoaderName)}
                        <LoaderIcon name={modLoaderName} size="md" />
                      {:else}
                        <Boxes class="size-3.5" aria-hidden="true" />
                      {/if}
                    </span>
                    <span class="text-xs font-semibold text-sky-950 dark:text-sky-100">
                      {t(locale, "list.modsSection", { loader: modLoaderName })}
                    </span>
                    <Badge
                      variant="outline"
                      class="border-sky-500/35 bg-sky-500/10 font-mono text-[0.625rem] text-sky-700 hover:border-sky-500/70 dark:text-sky-300 dark:hover:border-sky-400/75"
                    >
                      {modRows.length}
                    </Badge>
                  </span>
                </button>
              </td>
            </tr>
            {#if !modsCollapsed}
              {@render dataRows(modRows, false)}
            {/if}
          </tbody>
        {/if}

        {#if pluginRows.length > 0}
          <tbody data-group="plugins">
            <tr bind:this={pluginGroupEl} style={`scroll-margin-top: ${theadHeight}px;`}>
              <td
                colspan={visibleColumnCount}
                style={`top: ${theadHeight}px;`}
                class="sticky z-10 p-0"
              >
                <button
                  type="button"
                  aria-expanded={!pluginsCollapsed}
                  onclick={() => (pluginsCollapsed = !pluginsCollapsed)}
                  class="flex w-full flex-wrap items-center justify-between gap-2 border-b border-violet-500/20 bg-violet-500/[0.08] px-4 py-2.5 text-left backdrop-blur cursor-pointer hover:bg-violet-500/[0.12]"
                >
                  <span class="flex items-center gap-2">
                    {#if pluginsCollapsed}
                      <ChevronRight
                        class="size-4 text-violet-600 dark:text-violet-300"
                        aria-hidden="true"
                      />
                    {:else}
                      <ChevronDown
                        class="size-4 text-violet-600 dark:text-violet-300"
                        aria-hidden="true"
                      />
                    {/if}
                    <span
                      class="inline-flex size-5 items-center justify-center rounded bg-violet-500/20 text-violet-700 dark:text-violet-300"
                    >
                      {#if hasLoaderIcon(pluginLoaderName)}
                        <LoaderIcon name={pluginLoaderName} size="md" />
                      {:else}
                        <Plug class="size-3.5" aria-hidden="true" />
                      {/if}
                    </span>
                    <span class="text-xs font-semibold text-violet-950 dark:text-violet-100">
                      {t(locale, "list.pluginsSection", { loader: pluginLoaderName })}
                    </span>
                    <Badge
                      variant="outline"
                      class="border-violet-500/35 bg-violet-500/10 font-mono text-[0.625rem] text-violet-700 hover:border-violet-500/70 dark:text-violet-300 dark:hover:border-violet-400/75"
                    >
                      {pluginRows.length}
                    </Badge>
                  </span>
                  <span class="text-[0.6875rem] text-violet-700/90 dark:text-violet-300/90">
                    {t(locale, "list.serverOnlyNote")}
                  </span>
                </button>
              </td>
            </tr>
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

  <!-- Bottom Server Sheet Tabs -->
  <TableSheetTabs
    servers={store.servers}
    activeServerId={store.activeServer?.id ?? ""}
    {locale}
    onSelect={(id) => store.selectServer(id)}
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
    anchorEl={activeFilterPopover.anchorEl}
    title={t(locale, isSide ? "table.filterSideTitle" : "table.filterCategoryTitle")}
    options={isSide ? sideOptions : categoryOptions}
    selected={isSide ? store.sideFilters : store.categoryFilters}
    {locale}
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
