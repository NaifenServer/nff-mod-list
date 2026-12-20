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

  let shellEl = $state<HTMLDivElement | null>(null);
  let contentEl = $state<HTMLDivElement | null>(null);
  let didAnimateOpen = false;
  let collapsing = false;
  let activeAnims: Animation[] = [];

  function isReducedMotion(): boolean {
    if (typeof document === "undefined" || typeof window === "undefined") return true;
    const mode = document.documentElement.dataset.motion;
    if (mode === "reduce") return true;
    if (mode === "standard") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  function cancelActiveAnims(): void {
    for (const anim of activeAnims) {
      anim.cancel();
    }
    activeAnims = [];
  }

  $effect(() => {
    const shell = shellEl;
    const content = contentEl;
    if (!shell || !content || didAnimateOpen) return;
    didAnimateOpen = true;

    if (!isReducedMotion() && typeof shell.animate === "function") {
      const targetHeight = shell.scrollHeight;
      const shellAnim = shell.animate(
        [{ height: "36px" }, { height: `${targetHeight}px` }],
        {
          duration: 200,
          easing: "cubic-bezier(0.16, 1, 0.3, 1)",
        },
      );
      const contentAnim = content.animate(
        [
          { opacity: 0.45, transform: "translateY(-2px)" },
          { opacity: 1, transform: "translateY(0)" },
        ],
        {
          duration: 160,
          easing: "ease-out",
        },
      );
      activeAnims = [shellAnim, contentAnim];
    }

    return () => {
      cancelActiveAnims();
    };
  });

  function requestCollapse(): void {
    if (collapsing) return;
    collapsing = true;
    cancelActiveAnims();

    const shell = shellEl;
    const content = contentEl;
    if (isReducedMotion() || !shell || typeof shell.animate !== "function") {
      onCollapse();
      return;
    }

    const startHeight = shell.offsetHeight;
    const shellAnim = shell.animate(
      [{ height: `${startHeight}px` }, { height: "36px" }],
      {
        duration: 160,
        easing: "ease-in",
        fill: "forwards",
      },
    );
    const anims: Animation[] = [shellAnim];
    if (content && typeof content.animate === "function") {
      anims.push(
        content.animate([{ opacity: 1 }, { opacity: 0.35 }], {
          duration: 140,
          easing: "ease-in",
          fill: "forwards",
        }),
      );
    }
    activeAnims = anims;

    void shellAnim.finished
      .catch(() => undefined)
      .then(() => {
        onCollapse();
      });
  }

  function handleRowClick(event: MouseEvent): void {
    if ((event.target as HTMLElement | null)?.closest("a, button")) return;
    requestCollapse();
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
    <div bind:this={shellEl} class="overflow-hidden border-l-2 border-l-primary">
      <div
        bind:this={contentEl}
        class="flex flex-col gap-3 px-3 py-3 text-xs sm:flex-row sm:items-start sm:justify-between"
      >
        <div class="flex min-w-0 flex-1 items-start gap-2.5">
          <button
            type="button"
            onclick={requestCollapse}
            aria-expanded="true"
            aria-label={names.primary}
            class="mt-2 inline-flex min-h-6 min-w-6 shrink-0 cursor-pointer items-center justify-center rounded-sm text-primary hover:bg-accent hover:text-foreground"
          >
            <ChevronDown class="size-3.5" aria-hidden="true" />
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
