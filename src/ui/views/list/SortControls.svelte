<script lang="ts">
  import { ArrowDown, ArrowUp, ArrowUpDown } from "@lucide/svelte";
  import type { Locale } from "../../../i18n/locale.js";
  import { SORT_FIELD_ORDER, type SortDir, type SortField } from "../../../domain/ordering.js";
  import { t } from "../../../i18n/messages.js";
  import { Button } from "../../shadcn/lib/button.js";

  let {
    sortBy,
    sortDir,
    locale,
    onToggleSort,
  }: {
    sortBy: SortField;
    sortDir: SortDir;
    locale: Locale;
    onToggleSort: (field: SortField) => void;
  } = $props();

  const sortDirectionTip = $derived(
    sortDir === "asc" ? t(locale, "toolbar.sortAscHint") : t(locale, "toolbar.sortDescHint"),
  );
</script>

{#each SORT_FIELD_ORDER as field (field)}
  <Button
    variant={sortBy === field ? "secondary" : "outline"}
    size="sm"
    aria-pressed={sortBy === field}
    onclick={() => onToggleSort(field)}
    data-tooltip={sortBy === field ? sortDirectionTip : undefined}
    data-tooltip-side={sortBy === field ? "bottom" : undefined}
    class="gap-1 px-1.5 text-[0.6875rem] sm:gap-1.5 sm:px-2.5 sm:text-xs"
  >
    {#if sortBy === field}
      {#if sortDir === "asc"}
        <ArrowUp class="size-3 sm:size-3.5" aria-hidden="true" />
      {:else}
        <ArrowDown class="size-3 sm:size-3.5" aria-hidden="true" />
      {/if}
    {:else}
      <ArrowUpDown class="size-3 sm:size-3.5" aria-hidden="true" />
    {/if}
    <span>{t(locale, field === "name" ? "toolbar.sortName" : "toolbar.sortSide")}</span>
  </Button>
{/each}
