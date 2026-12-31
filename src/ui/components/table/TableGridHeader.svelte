<script lang="ts">
  import { ArrowDown, ArrowUp, ArrowUpDown, Filter } from "@lucide/svelte";
  import type { HeaderGroup } from "@tanstack/svelte-table";
  import type { ModItem } from "../../../domain/catalogSchema.js";
  import type { Locale } from "../../../domain/locale.js";
  import type { SideTag } from "../../../domain/side.js";
  import { t } from "../../../i18n/messages.js";
  import {
    type ModColumnMeta,
    TABLE_COLUMN_LABEL_KEYS,
    type TableColumnFeatures,
  } from "../../views/table/columns.js";
  import {
    type FilterKind,
    getActiveFilterCount,
  } from "../../views/table/filters.js";
  import type { TableColumn, TableSortState } from "../../views/table/state.js";

  let {
    headerGroups,
    locale,
    sideFilters,
    categoryFilters,
    activeFilterKind,
    filterPopoverId,
    theadEl = $bindable(null),
    getSortState,
    onSort,
    onOpenFilter,
  }: {
    headerGroups: readonly HeaderGroup<TableColumnFeatures, ModItem>[];
    locale: Locale;
    sideFilters: readonly SideTag[];
    categoryFilters: readonly string[];
    activeFilterKind: FilterKind | null;
    filterPopoverId: string;
    theadEl?: HTMLTableSectionElement | null;
    getSortState: (column: TableColumn) => TableSortState;
    onSort: (column: TableColumn) => void;
    onOpenFilter: (kind: FilterKind, anchor: HTMLElement) => void;
  } = $props();
</script>

<thead bind:this={theadEl}>
  {#each headerGroups as headerGroup (headerGroup.id)}
    <tr>
      {#each headerGroup.headers as header (header.id)}
        {@const meta = header.column.columnDef.meta as ModColumnMeta | undefined}
        {@const sortDir = getSortState(header.column)}
        {@const isSortable = Boolean(meta?.storeSort || meta?.localSortable)}
        {@const filterKind = meta?.filterKind}
        {@const activeFilterCount =
        getActiveFilterCount(filterKind, sideFilters, categoryFilters)}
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
                  onclick={() => onSort(header.column)}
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
                  <span class="truncate text-muted-foreground">{colLabel}</span>
                </div>
              {/if}

              {#if filterKind}
                <button
                  type="button"
                  onclick={(e) => {
                    e.stopPropagation();
                    onOpenFilter(filterKind, e.currentTarget);
                  }}
                  aria-haspopup="dialog"
                  aria-expanded={activeFilterKind === filterKind}
                  aria-controls={activeFilterKind === filterKind ? filterPopoverId : undefined}
                  aria-label={t(locale, "table.filterColumn", { column: colLabel })}
                  data-tooltip={t(locale, "table.filterColumn", { column: colLabel })}
                  data-tooltip-side="bottom"
                  class={[
                    "touch-target-compact flex min-h-8 min-w-7 self-stretch shrink-0 cursor-pointer items-center justify-center gap-0.5 px-2 transition-colors duration-150 ease-out motion-reduce:transition-none",
                    activeFilterCount > 0 || activeFilterKind === filterKind
                      ? "bg-primary/15 text-primary"
                      : "text-muted-foreground hover:bg-foreground/[0.06] hover:text-foreground dark:hover:bg-foreground/[0.08]",
                  ].join(" ")}
                >
                  <Filter class="size-3" aria-hidden="true" />
                  {#if activeFilterCount > 0}
                    <span class="font-mono font-mono-trim text-[0.625rem] font-semibold">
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
