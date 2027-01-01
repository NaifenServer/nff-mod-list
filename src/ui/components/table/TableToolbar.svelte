<script lang="ts">
  import { Boxes, Plug, RotateCcw, Search, X } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { Input } from "../../shadcn/lib/input.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";

  let {
    store,
    locale,
    modCount,
    pluginCount,
    searchInputRef = $bindable(null),
    onJumpToGroup,
    onResetAll,
  }: {
    store: CatalogStore;
    locale: Locale;
    modCount: number;
    pluginCount: number;
    searchInputRef?: HTMLInputElement | null;
    onJumpToGroup: (group: "mod" | "plugin") => void;
    onResetAll: () => void;
  } = $props();
</script>

<!-- Formula / Filter Toolbar Strip -->
<div
  data-companion-surface="ledge"
  class="flex min-h-10 shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-background px-3 py-1 select-none"
>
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
        class="pointer-events-none absolute right-2.5 top-1/2 -translate-y-1/2 rounded border bg-muted px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-muted-foreground [@media(pointer:coarse)]:hidden"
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
        onclick={() => onJumpToGroup("mod")}
        class="min-h-7 border-sky-500/35 px-2 text-[0.6875rem] text-sky-700 hover:bg-sky-500/10 dark:text-sky-300"
      >
        <Boxes class="size-3" aria-hidden="true" />
        <span>{t(locale, "toolbar.modsJump", { count: modCount })}</span>
      </Button>
      <Button
        variant="outline"
        size="xs"
        onclick={() => onJumpToGroup("plugin")}
        class="min-h-7 border-violet-500/35 px-2 text-[0.6875rem] text-violet-700 hover:bg-violet-500/10 dark:text-violet-300"
      >
        <Plug class="size-3" aria-hidden="true" />
        <span>{t(locale, "toolbar.pluginsJump", { count: pluginCount })}</span>
      </Button>
    </div>
  {/if}

  {#if store.hasActiveFilters}
    <div class="flex shrink-0 items-center border-l border-border pl-2.5">
      <Button
        variant="outline"
        size="xs"
        onclick={onResetAll}
        class="touch-target-compact min-h-6 px-2 text-[0.6875rem]"
      >
        <RotateCcw class="size-3" aria-hidden="true" />
        <span>{t(locale, "list.resetFilters")}</span>
      </Button>
    </div>
  {/if}
</div>
