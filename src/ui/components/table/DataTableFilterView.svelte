<script lang="ts">
  import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
  import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    ArrowUpRight,
    Check,
    ChevronRight,
    Columns3,
    Download,
    FileText,
    Filter,
    Pencil,
    RotateCcw,
    Search,
    X,
  } from "@lucide/svelte";
  import { onDestroy, tick, untrack } from "svelte";
  import { SvelteSet } from "svelte/reactivity";
  import { getModDisplayNames, getServerDisplayName, hasModLocalizedZhName } from "../../../domain/localize/names.js";
  import type { SideTag } from "../../../domain/side.js";
  import { t, tp } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { querySegmentClass, tokenizeQueryHighlight } from "../../query/highlightSegments.js";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { Input } from "../../shadcn/lib/input.js";
  import { getModDisplaySettings } from "../../shared/modDisplaySettings.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import { hidePopoverSafe, showPopoverSafe } from "../../shared/popover.js";
  import { paletteShortcutLabel } from "../../shared/shortcutLabels.js";
  import { TABLE_COLUMN_LABEL_KEYS, type TableColumnId } from "../../views/table/columns.js";
  import {
    COLLAPSED_ROW_SETTLE_MS,
    isInteractiveRowClickTarget,
    resolveRowTogglePlan,
    shouldRestoreRowToggleFocus,
  } from "../../views/table/expansion.js";
  import {
    buildCategoryFilterOptions,
    buildSideFilterOptions,
    type FilterKind,
    type FilterOption,
  } from "../../views/table/filters.js";
  import {
    nextTableFilterLocalSort,
    resolveTableFilterColumnVisibility,
    sortCrossServerTableEntries,
    TABLE_FILTER_COLUMN_IDS,
    type TableFilterLocalSort,
    type TableFilterLocalSortKey,
  } from "../../views/table/filterState.js";
  import {
    buildSettingsColumnVisibility,
    pruneChangedSettingsOverrides,
    storeSortKey,
  } from "../../views/table/state.js";
  import LoaderIcon from "../LoaderIcon.svelte";
  import ModIcon from "../ModIcon.svelte";
  import PlatformLinks from "../PlatformLinks.svelte";
  import SideBadge from "../SideBadge.svelte";
  import ExpandableIconButton from "./ExpandableIconButton.svelte";
  import ExpandableIconGroup from "./ExpandableIconGroup.svelte";
  import TableCategoryPills from "./TableCategoryPills.svelte";
  import TableDetailRow from "./TableDetailRow.svelte";
  import TableHeaderFilterPopover from "./TableHeaderFilterPopover.svelte";
  import TableSheetTabs from "./TableSheetTabs.svelte";
  import TableStatusBar from "./TableStatusBar.svelte";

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
  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());
  const isMac = isMacPlatform();
  const segments = $derived(tokenizeQueryHighlight(store.paletteQuery));
  const matchedServerCount = $derived(Object.keys(store.filterViewServerMatchCounts).length);

  const baseId = $props.id();
  const columnsMenuId = `${baseId}-cols`;
  const filterPopoverId = `${baseId}-filter`;

  let searchInputRef = $state<HTMLInputElement | null>(null);
  let gridScrollEl = $state<HTMLDivElement | null>(null);
  let columnsMenuOpen = $state(false);
  let columnsBtnEl = $state<HTMLButtonElement | null>(null);
  let columnsMenuEl = $state<HTMLDivElement | null>(null);
  let menuPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  let activeFilterPopover = $state<{ kind: FilterKind; anchorEl: HTMLElement } | null>(null);

  let localSort = $state<TableFilterLocalSort | null>(null);
  let userColumnOverrides = $state<Record<string, boolean>>({});

  const expandedRowIds = new SvelteSet<string>();
  const expandedCategoryRowIds = new SvelteSet<string>();
  const collapsedRowIds = new SvelteSet<string>();
  const collapsedTimers = new Map<string, ReturnType<typeof setTimeout>>();

  export function focusSearch(): void {
    searchInputRef?.focus();
    searchInputRef?.select();
  }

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

  const settingsColVis = $derived(buildSettingsColumnVisibility(settings));
  let prevSettingsColVis: Record<string, boolean> | null = null;
  $effect(() => {
    const current = settingsColVis;
    const nextOverrides = pruneChangedSettingsOverrides(
      prevSettingsColVis,
      current,
      untrack(() => userColumnOverrides),
    );
    if (nextOverrides !== null) {
      userColumnOverrides = nextOverrides;
    }
    prevSettingsColVis = { ...current };
  });

  const colVis = $derived(
    resolveTableFilterColumnVisibility(settings, userColumnOverrides as Partial<Record<TableColumnId, boolean>>),
  );
  const visibleColumnCount = $derived(
    1 + TABLE_FILTER_COLUMN_IDS.filter((id) => colVis[id]).length,
  );
  const hideableColumns = TABLE_FILTER_COLUMN_IDS.filter((id) => id !== "name");
  const hiddenColumnCount = $derived(hideableColumns.filter((id) => !colVis[id]).length);

  function toggleColumn(colId: TableColumnId): void {
    if (colId === "name") return;
    const nextVisible = !colVis[colId];
    const nextOverrides = { ...userColumnOverrides };
    if (nextVisible === (settingsColVis[colId] ?? true)) {
      delete nextOverrides[colId];
    } else {
      nextOverrides[colId] = nextVisible;
    }
    userColumnOverrides = nextOverrides;
  }

  function handleShowAllColumns(): void {
    const nextOverrides: Record<string, boolean> = {};
    for (const id of hideableColumns) {
      if (settingsColVis[id] === false) {
        nextOverrides[id] = true;
      }
    }
    userColumnOverrides = nextOverrides;
  }

  let prevStoreSort = "";
  $effect(() => {
    const key = storeSortKey(store.sortBy, store.sortDir);
    if (prevStoreSort !== "" && key !== prevStoreSort) {
      localSort = null;
    }
    prevStoreSort = key;
  });

  $effect(() => {
    if (!columnsMenuOpen) return;
    const anchor = columnsBtnEl;
    const pop = columnsMenuEl;
    if (!anchor || !pop) return;

    showPopoverSafe(pop);

    void tick().then(() => {
      pop.querySelector<HTMLButtonElement>("[role='menuitemcheckbox']:not([disabled])")?.focus();
    });

    const update = async () => {
      const result = await computePosition(anchor, pop, {
        placement: "bottom-end",
        strategy: "fixed",
        middleware: [offset(4), flip(), shift({ padding: 8 })],
      });
      menuPos = { x: result.x, y: result.y };
    };

    const stopAutoUpdate = autoUpdate(anchor, pop, () => {
      void update();
    });

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (pop.contains(target) || anchor.contains(target)) return;
      columnsMenuOpen = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        columnsMenuOpen = false;
        anchor.focus();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      stopAutoUpdate();
      hidePopoverSafe(pop);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });

  const sortedEntries = $derived(
    sortCrossServerTableEntries(store.filterViewResults, localSort, locale),
  );

  const hasRefinements = $derived(
    store.filterViewSearch.trim().length > 0 ||
      store.sideFilters.length > 0 ||
      store.categoryFilters.length > 0,
  );

  function toggleLocalSort(key: TableFilterLocalSortKey): void {
    localSort = nextTableFilterLocalSort(localSort, key);
  }

  function toggleStoreSort(field: "name" | "side"): void {
    localSort = null;
    store.toggleSort(field);
  }

  function getHeaderSortState(
    colId: "server" | TableColumnId,
  ): "asc" | "desc" | null {
    if (localSort) {
      return localSort.key === colId ? localSort.dir : null;
    }
    if ((colId === "name" || colId === "side") && store.sortBy === colId) {
      return store.sortDir;
    }
    return null;
  }

  function toggleRowExpand(rowKey: string): void {
    const activeEl =
      typeof document !== "undefined" ? (document.activeElement as HTMLElement | null) : null;
    const shouldRestoreFocus = shouldRestoreRowToggleFocus(activeEl, rowKey);
    const plan = resolveRowTogglePlan(expandedRowIds.has(rowKey));

    const prevTimer = collapsedTimers.get(rowKey);
    if (prevTimer) {
      clearTimeout(prevTimer);
      collapsedTimers.delete(rowKey);
    }

    if (plan.expanded) {
      collapsedRowIds.delete(rowKey);
      expandedRowIds.add(rowKey);
    } else {
      expandedRowIds.delete(rowKey);
      if (plan.collapsedAnimation) {
        collapsedRowIds.add(rowKey);
        collapsedTimers.set(
          rowKey,
          setTimeout(() => {
            collapsedRowIds.delete(rowKey);
            collapsedTimers.delete(rowKey);
          }, COLLAPSED_ROW_SETTLE_MS),
        );
      }
    }

    if (shouldRestoreFocus) {
      void tick().then(() => {
        gridScrollEl
          ?.querySelector<HTMLButtonElement>(`button[data-row-toggle="${CSS.escape(rowKey)}"]`)
          ?.focus();
      });
    }
  }

  function handleRowClick(rowKey: string, event: MouseEvent): void {
    if (isInteractiveRowClickTarget(event.target)) return;
    toggleRowExpand(rowKey);
  }

  function toggleCategoryExpand(rowKey: string): void {
    if (expandedCategoryRowIds.has(rowKey)) {
      expandedCategoryRowIds.delete(rowKey);
    } else {
      expandedCategoryRowIds.add(rowKey);
    }
  }

  function openFilterPopover(kind: FilterKind, anchorEl: HTMLElement): void {
    if (activeFilterPopover?.kind === kind) {
      activeFilterPopover = null;
      return;
    }
    activeFilterPopover = { kind, anchorEl };
  }

  const sideOptions = $derived<FilterOption[]>(buildSideFilterOptions(store.sideCounts, locale));
  const categoryOptions = $derived<FilterOption[]>(
    buildCategoryFilterOptions(store.availableCategories),
  );
  const compact = $derived(settings.listDensity === "compact");
</script>

{#snippet sortHeaderButton(colId: "server" | TableColumnId, label: string, onClick: () => void)}
  {@const sortDir = getHeaderSortState(colId)}
  <button
    type="button"
    onclick={onClick}
    data-tooltip={sortDir
    ? t(locale, sortDir === "asc" ? "toolbar.sortAscHint" : "toolbar.sortDescHint")
    : undefined}
    data-tooltip-side="bottom"
    class="group flex min-h-8 min-w-0 flex-1 cursor-pointer items-center justify-between gap-1 px-2.5 text-left transition-colors duration-150 ease-out motion-reduce:transition-none hover:bg-foreground/[0.06] dark:hover:bg-foreground/[0.08]"
  >
    <span
      class={[
        "truncate transition-colors duration-150 ease-out motion-reduce:transition-none",
        sortDir ? "text-foreground" : "text-muted-foreground group-hover:text-foreground",
      ].join(" ")}
    >
      {label}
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
{/snippet}

<div class="data-table-root flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
  <header
    data-companion-surface="ledge"
    class="flex min-h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/60 px-3 py-1"
  >
    <div class="flex min-w-0 items-center gap-2.5">
      <div class="flex shrink-0 items-center font-semibold text-foreground">
        <span class="text-xs tracking-tight">{t(locale, "app.title")}</span>
      </div>
      <span class="h-4 w-px shrink-0 bg-border"></span>
      <div class="flex min-w-0 items-center gap-1.5">
        <h1 class="truncate text-xs font-semibold text-foreground">
          {t(locale, "filterView.title")}
        </h1>
        <Badge variant="secondary" class="font-mono text-[0.625rem] tabular-nums">
          {tp(locale, "filterView.serversCount", matchedServerCount)}
        </Badge>
      </div>
    </div>

    <div class="flex shrink-0 items-center gap-2">
      <ExpandableIconGroup class="shrink-0 gap-2">
        <ExpandableIconButton
          label={t(locale, "export.textButton")}
          disabled={sortedEntries.length === 0}
          size="sm"
          onclick={() => store.exportFiltered("text")}
        >
          <Download class="size-3.5" aria-hidden="true" />
        </ExpandableIconButton>

        <ExpandableIconButton
          label={t(locale, "export.markdownButton")}
          disabled={sortedEntries.length === 0}
          size="sm"
          onclick={() => store.exportFiltered("markdown")}
        >
          <FileText class="size-3.5" aria-hidden="true" />
        </ExpandableIconButton>
      </ExpandableIconGroup>

      <div>
        <Button
          bind:ref={columnsBtnEl}
          variant={hiddenColumnCount > 0 || columnsMenuOpen ? "secondary" : "outline"}
          size="xs"
          onclick={() => (columnsMenuOpen = !columnsMenuOpen)}
          aria-haspopup="menu"
          aria-expanded={columnsMenuOpen}
          aria-controls={columnsMenuOpen ? columnsMenuId : undefined}
          class="touch-target-compact min-h-7 px-2.5 text-xs"
        >
          <Columns3 class="size-3.5" aria-hidden="true" />
          <span>{t(locale, "table.columnsButton")}</span>
          {#if hiddenColumnCount > 0}
            <span class="font-mono text-[0.6875rem] tabular-nums">
              {TABLE_FILTER_COLUMN_IDS.length - hiddenColumnCount}/{TABLE_FILTER_COLUMN_IDS.length}
            </span>
          {/if}
        </Button>

        {#if columnsMenuOpen}
          <div
            id={columnsMenuId}
            bind:this={columnsMenuEl}
            popover="manual"
            role="menu"
            aria-label={t(locale, "table.showColumnsTitle")}
            style:left={`${menuPos.x}px`}
            style:top={`${menuPos.y}px`}
            class="fixed inset-auto m-0 z-50 w-48 rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-md"
          >
            <div class="flex items-center justify-between border-b border-border px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
              <span>{t(locale, "table.showColumnsTitle")}</span>
              {#if hiddenColumnCount > 0}
                <button
                  type="button"
                  onclick={handleShowAllColumns}
                  class="cursor-pointer font-medium text-primary hover:underline"
                >
                  {t(locale, "table.showAllColumns")}
                </button>
              {/if}
            </div>
            <div class="py-1">
              {#each TABLE_FILTER_COLUMN_IDS as colId (colId)}
                {@const visible = colVis[colId]}
                {@const canHide = colId !== "name"}
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={visible}
                  disabled={!canHide}
                  onclick={() => toggleColumn(colId)}
                  class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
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
                    <span>{t(locale, TABLE_COLUMN_LABEL_KEYS[colId])}</span>
                  </span>
                </button>
              {/each}
            </div>
          </div>
        {/if}
      </div>
    </div>
  </header>

  <main class="flex min-h-0 flex-1 flex-col overflow-hidden">
    <!-- Spreadsheet Formula Bar (fx) -->
    <div
      data-companion-surface="ledge"
      class="flex shrink-0 items-center gap-2 border-b border-border bg-background px-3 py-1.5"
    >
      <span
        aria-hidden="true"
        class="inline-flex h-6 w-8 shrink-0 items-center justify-center rounded border border-border bg-muted font-mono text-[0.6875rem] italic font-semibold text-primary"
      >
        fx
      </span>
      <div class="flex min-w-0 flex-1 items-center gap-1.5 rounded border border-input bg-muted/25 px-2.5 py-1 transition-colors hover:border-ring/60">
        <button
          type="button"
          onclick={() => onOpenCommandPalette?.()}
          onpointerenter={onPrefetchCommandPalette}
          onfocus={onPrefetchCommandPalette}
          aria-label={t(locale, "filterView.editQuery")}
          class="touch-target flex min-w-0 flex-1 cursor-pointer items-center gap-2 rounded text-left"
        >
          {#if store.paletteQuery.trim().length > 0}
            <span
              data-tooltip={store.paletteQuery}
              data-tooltip-overflow=""
              data-tooltip-side="bottom"
              class="min-w-0 flex-1 truncate font-mono font-mono-multiline text-xs text-foreground"
            >
              {#each segments as segment, index (index)}<span class={querySegmentClass(segment)}>{
                  segment.text
                }</span>{/each}
            </span>
          {:else}
            <span class="min-w-0 flex-1 truncate text-xs text-muted-foreground">
              {t(locale, "filterView.noQuery")}
            </span>
          {/if}
          <kbd
            aria-hidden="true"
            class="hidden shrink-0 items-center rounded border bg-background px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground sm:inline-flex [@media(pointer:coarse)]:hidden"
          >
            {paletteShortcutLabel(isMac)}
          </kbd>
        </button>

        <button
          type="button"
          onclick={() => store.exitFilterView(true)}
          aria-label={t(locale, "filterView.clear")}
          data-tooltip={t(locale, "filterView.clear")}
          data-tooltip-side="bottom"
          class="touch-target-compact inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <X class="size-3.5" aria-hidden="true" />
        </button>
      </div>
    </div>

    <!-- Search Toolbar -->
    <div
      data-companion-surface="ledge"
      class="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-3 py-1"
    >
      <search class="relative min-w-[200px] flex-1">
        <Search
          class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
        <Input
          bind:ref={searchInputRef}
          type="search"
          bind:value={store.filterViewSearch}
          aria-label={t(locale, "filterView.searchPlaceholder")}
          placeholder={t(locale, "filterView.searchPlaceholder")}
          class="pl-8 pr-8"
        />
        {#if store.filterViewSearch}
          <button
            type="button"
            onclick={() => (store.filterViewSearch = "")}
            aria-label={t(locale, "toolbar.clearSearch")}
            class="touch-target-compact absolute right-1 top-1/2 -translate-y-1/2 inline-flex min-h-6 min-w-6 cursor-pointer items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground"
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

      {#if hasRefinements}
        <div class="flex shrink-0 items-center border-l border-border pl-2.5">
          <Button
            variant="outline"
            size="xs"
            onclick={() => store.resetFilters()}
            class="touch-target-compact min-h-6 px-2 text-[0.6875rem]"
          >
            <RotateCcw class="size-3" aria-hidden="true" />
            <span>{t(locale, "list.resetFilters")}</span>
          </Button>
        </div>
      {/if}
    </div>

    <!-- Main Cross-Server Spreadsheet Grid -->
    <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
    <div
      bind:this={gridScrollEl}
      data-companion-scroll=""
      role="region"
      aria-label={t(locale, "filterView.title")}
      tabindex="0"
      class="min-h-0 flex-1 overflow-auto bg-background"
    >
      <table class="w-full min-w-[1140px] table-fixed border-separate border-spacing-0 text-left">
        <thead>
          <tr>
            <th
              scope="col"
              aria-sort={getHeaderSortState("server") === "asc"
              ? "ascending"
              : getHeaderSortState("server") === "desc"
                ? "descending"
                : undefined}
              class="sticky top-0 left-0 z-30 min-h-8 w-[180px] border-b border-r border-border bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
            >
              <div
                class={[
                  "flex min-h-8 items-center justify-between",
                  getHeaderSortState("server") ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]" : "",
                ].join(" ")}
              >
                {@render sortHeaderButton("server", t(locale, "filterView.exportColServer"), () =>
                  toggleLocalSort("server"),
                )}
              </div>
            </th>

            {#if colVis.icon}
              <th
                scope="col"
                class="sticky top-0 z-20 min-h-8 w-[44px] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold backdrop-blur-sm select-none"
              >
                <div class="min-h-8">
                  <span class="sr-only">{t(locale, "table.colIcon")}</span>
                </div>
              </th>
            {/if}

            <th
              scope="col"
              aria-sort={getHeaderSortState("name") === "asc"
              ? "ascending"
              : getHeaderSortState("name") === "desc"
                ? "descending"
                : undefined}
              class="sticky top-0 z-20 min-h-8 w-[18%] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
            >
              <div
                class={[
                  "flex min-h-8 items-center justify-between",
                  getHeaderSortState("name") ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]" : "",
                ].join(" ")}
              >
                {@render sortHeaderButton("name", t(locale, "table.colName"), () =>
                  toggleStoreSort("name"),
                )}
              </div>
            </th>

            {#if colVis.secondaryName}
              <th
                scope="col"
                aria-sort={getHeaderSortState("secondaryName") === "asc"
                ? "ascending"
                : getHeaderSortState("secondaryName") === "desc"
                  ? "descending"
                  : undefined}
                class="sticky top-0 z-20 min-h-8 w-[15%] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
              >
                <div
                  class={[
                    "flex min-h-8 items-center justify-between",
                    getHeaderSortState("secondaryName")
                      ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]"
                      : "",
                  ].join(" ")}
                >
                  {@render sortHeaderButton(
                    "secondaryName",
                    t(locale, "table.colSecondaryName"),
                    () => toggleLocalSort("secondaryName"),
                  )}
                </div>
              </th>
            {/if}

            {#if colVis.version}
              <th
                scope="col"
                aria-sort={getHeaderSortState("version") === "asc"
                ? "ascending"
                : getHeaderSortState("version") === "desc"
                  ? "descending"
                  : undefined}
                class="sticky top-0 z-20 min-h-8 w-[10%] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
              >
                <div
                  class={[
                    "flex min-h-8 items-center justify-between",
                    getHeaderSortState("version")
                      ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]"
                      : "",
                  ].join(" ")}
                >
                  {@render sortHeaderButton("version", t(locale, "table.colVersion"), () =>
                    toggleLocalSort("version"),
                  )}
                </div>
              </th>
            {/if}

            {#if colVis.side}
              <th
                scope="col"
                aria-sort={getHeaderSortState("side") === "asc"
                ? "ascending"
                : getHeaderSortState("side") === "desc"
                  ? "descending"
                  : undefined}
                class="sticky top-0 z-20 min-h-8 w-[176px] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
              >
                <div
                  class={[
                    "flex min-h-8 items-center justify-between",
                    getHeaderSortState("side") ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]" : "",
                  ].join(" ")}
                >
                  {@render sortHeaderButton("side", t(locale, "table.colSide"), () =>
                    toggleStoreSort("side"),
                  )}
                  <button
                    type="button"
                    onclick={(e) => {
                      e.stopPropagation();
                      openFilterPopover("side", e.currentTarget);
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={activeFilterPopover?.kind === "side"}
                    aria-controls={activeFilterPopover?.kind === "side" ? filterPopoverId : undefined}
                    aria-label={t(locale, "table.filterColumn", {
                      column: t(locale, "table.colSide"),
                    })}
                    data-tooltip={t(locale, "table.filterColumn", {
                      column: t(locale, "table.colSide"),
                    })}
                    data-tooltip-side="bottom"
                    class={[
                      "touch-target-compact flex min-h-8 min-w-7 self-stretch shrink-0 cursor-pointer items-center justify-center gap-0.5 px-2 transition-colors duration-150 ease-out motion-reduce:transition-none",
                      store.sideFilters.length > 0 || activeFilterPopover?.kind === "side"
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-foreground/[0.08]",
                    ].join(" ")}
                  >
                    <Filter class="size-3" aria-hidden="true" />
                    {#if store.sideFilters.length > 0}
                      <span class="font-mono text-[0.625rem] font-semibold">
                        {store.sideFilters.length}
                      </span>
                    {/if}
                  </button>
                </div>
              </th>
            {/if}

            {#if colVis.categories}
              <th
                scope="col"
                aria-sort={getHeaderSortState("categories") === "asc"
                ? "ascending"
                : getHeaderSortState("categories") === "desc"
                  ? "descending"
                  : undefined}
                class="sticky top-0 z-20 min-h-8 w-[224px] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
              >
                <div
                  class={[
                    "flex min-h-8 items-center justify-between",
                    getHeaderSortState("categories")
                      ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]"
                      : "",
                  ].join(" ")}
                >
                  {@render sortHeaderButton("categories", t(locale, "table.colCategories"), () =>
                    toggleLocalSort("categories"),
                  )}
                  <button
                    type="button"
                    onclick={(e) => {
                      e.stopPropagation();
                      openFilterPopover("categories", e.currentTarget);
                    }}
                    aria-haspopup="dialog"
                    aria-expanded={activeFilterPopover?.kind === "categories"}
                    aria-controls={activeFilterPopover?.kind === "categories"
                    ? filterPopoverId
                    : undefined}
                    aria-label={t(locale, "table.filterColumn", {
                      column: t(locale, "table.colCategories"),
                    })}
                    data-tooltip={t(locale, "table.filterColumn", {
                      column: t(locale, "table.colCategories"),
                    })}
                    data-tooltip-side="bottom"
                    class={[
                      "touch-target-compact flex min-h-8 min-w-7 self-stretch shrink-0 cursor-pointer items-center justify-center gap-0.5 px-2 transition-colors duration-150 ease-out motion-reduce:transition-none",
                      store.categoryFilters.length > 0 || activeFilterPopover?.kind === "categories"
                        ? "bg-primary/15 text-primary"
                        : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-foreground/[0.08]",
                    ].join(" ")}
                  >
                    <Filter class="size-3" aria-hidden="true" />
                    {#if store.categoryFilters.length > 0}
                      <span class="font-mono text-[0.625rem] font-semibold">
                        {store.categoryFilters.length}
                      </span>
                    {/if}
                  </button>
                </div>
              </th>
            {/if}

            {#if colVis.filename}
              <th
                scope="col"
                aria-sort={getHeaderSortState("filename") === "asc"
                ? "ascending"
                : getHeaderSortState("filename") === "desc"
                  ? "descending"
                  : undefined}
                class="sticky top-0 z-20 min-h-8 w-[14%] border-b border-r border-border/60 bg-muted/95 p-0 text-xs font-semibold text-foreground backdrop-blur-sm select-none"
              >
                <div
                  class={[
                    "flex min-h-8 items-center justify-between",
                    getHeaderSortState("filename")
                      ? "bg-foreground/[0.08] dark:bg-foreground/[0.11]"
                      : "",
                  ].join(" ")}
                >
                  {@render sortHeaderButton("filename", t(locale, "table.colFilename"), () =>
                    toggleLocalSort("filename"),
                  )}
                </div>
              </th>
            {/if}

            {#if colVis.links}
              <th
                scope="col"
                class="sticky top-0 z-20 min-h-8 w-[124px] border-b border-border/60 bg-muted/95 p-0 text-xs font-semibold text-muted-foreground backdrop-blur-sm select-none"
              >
                <div class="flex min-h-8 items-center px-2.5">
                  <span class="truncate">{t(locale, "table.colLinks")}</span>
                </div>
              </th>
            {/if}
          </tr>
        </thead>

        <tbody>
          {#if sortedEntries.length === 0}
            <tr>
              <td colspan={visibleColumnCount} class="py-20 text-center">
                <div class="mx-auto flex max-w-sm flex-col items-center gap-2.5 text-xs text-muted-foreground">
                  <p class="font-medium text-foreground">{t(locale, "filterView.emptyTitle")}</p>
                  <p>{t(locale, "filterView.emptyHint")}</p>
                  <div class="mt-1 flex flex-wrap items-center justify-center gap-2">
                    <Button variant="outline" size="sm" onclick={() => store.resetFilters()}>
                      <RotateCcw class="size-3.5" aria-hidden="true" />
                      <span>{t(locale, "list.resetFilters")}</span>
                    </Button>
                    {#if onOpenCommandPalette}
                      <Button variant="secondary" size="sm" onclick={onOpenCommandPalette}>
                        <Pencil class="size-3.5" aria-hidden="true" />
                        <span>{t(locale, "filterView.editQuery")}</span>
                      </Button>
                    {/if}
                  </div>
                </div>
              </td>
            </tr>
          {:else}
            {#each sortedEntries as entry (entry.key)}
              {@const mod = entry.mod}
              {@const names = getModDisplayNames(mod, locale)}
              {@const isPlugin = mod.kind === "plugin"}
              {@const expanded = expandedRowIds.has(entry.key)}
              {#if expanded}
                <TableDetailRow
                  {mod}
                  colspan={visibleColumnCount}
                  selectedSides={store.sideFilters}
                  selectedCategories={store.categoryFilters}
                  {locale}
                  isPluginGroup={isPlugin}
                  rowToggleId={entry.key}
                  server={entry.server}
                  onSelectServer={(id) => store.selectServer(id)}
                  onToggleSide={(s) => store.toggleSideFilter(s)}
                  onToggleCategory={(c) => store.toggleCategoryFilter(c)}
                  onCollapse={() => toggleRowExpand(entry.key)}
                />
              {:else}
                {@const justCollapsed = collapsedRowIds.has(entry.key)}
                <tr
                  data-companion-surface="row"
                  onclick={(event) => handleRowClick(entry.key, event)}
                  class={[
                    "cursor-pointer transition-colors",
                    isPlugin
                      ? "bg-background hover:bg-violet-500/5"
                      : "bg-background hover:bg-muted/50",
                    justCollapsed
                      ? isPlugin
                        ? "rowJustCollapsedPlugin"
                        : "rowJustCollapsed"
                      : "",
                  ].join(" ")}
                >
                  <td
                    class={[
                      compact ? "h-8" : "h-10",
                      "sticky left-0 z-10 border-b border-r border-border/80 bg-background px-2 align-middle",
                    ].join(" ")}
                  >
                    <button
                      type="button"
                      onclick={() => store.selectServer(entry.server.id)}
                      class="group flex w-full min-w-0 cursor-pointer items-center justify-between gap-1 rounded px-1 py-0.5 text-left transition-colors hover:bg-accent"
                    >
                      <span class="flex min-w-0 items-center gap-1.5">
                        <LoaderIcon name={entry.server.loader} size="xs" />
                        <span
                          class="truncate text-[0.6875rem] font-medium text-foreground"
                          data-tooltip={getServerDisplayName(entry.server, locale)}
                          data-tooltip-overflow=""
                          data-tooltip-side="top"
                        >
                          {getServerDisplayName(entry.server, locale)}
                        </span>
                      </span>
                      <ArrowUpRight
                        class="size-3 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100"
                        aria-hidden="true"
                      />
                    </button>
                  </td>

                  {#if colVis.icon}
                    <td
                      class={[
                        compact ? "h-8 px-2.5 py-1" : "h-10 px-2.5 py-2",
                        "border-b border-border/80 border-r border-border/50 text-center align-middle",
                      ].join(" ")}
                    >
                      <ModIcon iconUrl={mod.iconUrl} name={names.primary} size="sm" />
                    </td>
                  {/if}

                  <td
                    class={[
                      compact ? "h-8" : "h-10",
                      "border-b border-border/80 border-r border-border/50 px-2.5 py-0 align-middle",
                    ].join(" ")}
                  >
                    <div class="flex min-w-0 items-center gap-1.5">
                      <button
                        type="button"
                        data-row-toggle={entry.key}
                        onclick={() => toggleRowExpand(entry.key)}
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
                      {#if settings.showMissingZhBadge && locale === "zh-CN" && !hasModLocalizedZhName(mod)}
                        <Badge variant="muted" class="min-h-4 px-1 text-[0.625rem] font-normal">
                          {t(locale, "mod.missingZhBadge")}
                        </Badge>
                      {/if}
                    </div>
                  </td>

                  {#if colVis.secondaryName}
                    <td
                      class={[
                        compact ? "h-8" : "h-10",
                        "border-b border-border/80 border-r border-border/50 p-0 align-middle",
                      ].join(" ")}
                    >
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
                    </td>
                  {/if}

                  {#if colVis.version}
                    <td
                      class={[
                        compact ? "h-8" : "h-10",
                        "border-b border-border/80 border-r border-border/50 p-0 align-middle",
                      ].join(" ")}
                    >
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
                    </td>
                  {/if}

                  {#if colVis.side}
                    <td
                      class={[
                        compact ? "h-8 px-2.5 py-1" : "h-10 px-2.5 py-2",
                        "border-b border-border/80 border-r border-border/50 align-middle",
                      ].join(" ")}
                    >
                      {#if isPlugin}
                        <span class="text-[0.6875rem] text-muted-foreground">—</span>
                      {:else}
                        <SideBadge
                          side={mod.side}
                          activeSides={store.sideFilters}
                          {locale}
                          onToggleSide={(s) => store.toggleSideFilter(s)}
                        />
                      {/if}
                    </td>
                  {/if}

                  {#if colVis.categories}
                    <td
                      class={[
                        compact ? "h-8 px-2.5 py-1" : "h-10 px-2.5 py-2",
                        "border-b border-border/80 border-r border-border/50 align-middle",
                      ].join(" ")}
                    >
                      <TableCategoryPills
                        categories={mod.categories}
                        selectedCategories={store.categoryFilters}
                        {locale}
                        mode="cell"
                        expanded={expandedCategoryRowIds.has(entry.key)}
                        onToggleCategory={(c) => store.toggleCategoryFilter(c)}
                        onToggleExpand={() => toggleCategoryExpand(entry.key)}
                      />
                    </td>
                  {/if}

                  {#if colVis.filename}
                    <td
                      class={[
                        compact ? "h-8" : "h-10",
                        "border-b border-border/80 border-r border-border/50 p-0 align-middle",
                      ].join(" ")}
                    >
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
                    </td>
                  {/if}

                  {#if colVis.links}
                    <td
                      class={[
                        compact ? "h-8 px-2.5 py-1" : "h-10 px-2.5 py-2",
                        "border-b border-border/80 align-middle",
                      ].join(" ")}
                    >
                      <PlatformLinks
                        {mod}
                        {locale}
                        showSearchFallbacks={settings.showSearchFallbacks}
                        compact
                      />
                    </td>
                  {/if}
                </tr>
              {/if}
            {/each}
          {/if}
        </tbody>
      </table>
    </div>
  </main>

  <TableSheetTabs
    servers={store.servers}
    activeServerId={store.activeServer?.id ?? ""}
    {locale}
    hasActiveFilterView={true}
    filterViewActive={true}
    filterMatchCount={store.filterViewResults.length}
    filterTotalCount={store.filterViewPool.length}
    onSelect={(id) => store.selectServer(id)}
    onOpenFilterView={() => store.openFilterView()}
    {onPrefetchFilterView}
    onClearFilterView={() => store.exitFilterView(true)}
  />

  <TableStatusBar
    server={store.activeServer}
    filteredCount={sortedEntries.length}
    filteredModCount={0}
    filteredPluginCount={0}
    {locale}
    filterMode={true}
    filterTotalCount={store.filterViewPool.length}
    {matchedServerCount}
    {onOpenSettings}
    {onOpenCommandPalette}
    {onPrefetchSettings}
    {onPrefetchCommandPalette}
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
