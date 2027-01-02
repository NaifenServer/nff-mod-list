<script lang="ts">
  import { ArrowUpRight, ChevronDown } from "@lucide/svelte";
  import type { ModItem, ServerCatalog } from "../../../domain/shared/catalogSchema.js";
  import type { Locale } from "../../../i18n/locale.js";
  import {
    getModDescriptionDisplay,
    getModDisplayNames,
    getServerDisplayName,
  } from "../../../i18n/catalog.js";
  import { getServerLoaders } from "../../../domain/shared/serverConfig.js";
  import type { SideTag } from "../../../domain/shared/side.js";
  import { t } from "../../../i18n/messages.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import BilingualText from "../../components/BilingualText.svelte";
  import ModDescription from "../../components/ModDescription.svelte";
  import ModIcon from "../../components/ModIcon.svelte";
  import PlatformLinks from "../../components/PlatformLinks.svelte";
  import SideBadge from "../../components/SideBadge.svelte";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { shouldShowMissingZhBadge } from "../../shared/catalogPresentation.js";
  import { getModDisplaySettings } from "../../settings/modDisplaySettings.js";
  import TableCategoryPills from "./TableCategoryPills.svelte";

  let {
    mod,
    colspan,
    selectedSides,
    selectedCategories,
    locale,
    isPluginGroup = false,
    rowToggleId,
    server = null,
    onSelectServer,
    onToggleSide,
    onToggleCategory,
    onCollapse,
  }: {
    mod: ModItem;
    colspan: number;
    selectedSides: readonly SideTag[];
    selectedCategories: readonly string[];
    locale: Locale;
    isPluginGroup?: boolean;
    rowToggleId?: string;
    server?: ServerCatalog | null;
    onSelectServer?: (serverId: string) => void;
    onToggleSide: (side: SideTag) => void;
    onToggleCategory: (category: string) => void;
    onCollapse: () => void;
  } = $props();

  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());
  const names = $derived(getModDisplayNames(mod, locale));
  const hasDescription = $derived(
    getModDescriptionDisplay(mod, locale, settings.translatedDesc) !== null,
  );

  function handleRowClick(event: MouseEvent): void {
    if ((event.target as HTMLElement | null)?.closest("a, button")) return;
    if (window.getSelection()?.toString().trim().length) return;
    onCollapse();
  }
</script>

<tr
  data-companion-surface="row"
  onclick={handleRowClick}
  class={[
    "cursor-pointer transition-colors",
    isPluginGroup
      ? "bg-violet-500/[0.06] hover:bg-violet-500/[0.09]"
      : "bg-accent/40 hover:bg-accent/55",
  ].join(" ")}
>
  <td {colspan} class="border-b border-border p-0">
    <div class="detailAccent relative">
      <div
        class={[
          "detailContent flex flex-col gap-3 px-3 text-xs sm:flex-row sm:items-start sm:justify-between",
          settings.listDensity === "compact" ? "py-2" : "py-3",
        ].join(" ")}
      >
        <div class="flex min-w-0 flex-1 items-start gap-2.5">
          <button
            type="button"
            data-row-toggle={rowToggleId ?? mod.id}
            onclick={onCollapse}
            aria-expanded="true"
            aria-label={names.primary}
            class="touch-target-compact mt-2 inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-primary hover:bg-accent hover:text-foreground select-none"
          >
            <span class="detailChevron inline-flex">
              <ChevronDown class="size-3.5" aria-hidden="true" />
            </span>
          </button>

          {#if settings.showModIcons}
            <ModIcon iconUrl={mod.iconUrl} name={names.primary} />
          {/if}

          <div class="min-w-0 flex-1 space-y-1.5">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="text-sm font-semibold text-foreground">
                <BilingualText text={names.primary} {locale} mode="heading" />
              </span>
              {#if settings.showSecondaryName && names.secondary}
                <span class="text-xs text-muted-foreground">{names.secondary}</span>
              {/if}
              {#if shouldShowMissingZhBadge(mod, locale, settings.showMissingZhBadge)}
                <Badge variant="muted" class="min-h-4 px-1 text-[0.625rem] font-normal">
                  {t(locale, "mod.missingZhBadge")}
                </Badge>
              {/if}
              {#if settings.showVersion}
                <span class="font-mono font-mono-trim text-[0.6875rem] text-muted-foreground">v{
                    mod.version
                  }</span>
              {/if}
              {#if !isPluginGroup && settings.showSideBadges}
                <SideBadge
                  side={mod.side}
                  activeSides={selectedSides}
                  {locale}
                  {onToggleSide}
                />
              {/if}
              {#if server}
                {#if onSelectServer}
                  <button
                    type="button"
                    onclick={() => onSelectServer(server.id)}
                    class="inline-flex cursor-pointer items-center gap-1 rounded-full border border-border bg-background/80 px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:border-ring hover:text-foreground"
                  >
                    {#each getServerLoaders(server) as loader (`${loader.kind}:${loader.name}`)}
                      <LoaderIcon name={loader.name} size="xs" />
                    {/each}
                    <span>{getServerDisplayName(server, locale)}</span>
                    <ArrowUpRight class="size-3" aria-hidden="true" />
                  </button>
                {:else}
                  <span
                    class="inline-flex items-center gap-1 rounded-full border border-border bg-background/80 px-2 py-0.5 text-[0.6875rem] font-medium text-muted-foreground"
                  >
                    {#each getServerLoaders(server) as loader (`${loader.kind}:${loader.name}`)}
                      <LoaderIcon name={loader.name} size="xs" />
                    {/each}
                    <span>{getServerDisplayName(server, locale)}</span>
                  </span>
                {/if}
              {/if}
            </div>

            {#if settings.descriptionLines !== "hidden"}
              <p
                class={[
                  "max-w-[70ch] text-xs leading-relaxed",
                  hasDescription ? "text-foreground/90" : "text-muted-foreground select-none",
                ].join(" ")}
              >
                <ModDescription
                  mod={mod}
                  {locale}
                  mode={settings.translatedDesc}
                  lines={settings.descriptionLines === "1-line" ? 1 : undefined}
                  fallback={t(locale, "table.noDescription")}
                />
              </p>
            {/if}

            {#if settings.showCategories || settings.showFilenames}
              <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-0.5">
                {#if settings.showCategories}
                  <TableCategoryPills
                    categories={mod.categories}
                    {selectedCategories}
                    {locale}
                    mode="full"
                    {onToggleCategory}
                  />
                {/if}
                {#if settings.showFilenames}
                  <code
                    class="font-mono font-mono-multiline text-[0.6875rem] text-muted-foreground"
                  >
                    {mod.filename}
                  </code>
                {/if}
              </div>
            {/if}
          </div>
        </div>

        {#if settings.platformLinksVisibility !== "hidden"}
          <div class="shrink-0 pt-0.5 sm:pl-3">
            <PlatformLinks {mod} {locale} showSearchFallbacks={settings.showSearchFallbacks} />
          </div>
        {/if}
      </div>
    </div>
  </td>
</tr>

<style>
.detailAccent::before {
  content: "";
  position: absolute;
  inset-block: 0;
  inset-inline-start: 0;
  width: 2px;
  background-color: var(--primary);
  transform-origin: top;
}

@media (prefers-reduced-motion: no-preference) {
  :global(:root:not([data-motion="reduce"])) .detailAccent::before {
    animation: detailAccentIn 140ms cubic-bezier(0.2, 0, 0, 1) backwards;
  }

  :global(:root:not([data-motion="reduce"])) .detailContent {
    animation: detailContentIn 130ms cubic-bezier(0.2, 0, 0, 1) backwards;
  }

  :global(:root:not([data-motion="reduce"])) .detailChevron {
    animation: detailChevronIn 130ms cubic-bezier(0.2, 0, 0, 1) backwards;
  }
}

:global(:root[data-motion="standard"]) .detailAccent::before {
  animation: detailAccentIn 140ms cubic-bezier(0.2, 0, 0, 1) backwards;
}

:global(:root[data-motion="standard"]) .detailContent {
  animation: detailContentIn 130ms cubic-bezier(0.2, 0, 0, 1) backwards;
}

:global(:root[data-motion="standard"]) .detailChevron {
  animation: detailChevronIn 130ms cubic-bezier(0.2, 0, 0, 1) backwards;
}

@keyframes detailAccentIn {
  from {
    opacity: 0.35;
    transform: scaleY(0.25);
  }
  to {
    opacity: 1;
    transform: scaleY(1);
  }
}

@keyframes detailContentIn {
  from {
    opacity: 0;
    transform: translateY(-4px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@keyframes detailChevronIn {
  from {
    transform: rotate(-90deg);
  }
  to {
    transform: rotate(0deg);
  }
}
</style>
