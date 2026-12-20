<script lang="ts">
  import { ChevronDown } from "@lucide/svelte";
  import { getModDisplayNames } from "../../../domain/catalog.js";
  import type { Locale, ModItem, SideTag } from "../../../domain/schema.js";
  import { t, translateCategory } from "../../../i18n/index.js";
  import ModIcon from "../../components/ModIcon.svelte";
  import PlatformLinks from "../../components/PlatformLinks.svelte";
  import SideBadge from "../../components/SideBadge.svelte";
  import { Badge, badgeVariants } from "../../shadcn/badge/index.js";

  let {
    mod,
    colspan,
    selectedSides,
    selectedCategories,
    locale,
    showSearchFallbacks = true,
    showMissingZhBadge = true,
    isPluginGroup = false,
    onToggleSide,
    onToggleCategory,
    onCollapse,
  }: {
    mod: ModItem;
    colspan: number;
    selectedSides: readonly SideTag[];
    selectedCategories: readonly string[];
    locale: Locale;
    showSearchFallbacks?: boolean;
    showMissingZhBadge?: boolean;
    isPluginGroup?: boolean;
    onToggleSide: (side: SideTag) => void;
    onToggleCategory: (category: string) => void;
    onCollapse: () => void;
  } = $props();

  const names = $derived(getModDisplayNames(mod, locale));

  function handleRowClick(event: MouseEvent): void {
    if ((event.target as HTMLElement | null)?.closest("a, button")) return;
    onCollapse();
  }
</script>

<tr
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
      <div class="detailContent flex flex-col gap-3 px-3 py-3 text-xs sm:flex-row sm:items-start sm:justify-between">
        <div class="flex min-w-0 flex-1 items-start gap-2.5">
          <button
            type="button"
            onclick={onCollapse}
            aria-expanded="true"
            aria-label={names.primary}
            class="mt-2 inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-primary hover:bg-accent hover:text-foreground"
          >
            <span class="detailChevron inline-flex">
              <ChevronDown class="size-3.5" aria-hidden="true" />
            </span>
          </button>

          <ModIcon iconUrl={mod.iconUrl} name={names.primary} />

          <div class="min-w-0 flex-1 space-y-1.5">
            <div class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="text-sm font-semibold text-foreground">{names.primary}</span>
              {#if names.secondary}
                <span class="text-xs text-muted-foreground">{names.secondary}</span>
              {/if}
              {#if showMissingZhBadge && locale === "zh-CN" && !mod.nameZh}
                <Badge variant="muted" class="min-h-4 px-1 text-[0.625rem] font-normal">
                  {t(locale, "mod.missingZhBadge")}
                </Badge>
              {/if}
              <span class="font-mono text-[0.6875rem] text-muted-foreground">v{mod.version}</span>
              <SideBadge
                side={mod.side}
                activeSides={selectedSides}
                {locale}
                {onToggleSide}
              />
            </div>

            <p
              class={[
                "max-w-[70ch] text-xs leading-relaxed",
                mod.description ? "text-foreground/90" : "text-muted-foreground",
              ].join(" ")}
            >
              {mod.description ?? t(locale, "table.noDescription")}
            </p>

            <div class="flex flex-wrap items-center gap-x-2.5 gap-y-1.5 pt-0.5">
              {#if mod.categories.length > 0}
                {#each mod.categories as cat (cat)}
                  {@const active = selectedCategories.includes(cat)}
                  <button
                    type="button"
                    onclick={() => onToggleCategory(cat)}
                    aria-pressed={active}
                    class={[
                      badgeVariants({ variant: active ? "default" : "secondary" }),
                      "cursor-pointer font-normal",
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
              <code class="font-mono font-mono-multiline text-[0.6875rem] text-muted-foreground">
                {mod.filename}
              </code>
            </div>
          </div>
        </div>

        <div class="shrink-0 pt-0.5 sm:pl-3">
          <PlatformLinks {mod} {locale} {showSearchFallbacks} />
        </div>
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
