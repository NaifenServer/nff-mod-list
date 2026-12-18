<script lang="ts">
  import { getModDisplayNames } from "../../domain/catalog.js";
  import type { Locale, ModItem, SideTag } from "../../domain/schema.js";
  import { t, translateCategory } from "../../i18n/index.js";
  import { Badge, badgeVariants } from "../shadcn/badge/index.js";
  import { getModDisplayPrefs } from "../shared/modDisplayPrefs.js";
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

  const getPrefs = getModDisplayPrefs();
  const prefs = $derived(getPrefs());
  const names = $derived(getModDisplayNames(mod, locale));
  const hasMetaRow = $derived(
    (prefs.showCategories && mod.categories.length > 0) || prefs.showFilenames,
  );
</script>

<article
  class={[
    "group flex flex-col transition-colors duration-150 hover:bg-muted/40 focus-within:bg-muted/40 motion-reduce:transition-none sm:flex-row sm:items-center sm:justify-between",
    prefs.listDensity === "compact" ? "gap-2 px-4 py-2.5" : "gap-3 p-4",
  ].join(" ")}
>
  <div class="flex items-start gap-3 min-w-0">
    {#if prefs.showModIcons}
      <ModIcon iconUrl={mod.iconUrl} name={names.primary} />
    {/if}
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-sm font-semibold text-foreground">
          {names.primary}
        </h3>
        {#if prefs.showSecondaryName && names.secondary}
          <span class="text-xs text-muted-foreground">{names.secondary}</span>
        {:else if prefs.showMissingZhBadge && locale === "zh-CN" && !mod.nameZh}
          <Badge variant="muted" class="text-[0.625rem]">{t(locale, "mod.missingZhBadge")}</Badge>
        {/if}
        {#if prefs.showVersion}
          <span class="font-mono text-[0.6875rem] text-muted-foreground">v{mod.version}</span>
        {/if}
        {#if !hideSideBadge && prefs.showSideBadges}
          <SideBadge
            side={mod.side}
            activeSides={selectedSides}
            {locale}
            {onToggleSide}
          />
        {/if}
      </div>

      {#if prefs.descriptionLines !== "hidden" && mod.description}
        <p
          class={[
            "max-w-[70ch] text-xs text-muted-foreground",
            prefs.descriptionLines === "1-line" ? "line-clamp-1" : "line-clamp-2",
          ].join(" ")}
        >
          {mod.description}
        </p>
      {/if}

      {#if hasMetaRow}
        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
          {#if prefs.showCategories}
            {#each mod.categories as cat (cat)}
              {@const active = selectedCategories.includes(cat)}
              {#if onToggleCategory}
                <button
                  type="button"
                  onclick={() => onToggleCategory(cat)}
                  aria-pressed={active}
                  class={[
                    badgeVariants({ variant: active ? "default" : "secondary" }),
                    "text-[0.625rem] cursor-pointer hover:opacity-85",
                  ].join(" ")}
                >
                  {translateCategory(cat, locale)}
                </button>
              {:else}
                <Badge variant="secondary" class="text-[0.625rem]">{
                  translateCategory(cat, locale)
                }</Badge>
              {/if}
            {/each}
          {/if}
          {#if prefs.showFilenames}
            <code class="font-mono font-mono-multiline text-[0.625rem] text-muted-foreground/80">
              {mod.filename}
            </code>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {#if prefs.platformLinksVisibility !== "hidden"}
    <div
      class={[
        "shrink-0 sm:pl-3",
        prefs.platformLinksVisibility === "hover"
          ? "[@media(hover:hover)]:sm:opacity-0 transition-opacity duration-150 ease-out motion-reduce:transition-none [@media(hover:hover)]:sm:group-hover:opacity-100 [@media(hover:hover)]:sm:group-focus-within:opacity-100"
          : "",
      ].join(" ")}
    >
      <PlatformLinks {mod} {locale} showSearchFallbacks={prefs.showSearchFallbacks} />
    </div>
  {/if}
</article>
