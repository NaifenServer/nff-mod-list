<script lang="ts">
  import type { Locale } from "../../../domain/locale.js";
  import type { ThemeMode } from "../../../domain/appearance.js";
  import { t } from "../../../i18n/messages.js";
  import type {
    ActiveVariantRing,
    PaletteItem,
    PaletteModelResult,
  } from "../../commandPalette/types.js";
  import PaletteResultRow from "./PaletteResultRow.svelte";
  import PaletteVariantRing from "./PaletteVariantRing.svelte";

  interface Props {
    model: PaletteModelResult;
    locale: Locale;
    theme: ThemeMode;
    activeVariants: ActiveVariantRing | null;
    showVariantRing: boolean;
    variantItems: PaletteItem[];
    enabledItemCount: number;
    selectedItemId: string | undefined;
    compactMeanings: boolean;
    listEl?: HTMLDivElement | null;
    variantGridEl?: HTMLDivElement | null;
    onPointerMove: (event: PointerEvent, item: PaletteItem) => void;
    onExecute: (item: PaletteItem) => void;
  }

  let {
    model,
    locale,
    theme,
    activeVariants,
    showVariantRing,
    variantItems,
    enabledItemCount,
    selectedItemId,
    compactMeanings,
    listEl = $bindable<HTMLDivElement | null>(null),
    variantGridEl = $bindable<HTMLDivElement | null>(null),
    onPointerMove,
    onExecute,
  }: Props = $props();
</script>

<!-- Results Listbox -->
<div
  bind:this={listEl}
  id="command-palette-listbox"
  role="listbox"
  aria-label={t(locale, "palette.title")}
  class="min-h-0 max-h-[400px] overflow-y-auto overscroll-contain p-1.5 select-none"
>
  {#if enabledItemCount === 0 && model.items.length === 0}
    <div class="commandPaletteEmpty py-10 text-center text-xs text-muted-foreground">
      {t(locale, "palette.empty")}
    </div>
  {:else}
    {#if showVariantRing && activeVariants}
      <PaletteVariantRing
        {locale}
        {activeVariants}
        {variantItems}
        {selectedItemId}
        {compactMeanings}
        bind:variantGridEl={variantGridEl}
        {onPointerMove}
        {onExecute}
      />
    {/if}

    {#each model.groups as group, groupIdx (group.id)}
      {#if showVariantRing && group.id === "query-apply"}
        <!-- Query Variants ring replaces the duplicate Apply Query row -->
      {:else}
        {#if groupIdx > 0 || (showVariantRing && group.id !== "query-apply")}
          <div class="my-1.5 h-px bg-border" aria-hidden="true"></div>
        {/if}
        <div role="group" aria-labelledby={`cmd-group-${group.id}`}>
          <div
            id={`cmd-group-${group.id}`}
            class="px-2.5 py-1.5 text-[0.6875rem] font-medium text-muted-foreground"
          >
            {group.heading}
          </div>
          <div class="space-y-0.5">
            {#each group.items as item (item.id)}
              <PaletteResultRow
                {item}
                {theme}
                selected={selectedItemId === item.id}
                {onPointerMove}
                {onExecute}
              />
            {/each}
          </div>
        </div>
      {/if}
    {/each}
  {/if}
</div>
