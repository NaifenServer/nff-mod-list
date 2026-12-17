<script lang="ts">
  import { Terminal, X } from "@lucide/svelte";
  import type { Locale } from "../../domain/schema.js";
  import { t } from "../../i18n/index.js";
  import { tokenizeQueryHighlight } from "../shared/queryHighlight.js";

  let {
    query,
    locale,
    onEdit,
    onClear,
  }: {
    query: string;
    locale: Locale;
    onEdit: () => void;
    onClear?: () => void;
  } = $props();

  const segments = $derived(tokenizeQueryHighlight(query));
  const isMac =
    typeof navigator !== "undefined" &&
    /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
</script>

<div class="flex min-w-0 items-center gap-1.5 rounded-lg border bg-muted/40 px-3 py-1.5 transition-colors hover:border-ring/50">
  <button
    type="button"
    onclick={onEdit}
    aria-label={t(locale, "filterView.editQuery")}
    class="touch-target flex min-w-0 flex-1 items-center gap-2 rounded text-left cursor-pointer"
  >
    <Terminal class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
    {#if query.trim().length > 0}
      <span
        data-tooltip={query}
        data-tooltip-overflow=""
        data-tooltip-side="bottom"
        class="min-w-0 flex-1 truncate py-0.5 font-mono font-mono-multiline text-xs text-foreground"
      >
        {#each segments as segment, index (index)}<span
            class={segment.kind === "plain"
            ? undefined
            : `queryToken queryToken${segment.colorIndex ?? 0}`}
          >{segment.text}</span>{/each}
      </span>
    {:else}
      <span class="min-w-0 flex-1 truncate py-0.5 text-xs text-muted-foreground">
        {t(locale, "filterView.noQuery")}
      </span>
    {/if}
    <kbd
      aria-hidden="true"
      class="hidden sm:inline-flex [@media(pointer:coarse)]:hidden shrink-0 items-center rounded border bg-background px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground"
    >
      {isMac ? "⌘K" : "Ctrl K"}
    </kbd>
  </button>

  {#if onClear}
    <button
      type="button"
      onclick={onClear}
      aria-label={t(locale, "filterView.clear")}
      data-tooltip={t(locale, "filterView.clear")}
      data-tooltip-side="bottom"
      class="touch-target-compact inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
    >
      <X class="size-3.5" aria-hidden="true" />
    </button>
  {/if}
</div>
