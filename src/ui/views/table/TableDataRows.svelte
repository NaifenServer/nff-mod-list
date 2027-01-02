<script lang="ts">
  import { ChevronRight } from "@lucide/svelte";
  import { FlexRender, type Row } from "@tanstack/svelte-table";
  import type { ModItem } from "../../../domain/shared/catalogSchema.js";
  import type { Locale } from "../../../i18n/locale.js";
  import { getModDisplayNames } from "../../../i18n/catalog.js";
  import type { SideTag } from "../../../domain/shared/side.js";
  import { t } from "../../../i18n/messages.js";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { shouldShowMissingZhBadge } from "../../shared/catalogPresentation.js";
  import { getModDisplaySettings } from "../../settings/modDisplaySettings.js";
  import type {
    ModColumnMeta,
    TableColumnFeatures,
  } from "./columns.js";
  import PlatformLinks from "../../components/PlatformLinks.svelte";
  import SideBadge from "../../components/SideBadge.svelte";
  import TableCategoryPills from "./TableCategoryPills.svelte";
  import TableDetailRow from "./TableDetailRow.svelte";

  let {
    rows,
    isPluginGroup,
    locale,
    selectedSides,
    selectedCategories,
    visibleColumnCount,
    maxCategoryPills = 2,
    expandedRowIds,
    collapsedRowIds,
    expandedCategoryRowIds,
    onToggleSide,
    onToggleCategory,
    onToggleRow,
    onRowClick,
    onToggleCategoryExpand,
  }: {
    rows: readonly Row<TableColumnFeatures, ModItem>[];
    isPluginGroup: boolean;
    locale: Locale;
    selectedSides: readonly SideTag[];
    selectedCategories: readonly string[];
    visibleColumnCount: number;
    maxCategoryPills?: number;
    expandedRowIds: ReadonlySet<string>;
    collapsedRowIds: ReadonlySet<string>;
    expandedCategoryRowIds: ReadonlySet<string>;
    onToggleSide: (side: SideTag) => void;
    onToggleCategory: (category: string) => void;
    onToggleRow: (rowId: string) => void;
    onRowClick: (rowId: string, event: MouseEvent) => void;
    onToggleCategoryExpand: (rowId: string) => void;
  } = $props();

  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());
</script>

{#each rows as row (row.id)}
  {const mod = $derived(row.original)}
  {const names = $derived(getModDisplayNames(mod, locale))}
  {const expanded = $derived(expandedRowIds.has(row.id))}
  {#if expanded}
    <TableDetailRow
      {mod}
      colspan={visibleColumnCount}
      {selectedSides}
      {selectedCategories}
      {locale}
      {isPluginGroup}
      {onToggleSide}
      {onToggleCategory}
      onCollapse={() => onToggleRow(row.id)}
    />
  {:else}
    {const justCollapsed = $derived(collapsedRowIds.has(row.id))}
    <tr
      data-companion-surface="row"
      onclick={(event) => onRowClick(row.id, event)}
      class={[
        "cursor-pointer transition-colors",
        isPluginGroup
          ? "bg-background hover:bg-violet-500/5"
          : "bg-background hover:bg-muted/50",
        justCollapsed ? (isPluginGroup ? "rowJustCollapsedPlugin" : "rowJustCollapsed") : "",
      ].join(" ")}
    >
      {#each row.getVisibleCells() as cell (cell.id)}
        {const colId = $derived(cell.column.id)}
        {const meta = $derived(cell.column.columnDef.meta as ModColumnMeta | undefined)}
        {const compact = $derived(settings.listDensity === "compact")}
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
                onclick={() => onToggleRow(row.id)}
                aria-expanded={false}
                aria-label={names.primary}
                class="touch-target-compact inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-muted-foreground hover:bg-accent hover:text-foreground select-none"
              >
                <span class={["inline-flex", justCollapsed ? "rowChevronCollapse" : ""].join(" ")}>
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
              {#if shouldShowMissingZhBadge(mod, locale, settings.showMissingZhBadge)}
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
                <span class="text-[0.6875rem] text-muted-foreground select-none">—</span>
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
              <span class="text-[0.6875rem] text-muted-foreground select-none">—</span>
            {:else}
              <SideBadge
                side={mod.side}
                activeSides={selectedSides}
                {locale}
                onToggleSide={(side) => onToggleSide(side)}
              />
            {/if}
          {:else if colId === "categories"}
            <TableCategoryPills
              categories={mod.categories}
              selectedCategories={selectedCategories}
              {locale}
              mode="cell"
              maxVisible={maxCategoryPills}
              expanded={expandedCategoryRowIds.has(row.id)}
              onToggleCategory={(cat) => onToggleCategory(cat)}
              onToggleExpand={() => onToggleCategoryExpand(row.id)}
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
            <PlatformLinks
              {mod}
              {locale}
              showSearchFallbacks={settings.showSearchFallbacks}
              compact
            />
          {:else}
            <FlexRender {cell} />
          {/if}
        </td>
      {/each}
    </tr>
  {/if}
{/each}

<style>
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
