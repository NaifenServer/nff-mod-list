<script lang="ts">
  import { type Locale, type ModItem, type SideTag } from "../../../domain/schema.js";
  import {
    t,
    translateCategory,
    translateSideDetail,
    translateSideRequirement,
  } from "../../../i18n/index.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import PlatformLinks from "../../components/PlatformLinks.svelte";
  import SideBadge from "../../components/SideBadge.svelte";
  import { badgeVariants } from "../../shadcn/badge/index.js";

  let {
    mod,
    colspan,
    selectedSides,
    selectedCategories,
    locale,
    showSearchFallbacks = true,
    onToggleSide,
    onToggleCategory,
  }: {
    mod: ModItem;
    colspan: number;
    selectedSides: readonly SideTag[];
    selectedCategories: readonly string[];
    locale: Locale;
    showSearchFallbacks?: boolean;
    onToggleSide: (side: SideTag) => void;
    onToggleCategory: (category: string) => void;
  } = $props();

  const sideLabel = $derived(translateSideRequirement(mod.side, locale));
  const sideDetail = $derived(translateSideDetail(mod.sideDetail, locale));
</script>

<tr class="border-b border-border bg-muted/35">
  <td {colspan} class="p-0">
    <div class="grid grid-cols-[minmax(0,1.5fr)_minmax(0,1fr)_auto] gap-x-6 gap-y-2.5 border-l-2 border-l-primary px-4 py-3 text-xs">
      <div class="min-w-0 space-y-2">
        <div>
          <p class="max-w-[70ch] leading-relaxed text-foreground">
            {mod.description ?? t(locale, "table.noDescription")}
          </p>
        </div>

        <div class="flex flex-wrap items-center gap-1.5">
          <span class="text-[0.6875rem] text-muted-foreground">{
            t(locale, "table.categoriesLabel")
          }</span>
          {#if mod.categories.length > 0}
            {#each mod.categories as cat (cat)}
              {@const active = selectedCategories.includes(cat)}
              <button
                type="button"
                onclick={() => onToggleCategory(cat)}
                aria-pressed={active}
                class={[
                  badgeVariants({ variant: active ? "default" : "secondary" }),
                  "cursor-pointer",
                ].join(" ")}
              >
                {translateCategory(cat, locale)}
              </button>
            {/each}
          {:else}
            <span class="text-[0.6875rem] text-muted-foreground">{
              t(locale, "table.uncategorized")
            }</span>
          {/if}
        </div>
      </div>

      <div class="min-w-0 space-y-1.5 border-l border-border pl-4">
        <div class="flex flex-wrap items-center gap-2">
          <span class="text-[0.6875rem] text-muted-foreground">{
            t(locale, "table.sideDetailLabel")
          }</span>
          <SideBadge
            side={mod.side}
            activeSides={selectedSides}
            {locale}
            {onToggleSide}
          />
        </div>
        {#if sideDetail && sideDetail !== sideLabel}
          <div class="font-mono font-mono-multiline text-[0.6875rem] text-muted-foreground">
            {sideDetail}
          </div>
        {/if}
        <div class="flex flex-wrap items-baseline gap-x-4 gap-y-1 pt-0.5 text-[0.6875rem]">
          <div class="min-w-0">
            <span class="text-muted-foreground">{t(locale, "table.modIdLabel")}</span>
            <code class="font-mono text-foreground">{mod.modId}</code>
          </div>
          {#if mod.loader}
            <div>
              <span class="text-muted-foreground">{t(locale, "table.loaderLabel")}</span>
              <span class="inline-flex items-center gap-1 font-medium text-foreground">
                <LoaderIcon name={mod.loader} size="xs" />
                {mod.loader}
              </span>
            </div>
          {/if}
        </div>
        <div class="min-w-0 break-all text-[0.6875rem]">
          <span class="text-muted-foreground">{t(locale, "table.fullFilenameLabel")}</span>
          <code class="font-mono font-mono-multiline text-foreground">{mod.filename}</code>
        </div>
      </div>

      <div class="flex flex-col justify-start gap-2 border-l border-border pl-4">
        <div class="text-[0.6875rem] font-medium text-muted-foreground">
          {t(locale, "table.externalPagesLabel")}
        </div>
        <PlatformLinks {mod} {locale} {showSearchFallbacks} />
      </div>
    </div>
  </td>
</tr>
