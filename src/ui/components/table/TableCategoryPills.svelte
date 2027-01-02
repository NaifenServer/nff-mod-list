<script lang="ts">
  import type { Locale } from "../../../domain/locale.js";
  import { t, translateCategory } from "../../../i18n/messages.js";
  import { badgeVariants } from "../../shadcn/lib/badge.js";

  let {
    categories,
    selectedCategories,
    locale,
    mode = "full",
    maxVisible = 2,
    expanded = false,
    onToggleCategory,
    onToggleExpand,
  }: {
    categories: readonly string[];
    selectedCategories: readonly string[];
    locale: Locale;
    mode?: "cell" | "full";
    maxVisible?: number;
    expanded?: boolean;
    onToggleCategory: (category: string) => void;
    onToggleExpand?: () => void;
  } = $props();
</script>

{#if categories.length === 0}
  <span class="text-[0.6875rem] text-muted-foreground select-none">
    {mode === "full" ? t(locale, "table.uncategorized") : "—"}
  </span>
{:else if mode === "full"}
  {#each categories as cat (cat)}
    {const active = $derived(selectedCategories.includes(cat))}
    <button
      type="button"
      onclick={() => onToggleCategory(cat)}
      aria-pressed={active}
      data-companion-target="badge"
      class={[
        badgeVariants({ variant: active ? "default" : "secondary" }),
        "cursor-pointer font-normal",
      ].join(" ")}
    >
      {translateCategory(cat, locale)}
    </button>
  {/each}
{:else if expanded}
  <div class="flex flex-wrap items-center gap-1 py-0.5">
    {#each categories as cat (cat)}
      {const active = $derived(selectedCategories.includes(cat))}
      <button
        type="button"
        onclick={() => onToggleCategory(cat)}
        aria-pressed={active}
        data-companion-target="badge"
        class={[
          badgeVariants({ variant: active ? "default" : "secondary" }),
          "max-w-full truncate cursor-pointer font-normal",
        ].join(" ")}
      >
        <span class="truncate">{translateCategory(cat, locale)}</span>
      </button>
    {/each}
    {#if onToggleExpand}
      <button
        type="button"
        onclick={onToggleExpand}
        aria-expanded="true"
        aria-label={t(locale, "table.collapseCategories")}
        class={[
          badgeVariants({ variant: "outline" }),
          "shrink-0 cursor-pointer px-1.5 font-mono font-mono-trim text-[0.625rem] font-normal text-muted-foreground",
        ].join(" ")}
      >
        −
      </button>
    {/if}
  </div>
{:else}
  <div class="flex min-w-0 items-center gap-1 overflow-hidden">
    {#each categories.slice(0, maxVisible) as cat (cat)}
      {const active = $derived(selectedCategories.includes(cat))}
      <button
        type="button"
        onclick={() => onToggleCategory(cat)}
        aria-pressed={active}
        data-companion-target="badge"
        class={[
          badgeVariants({ variant: active ? "default" : "secondary" }),
          maxVisible > 2 ? "max-w-[140px]" : "max-w-[82px]",
          "truncate cursor-pointer font-normal",
        ].join(" ")}
      >
        <span class="truncate">{translateCategory(cat, locale)}</span>
      </button>
    {/each}
    {#if categories.length > maxVisible && onToggleExpand}
      <button
        type="button"
        onclick={onToggleExpand}
        aria-expanded="false"
        aria-label={t(locale, "table.expandCategories", { count: categories.length - maxVisible })}
        data-tooltip={categories.slice(maxVisible).map((c) => translateCategory(c, locale)).join(" / ")}
        data-tooltip-side="top"
        class={[
          badgeVariants({ variant: "outline" }),
          "shrink-0 cursor-pointer px-1.5 font-mono font-mono-trim text-[0.625rem] font-normal text-muted-foreground",
        ].join(" ")}
      >
        +{categories.length - maxVisible}
      </button>
    {/if}
  </div>
{/if}
