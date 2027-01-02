<script lang="ts">
  import { Boxes, ChevronDown, ChevronRight, Plug, RotateCcw } from "@lucide/svelte";
  import type { ModItem } from "../../../domain/shared/catalogSchema.js";
  import type { Locale } from "../../../i18n/locale.js";
  import type { SideTag } from "../../../domain/shared/side.js";
  import type { MotionMode } from "../../../domain/userSettings.js";
  import { t } from "../../../i18n/messages.js";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { hasLoaderIcon } from "../../icons/loaderIcons.js";
  import { resolveScrollBehavior } from "../../shared/motionPolicy.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import ModRow from "./ModRow.svelte";
  import RollingNumber from "../../components/RollingNumber.svelte";

  let {
    mods,
    plugins,
    modLoader,
    pluginLoader,
    motionMode,
    serverId,
    selectedSides = [],
    selectedCategories = [],
    locale,
    onToggleSide,
    onToggleCategory,
    onResetFilters,
    onScrollChange,
  }: {
    mods: readonly ModItem[];
    plugins: readonly ModItem[];
    modLoader: string;
    pluginLoader: string;
    motionMode: MotionMode;
    serverId: string;
    selectedSides?: readonly SideTag[];
    selectedCategories?: readonly string[];
    locale: Locale;
    onToggleSide?: (side: SideTag) => void;
    onToggleCategory?: (category: string) => void;
    onResetFilters: () => void;
    onScrollChange?: (scrollTop: number, maxScroll: number) => void;
  } = $props();

  let modsCollapsed = $state(false);
  let pluginsCollapsed = $state(false);
  let lastServerId = "";

  let scrollContainer = $state<HTMLDivElement | null>(null);
  let modSectionEl = $state<HTMLElement | null>(null);
  let pluginSectionEl = $state<HTMLElement | null>(null);

  export function jumpToSection(target: "mod" | "plugin"): void {
    const el = target === "mod" ? modSectionEl : pluginSectionEl;
    if (target === "mod") modsCollapsed = false;
    if (target === "plugin") pluginsCollapsed = false;
    if (el && scrollContainer) {
      el.scrollIntoView({
        behavior: resolveScrollBehavior({ motionMode }),
        block: "start",
      });
    }
  }

  $effect(() => {
    if (serverId !== lastServerId) {
      lastServerId = serverId;
      modsCollapsed = false;
      pluginsCollapsed = false;
      scrollContainer?.scrollTo({ top: 0 });
      onScrollChange?.(0, 0);
    }
  });

  function handleScroll(event: Event): void {
    const el = event.currentTarget as HTMLDivElement;
    onScrollChange?.(el.scrollTop, Math.max(0, el.scrollHeight - el.clientHeight));
  }
</script>

{#if mods.length === 0 && plugins.length === 0}
  <div class="flex-1 min-h-0 flex flex-col items-center justify-center rounded-xl border bg-card p-10 text-center text-xs text-muted-foreground shadow-xs select-none">
    <p class="mb-2">{t(locale, "list.emptyHybrid")}</p>
    <Button variant="outline" size="sm" onclick={onResetFilters}>
      <RotateCcw aria-hidden="true" />
      <span>{t(locale, "list.resetFilters")}</span>
    </Button>
  </div>
{:else}
  <div
    bind:this={scrollContainer}
    data-companion-surface="ledge"
    data-companion-scroll=""
    onscroll={handleScroll}
    class="relative flex-1 min-h-0 overflow-y-auto rounded-xl border bg-card shadow-xs"
  >
    {#if mods.length > 0}
      <section bind:this={modSectionEl}>
        <button
          type="button"
          data-companion-sticky=""
          aria-expanded={!modsCollapsed}
          onclick={() => (modsCollapsed = !modsCollapsed)}
          class="sticky top-0 z-10 flex w-full flex-wrap items-center justify-between gap-2 border-b border-sky-500/20 bg-sky-500/[0.08] px-4 py-2.5 text-left backdrop-blur cursor-pointer select-none"
        >
          <span class="flex items-center gap-2">
            {#if modsCollapsed}
              <ChevronRight
                class="size-4 text-sky-600 dark:text-sky-300"
                aria-hidden="true"
              />
            {:else}
              <ChevronDown class="size-4 text-sky-600 dark:text-sky-300" aria-hidden="true" />
            {/if}
            <span
              class="inline-flex size-5 items-center justify-center rounded bg-sky-500/20 text-sky-700 dark:text-sky-300"
            >
              {#if hasLoaderIcon(modLoader)}
                <LoaderIcon name={modLoader} size="md" />
              {:else}
                <Boxes class="size-3.5" aria-hidden="true" />
              {/if}
            </span>
            <span class="text-xs font-semibold text-sky-950 dark:text-sky-100">
              {t(locale, "list.modsSection", { loader: modLoader })}
            </span>
            <Badge
              variant="outline"
              class="border-sky-500/35 bg-sky-500/10 font-mono text-[0.625rem] text-sky-700 hover:border-sky-500/70 dark:text-sky-300 dark:hover:border-sky-400/75"
            >
              <RollingNumber value={mods.length} />
            </Badge>
          </span>
        </button>

        {#if !modsCollapsed}
          {#each mods as mod, idx (mod.id)}
            <div class={idx > 0 ? "border-t" : ""}>
              <ModRow
                {mod}
                {locale}
                {selectedSides}
                {selectedCategories}
                {onToggleSide}
                {onToggleCategory}
              />
            </div>
          {/each}
        {/if}
      </section>
    {/if}

    {#if plugins.length > 0}
      <section bind:this={pluginSectionEl} class={mods.length > 0 ? "border-t" : ""}>
        <button
          type="button"
          data-companion-sticky=""
          aria-expanded={!pluginsCollapsed}
          onclick={() => (pluginsCollapsed = !pluginsCollapsed)}
          class="sticky top-0 z-10 flex w-full flex-wrap items-center justify-between gap-2 border-b border-violet-500/20 bg-violet-500/[0.08] px-4 py-2.5 text-left backdrop-blur cursor-pointer select-none"
        >
          <span class="flex items-center gap-2">
            {#if pluginsCollapsed}
              <ChevronRight
                class="size-4 text-violet-600 dark:text-violet-300"
                aria-hidden="true"
              />
            {:else}
              <ChevronDown class="size-4 text-violet-600 dark:text-violet-300" aria-hidden="true" />
            {/if}
            <span
              class="inline-flex size-5 items-center justify-center rounded bg-violet-500/20 text-violet-700 dark:text-violet-300"
            >
              {#if hasLoaderIcon(pluginLoader)}
                <LoaderIcon name={pluginLoader} size="md" />
              {:else}
                <Plug class="size-3.5" aria-hidden="true" />
              {/if}
            </span>
            <span class="text-xs font-semibold text-violet-950 dark:text-violet-100">
              {t(locale, "list.pluginsSection", { loader: pluginLoader })}
            </span>
            <Badge
              variant="outline"
              class="border-violet-500/35 bg-violet-500/10 font-mono text-[0.625rem] text-violet-700 hover:border-violet-500/70 dark:text-violet-300 dark:hover:border-violet-400/75"
            >
              <RollingNumber value={plugins.length} />
            </Badge>
          </span>
          <span class="text-[0.6875rem] text-violet-700/90 dark:text-violet-300/90">
            {t(locale, "list.serverOnlyNote")}
          </span>
        </button>

        {#if !pluginsCollapsed}
          {#each plugins as mod, idx (mod.id)}
            <div class={idx > 0 ? "border-t border-violet-500/10" : ""}>
              <ModRow
                {mod}
                {locale}
                hideSideBadge={true}
                {selectedSides}
                {selectedCategories}
                {onToggleSide}
                {onToggleCategory}
              />
            </div>
          {/each}
        {/if}
      </section>
    {/if}
  </div>
{/if}
