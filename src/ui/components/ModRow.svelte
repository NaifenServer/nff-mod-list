<script lang="ts">
  import { getModDisplayNames } from "../../domain/catalog.js";
  import type { Locale, ModItem, SideTag } from "../../domain/schema.js";
  import { t, translateCategory } from "../../i18n/index.js";
  import { Badge, badgeVariants } from "../shadcn/badge/index.js";
  import ModIcon from "./ModIcon.svelte";
  import PlatformLinks from "./PlatformLinks.svelte";
  import SideBadge from "./SideBadge.svelte";

  let {
    mod,
    locale,
    hideSideBadge = false,
    selectedSides = [],
    selectedCategories = [],
    onToggleSide,
    onToggleCategory,
  }: {
    mod: ModItem;
    locale: Locale;
    hideSideBadge?: boolean;
    selectedSides?: readonly SideTag[];
    selectedCategories?: readonly string[];
    onToggleSide?: (side: SideTag) => void;
    onToggleCategory?: (category: string) => void;
  } = $props();

  const names = $derived(getModDisplayNames(mod, locale));
</script>

<article class="group flex flex-col gap-3 p-4 transition-colors duration-150 hover:bg-muted/40 focus-within:bg-muted/40 motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between">
  <div class="flex items-start gap-3 min-w-0">
    <ModIcon iconUrl={mod.iconUrl} name={names.primary} />
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-sm font-semibold text-foreground">
          {names.primary}
        </h3>
        {#if names.secondary}
          <span class="text-xs text-muted-foreground">{names.secondary}</span>
        {:else if locale === "zh-CN" && !mod.nameZh}
          <Badge variant="muted" class="text-[10px]">{t(locale, "mod.missingZhBadge")}</Badge>
        {/if}
        <span class="font-mono text-[11px] text-muted-foreground">v{mod.version}</span>
        {#if !hideSideBadge}
          <SideBadge
            side={mod.side}
            detail={mod.sideDetail}
            activeSides={selectedSides}
            {locale}
            {onToggleSide}
          />
        {/if}
      </div>

      {#if mod.description}
        <p class="line-clamp-2 text-xs text-muted-foreground">{mod.description}</p>
      {/if}

      <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        {#each mod.categories as cat (cat)}
          {@const active = selectedCategories.includes(cat)}
          {#if onToggleCategory}
            <button
              type="button"
              onclick={() => onToggleCategory(cat)}
              aria-pressed={active}
              data-tooltip={`${translateCategory(cat, locale)} (${t(
                locale,
                active ? "mod.clickToClearFilter" : "mod.clickToFilter",
              )})`}
              data-tooltip-side="top"
              class={[
                badgeVariants({ variant: active ? "default" : "secondary" }),
                "text-[10px] cursor-pointer hover:opacity-85 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
              ].join(" ")}
            >
              {translateCategory(cat, locale)}
            </button>
          {:else}
            <Badge variant="secondary" class="text-[10px]">{translateCategory(cat, locale)}</Badge>
          {/if}
        {/each}
        <span class="font-mono font-mono-multiline text-[10px] text-muted-foreground/80">
          {mod.filename}
        </span>
      </div>
    </div>
  </div>

  <div class="shrink-0 sm:pl-3 sm:opacity-0 sm:translate-x-1 transition-[opacity,transform] duration-150 ease-out motion-reduce:transition-none sm:group-hover:opacity-100 sm:group-hover:translate-x-0 sm:group-focus-within:opacity-100 sm:group-focus-within:translate-x-0">
    <PlatformLinks {mod} {locale} />
  </div>
</article>
