<script lang="ts">
  import { Terminal, X } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import { paletteShortcutLabel } from "../../shared/shortcutLabels.js";
  import { querySegmentClass, tokenizeQueryHighlight } from "../../query/highlightSegments.js";

  let {
    query,
    locale,
    onEdit,
    onPrefetchEdit,
    onClear,
    minecraft = false,
  }: {
    query: string;
    locale: Locale;
    onEdit: () => void;
    onPrefetchEdit?: () => void;
    onClear?: () => void;
    minecraft?: boolean;
  } = $props();

  const segments = $derived(tokenizeQueryHighlight(query));
  const isMac = isMacPlatform();
</script>

<div
  class={minecraft
  ? "mc-fv-query-row select-none"
  : "flex min-w-0 items-center gap-1.5 rounded-lg border bg-muted/40 px-3 py-1.5 transition-colors hover:border-ring/50 select-none"}
>
  <button
    type="button"
    onclick={onEdit}
    onpointerenter={onPrefetchEdit}
    onfocus={onPrefetchEdit}
    aria-label={t(locale, "filterView.editQuery")}
    class={minecraft
    ? "mc-fv-query-bar"
    : "touch-target flex min-w-0 flex-1 items-center gap-2 rounded text-left cursor-pointer"}
  >
    {#if minecraft}
      <span class="mc-fv-query-prompt" aria-hidden="true">&gt;</span>
    {:else}
      <Terminal class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    {/if}
    {#if query.trim().length > 0}
      <span
        data-tooltip={query}
        data-tooltip-overflow=""
        data-tooltip-side="bottom"
        class={minecraft
        ? "mc-fv-query-text font-mono font-mono-multiline"
        : "min-w-0 flex-1 truncate py-0.5 font-mono font-mono-multiline text-xs text-foreground"}
      >
        {#each segments as segment, index (index)}<span class={querySegmentClass(segment)}>{
            segment.text
          }</span>{/each}
      </span>
    {:else}
      <span
        class={minecraft
        ? "mc-fv-query-text mc-fv-query-empty"
        : "min-w-0 flex-1 truncate py-0.5 text-xs text-muted-foreground"}
      >
        {t(locale, "filterView.noQuery")}
      </span>
    {/if}
    <kbd
      aria-hidden="true"
      class={minecraft
      ? "mc-kbd-hint mc-fv-query-kbd"
      : "hidden sm:inline-flex [@media(pointer:coarse)]:hidden shrink-0 items-center rounded border bg-background px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-muted-foreground"}
    >
      {paletteShortcutLabel(isMac)}
    </kbd>
  </button>

  {#if onClear}
    <button
      type="button"
      onclick={onClear}
      aria-label={t(locale, "filterView.clear")}
      data-tooltip={t(locale, "filterView.clear")}
      data-tooltip-side="bottom"
      class={minecraft
      ? "mc-btn mc-btn-sm mc-btn-dark mc-fv-query-clear"
      : "touch-target-compact inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"}
    >
      <X class={minecraft ? "size-3" : "size-3.5"} aria-hidden="true" />
    </button>
  {/if}
</div>
