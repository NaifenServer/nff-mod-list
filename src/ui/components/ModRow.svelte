<script lang="ts">
  import type { ModItem } from "../../domain/catalogSchema.js";
  import type { Locale } from "../../domain/locale.js";
  import { getModDescriptionDisplay } from "../../domain/localize/descriptions.js";
  import { getModDisplayNames, hasModLocalizedZhName } from "../../domain/localize/names.js";
  import type { SideTag } from "../../domain/side.js";
  import { t, translateCategory } from "../../i18n/messages.js";
  import { Badge, badgeVariants } from "../shadcn/lib/badge.js";
  import { getModDisplaySettings } from "../shared/modDisplaySettings.js";
  import BilingualText from "./BilingualText.svelte";
  import ModDescription from "./ModDescription.svelte";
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

  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());
  const names = $derived(getModDisplayNames(mod, locale));
  const hasDescription = $derived(
    getModDescriptionDisplay(mod, locale, settings.translatedDesc) !== null,
  );
  const hasMetaRow = $derived(
    (settings.showCategories && mod.categories.length > 0) || settings.showFilenames,
  );
</script>

<article
  data-companion-surface="row"
  class={[
    "group flex flex-row items-start justify-between transition-colors duration-150 hover:bg-muted/40 has-focus-visible:bg-muted/40 motion-reduce:transition-none sm:items-center",
    settings.listDensity === "compact" ? "gap-2 px-3 py-2.5 sm:px-4" : "gap-3 px-3 py-3 sm:p-4",
  ].join(" ")}
>
  <div class="flex flex-1 items-start gap-3 min-w-0">
    {#if settings.showModIcons}
      <ModIcon iconUrl={mod.iconUrl} name={names.primary} />
    {/if}
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-baseline gap-2">
        <h3 class="text-sm font-semibold text-foreground">
          <BilingualText text={names.primary} {locale} mode="heading" />
        </h3>
        {#if settings.showSecondaryName && names.secondary}
          <span class="text-xs text-muted-foreground">{names.secondary}</span>
        {:else if settings.showMissingZhBadge && locale === "zh-CN" && !hasModLocalizedZhName(mod)}
          <Badge variant="muted" class="self-center text-[0.625rem]">{
            t(locale, "mod.missingZhBadge")
          }</Badge>
        {/if}
        {#if settings.showVersion}
          <span class="font-mono font-mono-trim text-[0.6875rem] text-muted-foreground">v{
              mod.version
            }</span>
        {/if}
        {#if !hideSideBadge && settings.showSideBadges}
          <SideBadge
            side={mod.side}
            activeSides={selectedSides}
            {locale}
            {onToggleSide}
            class="self-center"
          />
        {/if}
      </div>

      {#if settings.descriptionLines !== "hidden" && hasDescription}
        <p class="max-w-[70ch] text-xs text-muted-foreground">
          <ModDescription
            mod={mod}
            {locale}
            mode={settings.translatedDesc}
            lines={settings.descriptionLines === "1-line" ? 1 : 2}
          />
        </p>
      {/if}

      {#if hasMetaRow}
        <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
          {#if settings.showCategories}
            {#each mod.categories as cat (cat)}
              {@const active = selectedCategories.includes(cat)}
              {#if onToggleCategory}
                <button
                  type="button"
                  data-companion-target="badge"
                  onclick={() => onToggleCategory(cat)}
                  aria-pressed={active}
                  class={[
                    badgeVariants({ variant: active ? "default" : "secondary" }),
                    "text-[0.625rem] cursor-pointer",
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
          {#if settings.showFilenames}
            <code class="font-mono font-mono-multiline text-[0.625rem] text-muted-foreground/80">
              {mod.filename}
            </code>
          {/if}
        </div>
      {/if}
    </div>
  </div>

  {#if settings.platformLinksVisibility !== "hidden"}
    <div
      class={[
        "shrink-0 pl-2 sm:pl-3",
        settings.platformLinksVisibility === "hover"
          ? "[@media(hover:hover)]:sm:opacity-0 transition-opacity duration-150 ease-out motion-reduce:transition-none [@media(hover:hover)]:sm:group-hover:opacity-100 [@media(hover:hover)]:sm:group-has-focus-visible:opacity-100"
          : "",
      ].join(" ")}
    >
      <PlatformLinks
        {mod}
        {locale}
        showSearchFallbacks={settings.showSearchFallbacks}
        responsiveCompact
      />
    </div>
  {/if}
</article>
