<script lang="ts">
  import "@fontsource/fusion-pixel-12px-proportional-sc";
  import {
    ArrowDown,
    ArrowUp,
    ArrowUpDown,
    Check,
    ChevronDown,
    ChevronRight,
    Copy,
    Download,
    FileText,
    RotateCcw,
    Search,
    Settings2,
    Terminal,
    X,
  } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { getModDisplayNames, getServerLoaders } from "../../../domain/catalog.js";
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import {
    formatSyncTime,
    t,
    tp,
    translateCategory,
    translateSideRequirement,
  } from "../../../i18n/index.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import McTooltip from "./McTooltip.svelte";
  import ModBookModal from "./ModBookModal.svelte";
  import ModIconPixel from "./ModIconPixel.svelte";
  import ModSlotGrid from "./ModSlotGrid.svelte";
  import { getCategoryPixelSprite, SIDE_RARITY_META } from "./pixelSprites.js";
  import ServerSidebar from "./ServerSidebar.svelte";

  let {
    store,
    locale,
    onOpenSettings,
    onOpenCommandPalette,
  }: {
    store: CatalogStore;
    locale: Locale;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
  } = $props();

  const summaryText = $derived.by(() => {
    const srv = store.activeServer;
    if (!srv) return "";
    if (!store.isActiveHybrid) return tp(locale, "header.singleSummary", srv.mods.length);
    return t(locale, "header.hybridSummary", {
      total: srv.mods.length,
      modsText: tp(
        locale,
        "header.modsCount",
        srv.mods.filter((m) => m.kind !== "plugin").length,
      ),
      pluginsText: tp(
        locale,
        "header.pluginsCount",
        srv.mods.filter((m) => m.kind === "plugin").length,
      ),
    });
  });

  const syncedText = $derived(
    store.activeServer
      ? t(locale, "header.lastSynced", {
          time: formatSyncTime(store.activeServer.lastSyncedAt, locale),
        })
      : "",
  );

  let searchInputRef = $state<HTMLInputElement | null>(null);

  export function focusSearch(): void {
    searchInputRef?.focus();
    searchInputRef?.select();
  }

  let hoveredMod = $state<ModItem | null>(null);
  let hoveredAnchor = $state<HTMLElement | null>(null);
  let selectedModId = $state<string | null>(null);
  let showSlotNames = $state(false);
  let modsCollapsed = $state(false);
  let pluginsCollapsed = $state(false);

  const TOOLTIP_HIDE_GRACE_MS = 120;
  let tooltipHideTimer: ReturnType<typeof setTimeout> | undefined;

  let scrollContainer = $state<HTMLDivElement | null>(null);
  let modSectionEl = $state<HTMLElement | null>(null);
  let pluginSectionEl = $state<HTMLElement | null>(null);
  let portCopied = $state(false);
  let portCopyTimer: ReturnType<typeof setTimeout> | undefined;

  let lastServerId = "";

  $effect(() => {
    const srvId = store.activeServer?.id ?? "";
    if (srvId !== lastServerId) {
      lastServerId = srvId;
      cancelTooltipHide();
      hoveredMod = null;
      hoveredAnchor = null;
      selectedModId = null;
      modsCollapsed = false;
      pluginsCollapsed = false;
      portCopied = false;
      if (portCopyTimer) {
        clearTimeout(portCopyTimer);
        portCopyTimer = undefined;
      }
      scrollContainer?.scrollTo({ top: 0 });
    }
  });

  onDestroy(() => {
    if (portCopyTimer) clearTimeout(portCopyTimer);
    cancelTooltipHide();
  });

  async function handleCopyPort(): Promise<void> {
    if (!(await store.copyServerPort())) return;
    portCopied = true;
    if (portCopyTimer) clearTimeout(portCopyTimer);
    portCopyTimer = setTimeout(() => {
      portCopied = false;
      portCopyTimer = undefined;
    }, 2000);
  }

  const activeBookIndex = $derived.by(() => {
    if (!selectedModId) return -1;
    return store.filteredMods.findIndex((m) => m.id === selectedModId);
  });

  const activeBookMod = $derived(
    activeBookIndex >= 0 ? (store.filteredMods[activeBookIndex] ?? null) : null,
  );

  const inspectMod = $derived(hoveredMod ?? activeBookMod ?? store.filteredMods[0] ?? null);

  function cancelTooltipHide(): void {
    if (tooltipHideTimer) {
      clearTimeout(tooltipHideTimer);
      tooltipHideTimer = undefined;
    }
  }

  function scheduleTooltipHide(): void {
    cancelTooltipHide();
    tooltipHideTimer = setTimeout(() => {
      tooltipHideTimer = undefined;
      hoveredMod = null;
      hoveredAnchor = null;
    }, TOOLTIP_HIDE_GRACE_MS);
  }

  function handleSlotHover(mod: ModItem, anchor: HTMLElement): void {
    cancelTooltipHide();
    hoveredMod = mod;
    hoveredAnchor = anchor;
  }

  function handleSlotLeave(mod: ModItem): void {
    if (hoveredMod?.id === mod.id) {
      scheduleTooltipHide();
    }
  }

  function handleSlotSelect(mod: ModItem): void {
    cancelTooltipHide();
    hoveredMod = null;
    hoveredAnchor = null;
    selectedModId = mod.id;
  }

  function stepBook(delta: number): void {
    const total = store.filteredMods.length;
    if (total === 0 || activeBookIndex < 0) return;
    const nextIndex = (activeBookIndex + delta + total) % total;
    selectedModId = store.filteredMods[nextIndex]?.id ?? null;
  }

  function jumpToSection(target: "mod" | "plugin"): void {
    const behavior: ScrollBehavior = window.matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "auto"
      : "smooth";
    if (target === "mod") {
      modsCollapsed = false;
      modSectionEl?.scrollIntoView({ behavior, block: "start" });
    } else {
      pluginsCollapsed = false;
      pluginSectionEl?.scrollIntoView({ behavior, block: "start" });
    }
  }
</script>

<div class="mc-root mc-dirt-bg h-full w-full min-h-0 min-w-0 overflow-hidden text-[12px] leading-[18px] text-[#3F3F3F]">
  <div class="mx-auto flex h-full max-w-[1640px] flex-col gap-4 p-4 lg:flex-row">
    <ServerSidebar {store} {locale} />

    <main class="flex min-h-0 min-w-0 flex-1 flex-col gap-3">
      {#if store.activeServer}
        {@const srv = store.activeServer}
        {@const loaders = getServerLoaders(srv)}
        {@const modLoader = loaders.find((l) => l.kind === "mod")?.name ?? t(locale, "table.modsLabel")}
        {@const pluginLoader = loaders.find((l) => l.kind === "plugin")?.name ?? t(locale, "table.pluginsLabel")}
        {@const allCatActive = store.categoryFilters.length === 0}
        {@const allCatSprite = getCategoryPixelSprite("全部")}

        <!-- Top Server Header Plaque -->
        <header class="mc-gui-panel shrink-0 px-4 py-3">
          <div class="flex flex-wrap items-center justify-between gap-3">
            <div class="min-w-0 space-y-1.5">
              <div class="flex flex-wrap items-center gap-2">
                <h2 class="text-[24px] leading-[28px] text-[#262626]">{srv.name}</h2>
                {#each loaders as loader (`${loader.kind}:${loader.name}`)}
                  <span
                    class={[
                      "inline-flex items-center gap-1 border-2 border-[#000000] px-2 py-0.5 text-[12px] leading-[14px] text-white mc-text-shadow",
                      loader.kind === "plugin" ? "bg-[#7A3FA8]" : "bg-[#2C7F9E]",
                    ].join(" ")}
                  >
                    <LoaderIcon name={loader.name} size="xs" />
                    {loader.name}
                  </span>
                {/each}
                <span
                  class="border-2 border-[#373737] bg-[#8B8B8B] px-2 py-0.5 text-[12px] leading-[14px] text-white mc-text-shadow"
                >
                  MC {srv.mcVersion}
                </span>
              </div>

              <div class="flex flex-wrap items-center gap-x-4 gap-y-1 text-[12px] leading-[16px] text-[#4E4E4E]">
                <span>{summaryText}</span>
                <time datetime={srv.lastSyncedAt}>{syncedText}</time>
              </div>
            </div>

            <!-- Header Action Buttons -->
            <div class="flex flex-wrap items-center gap-2">
              {#if srv.port != null}
                <button
                  type="button"
                  onclick={() => void handleCopyPort()}
                  aria-label={t(locale, "header.copyPortAria", { port: srv.port })}
                  data-tooltip={portCopied
                  ? t(locale, "header.portCopiedTooltip")
                  : t(locale, "header.copyPortTooltip")}
                  class="mc-btn-stone flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px] text-white"
                >
                  <span>{t(locale, "header.portLabel")} {srv.port}</span>
                  {#if portCopied}
                    <Check class="size-3.5 text-[#55FF55]" aria-hidden="true" />
                  {:else}
                    <Copy class="size-3.5 text-[#FFFF55]" aria-hidden="true" />
                  {/if}
                </button>
              {/if}

              <button
                type="button"
                disabled={store.filteredMods.length === 0}
                onclick={() => store.exportFiltered("text")}
                class="mc-btn-stone flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px] text-white disabled:opacity-45"
              >
                <Download class="size-3.5" aria-hidden="true" />
                <span>{t(locale, "export.textButton")}</span>
              </button>

              <button
                type="button"
                disabled={store.filteredMods.length === 0}
                onclick={() => store.exportFiltered("markdown")}
                class="mc-btn-stone flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px] text-white disabled:opacity-45"
              >
                <FileText class="size-3.5" aria-hidden="true" />
                <span>{t(locale, "export.markdownButton")}</span>
              </button>

              {#if onOpenCommandPalette}
                <button
                  type="button"
                  onclick={onOpenCommandPalette}
                  aria-label={t(locale, "palette.title")}
                  data-tooltip={t(locale, "palette.title")}
                  data-tooltip-side="top"
                  class="mc-btn-stone flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px] text-white"
                >
                  <Terminal class="size-3.5" aria-hidden="true" />
                  <span>{t(locale, "palette.title")}</span>
                </button>
              {/if}

              <button
                type="button"
                onclick={onOpenSettings}
                class="mc-btn-stone flex items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px] text-[#FFFF55]"
              >
                <Settings2 class="size-3.5" aria-hidden="true" />
                <span>{t(locale, "settings.open")}</span>
              </button>
            </div>
          </div>
        </header>

        <!-- Creative Inventory Section -->
        <div class="flex min-h-0 flex-1 flex-col">
          <nav
            aria-label={t(locale, "sidebar.categories")}
            class="flex shrink-0 flex-wrap items-end gap-1 px-1"
          >
            <button
              type="button"
              onclick={() => store.clearCategoryFilters()}
              aria-pressed={allCatActive}
              class={[
                "mc-creative-tab flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px]",
                allCatActive ? "mc-tab-active" : "mc-tab-idle",
              ].join(" ")}
            >
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                shape-rendering="crispEdges"
                aria-hidden="true"
              >
                {#each allCatSprite as r, i (`${r.x}:${r.y}:${i}`)}
                  <rect x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
                {/each}
              </svg>
              <span>{t(locale, "sidebar.all")}</span>
            </button>

            {#each store.availableCategories as cat (cat.id)}
              {@const active = store.categoryFilters.includes(cat.id)}
              {@const catSprite = getCategoryPixelSprite(cat.id)}
              <button
                type="button"
                onclick={() => store.toggleCategoryFilter(cat.id)}
                aria-pressed={active}
                class={[
                  "mc-creative-tab flex cursor-pointer items-center gap-1.5 px-2.5 py-1.5 text-[12px] leading-[16px]",
                  active ? "mc-tab-active" : "mc-tab-idle",
                ].join(" ")}
              >
                <svg
                  viewBox="0 0 16 16"
                  width="16"
                  height="16"
                  shape-rendering="crispEdges"
                  aria-hidden="true"
                >
                  {#each catSprite as r, i (`${r.x}:${r.y}:${i}`)}
                    <rect x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
                  {/each}
                </svg>
                <span>{translateCategory(cat.id, locale)}</span>
                <span class={active ? "text-[#555555]" : "text-[#DCDCDC]"}>{cat.count}</span>
              </button>
            {/each}

            {#if store.categoryFilters.length > 0}
              <button
                type="button"
                onclick={() => store.clearCategoryFilters()}
                class="ml-1 cursor-pointer border-2 border-[#000000] bg-[#6F6F6F] px-2 py-1.5 text-[12px] leading-[16px] text-[#FFFF55] hover:bg-[#6B7AC4]"
              >
                {t(locale, "sidebar.clear")}
              </button>
            {/if}
          </nav>

          <section class="mc-gui-panel relative z-10 flex min-h-0 flex-1 flex-col p-3.5">
            <div class="mb-3 flex shrink-0 flex-wrap items-center justify-between gap-2.5">
              <search class="flex min-w-[260px] flex-1 items-center gap-2">
                <span class="shrink-0 text-[12px] leading-[16px] text-[#3F3F3F]">
                  {t(locale, "pixel.search")}
                </span>
                <div class="mc-search-box relative flex flex-1 items-center">
                  <Search class="ml-2 size-3.5 shrink-0 text-[#AAAAAA]" aria-hidden="true" />
                  <input
                    bind:this={searchInputRef}
                    type="search"
                    bind:value={store.searchQuery}
                    placeholder={store.isActiveHybrid
                    ? t(locale, "toolbar.searchPlaceholderHybrid")
                    : t(locale, "toolbar.searchPlaceholder")}
                    aria-label={t(
                      locale,
                      store.isActiveHybrid ? "toolbar.searchLabelHybrid" : "toolbar.searchLabel",
                    )}
                    class="w-full bg-transparent px-2 py-1.5 text-[12px] leading-[16px] text-white placeholder-[#777777] focus:outline-none"
                  />
                  {#if store.searchQuery.length > 0}
                    <button
                      type="button"
                      onclick={() => (store.searchQuery = "")}
                      aria-label={t(locale, "toolbar.clearSearch")}
                      class="mr-1.5 flex min-h-6 min-w-6 cursor-pointer items-center justify-center p-0.5 text-[#AAAAAA] hover:text-white"
                    >
                      <X class="size-3.5" aria-hidden="true" />
                    </button>
                  {/if}
                </div>
              </search>

              <div class="flex flex-wrap items-center gap-1.5">
                {#if store.isActiveHybrid}
                  <button
                    type="button"
                    onclick={() => jumpToSection("mod")}
                    class="mc-btn-stone px-2.5 py-1.5 text-[12px] leading-[16px] text-[#55FFFF]"
                  >
                    {t(locale, "toolbar.modsJump", { count: store.filteredModItems.length })}
                  </button>
                  <button
                    type="button"
                    onclick={() => jumpToSection("plugin")}
                    class="mc-btn-stone px-2.5 py-1.5 text-[12px] leading-[16px] text-[#DF9EFF]"
                  >
                    {t(locale, "toolbar.pluginsJump", { count: store.filteredPluginItems.length })}
                  </button>
                {:else}
                  <span
                    class="border-2 border-[#555555] bg-[#A8A8A8] px-2 py-1 text-[12px] leading-[16px] text-[#2B2B2B]"
                  >
                    {
                      t(locale, "toolbar.showingCount", {
                        shown: store.filteredMods.length,
                        total: srv.mods.length,
                      })
                    }
                  </span>
                {/if}

                <button
                  type="button"
                  onclick={() => store.toggleSort("name")}
                  class={[
                    "flex items-center gap-1 px-2.5 py-1.5 text-[12px] leading-[16px]",
                    store.sortBy === "name" ? "mc-btn-active text-[#FFFF55]" : "mc-btn-stone text-white",
                  ].join(" ")}
                >
                  {#if store.sortBy === "name"}
                    {#if store.sortDir === "asc"}
                      <ArrowUp class="size-3.5" aria-hidden="true" />
                    {:else}
                      <ArrowDown class="size-3.5" aria-hidden="true" />
                    {/if}
                  {:else}
                    <ArrowUpDown class="size-3.5" aria-hidden="true" />
                  {/if}
                  <span>{t(locale, "toolbar.sortName")}</span>
                </button>

                <button
                  type="button"
                  onclick={() => store.toggleSort("side")}
                  class={[
                    "flex items-center gap-1 px-2.5 py-1.5 text-[12px] leading-[16px]",
                    store.sortBy === "side" ? "mc-btn-active text-[#FFFF55]" : "mc-btn-stone text-white",
                  ].join(" ")}
                >
                  {#if store.sortBy === "side"}
                    {#if store.sortDir === "asc"}
                      <ArrowUp class="size-3.5" aria-hidden="true" />
                    {:else}
                      <ArrowDown class="size-3.5" aria-hidden="true" />
                    {/if}
                  {:else}
                    <ArrowUpDown class="size-3.5" aria-hidden="true" />
                  {/if}
                  <span>{t(locale, "toolbar.sortSide")}</span>
                </button>

                <button
                  type="button"
                  onclick={() => (showSlotNames = !showSlotNames)}
                  aria-pressed={showSlotNames}
                  class={[
                    "px-2.5 py-1.5 text-[12px] leading-[16px]",
                    showSlotNames ? "mc-btn-active text-[#FFFF55]" : "mc-btn-stone text-white",
                  ].join(" ")}
                >
                  {
                    t(
                      locale,
                      showSlotNames ? "pixel.hideNames" : "pixel.showNames",
                    )
                  }
                </button>
              </div>
            </div>

            <div class="mb-2.5 flex shrink-0 flex-wrap items-center gap-x-4 gap-y-1 bg-[#100010] px-2.5 py-1 text-[12px] leading-[16px]">
              <span class="text-[#888888]">
                {t(locale, "pixel.rarityLegend")}
              </span>
              {#each (["both_required", "server_only", "client_optional", "client_only", "unknown"] as const) as sideKey (sideKey)}
                {@const meta = SIDE_RARITY_META[sideKey]}
                <span class="inline-flex items-center gap-1.5">
                  <span
                    class="inline-block h-[8px] w-[8px] border border-black"
                    style={`background:${meta.pipBg};`}
                    aria-hidden="true"
                  ></span>
                  <span style={`color:${meta.color};`}>
                    {translateSideRequirement(sideKey, locale)}
                  </span>
                </span>
              {/each}
            </div>

            <div
              bind:this={scrollContainer}
              class="mc-gui-scroll min-h-0 flex-1 overflow-y-auto pr-1"
            >
              {#if store.filteredMods.length === 0}
                <div class="flex h-full min-h-[240px] flex-col items-center justify-center gap-3 border-2 border-[#373737] bg-[#8B8B8B] p-8 text-center">
                  <div class="mc-text-shadow text-[24px] leading-[28px] text-white">
                    {t(locale, "pixel.emptyInventory")}
                  </div>
                  <p class="mc-text-shadow text-[12px] leading-[18px] text-[#E0E0E0]">
                    {
                      store.isActiveHybrid
                      ? t(locale, "list.emptyHybrid")
                      : t(locale, "list.emptyMods")
                    }
                  </p>
                  <button
                    type="button"
                    onclick={() => store.resetFilters()}
                    class="mc-btn-stone flex items-center gap-1.5 px-4 py-2 text-[12px] leading-[16px] text-[#FFFF55]"
                  >
                    <RotateCcw class="size-3.5" aria-hidden="true" />
                    <span>{t(locale, "list.resetFilters")}</span>
                  </button>
                </div>
              {:else if store.isActiveHybrid}
                <div class="space-y-4">
                  <section bind:this={modSectionEl} class="space-y-1.5">
                    <button
                      type="button"
                      onclick={() => (modsCollapsed = !modsCollapsed)}
                      aria-expanded={!modsCollapsed}
                      class="flex w-full cursor-pointer items-center justify-between border-2 border-[#373737] bg-[#A8A8A8] px-3 py-1.5 text-left hover:bg-[#B4B4B4]"
                    >
                      <span
                        class="flex items-center gap-2 text-[12px] leading-[16px] text-[#262626]"
                      >
                        {#if modsCollapsed}
                          <ChevronRight class="size-4" aria-hidden="true" />
                        {:else}
                          <ChevronDown class="size-4" aria-hidden="true" />
                        {/if}
                        <span>{t(locale, "table.modsLabel")}</span>
                        <span
                          class="inline-flex items-center gap-1 bg-[#2C7F9E] px-1.5 py-0.5 text-[12px] leading-[12px] text-white mc-text-shadow"
                        >
                          <LoaderIcon name={modLoader} size="xs" />
                          {modLoader}
                        </span>
                      </span>
                      <span
                        class="bg-[#2C7F9E] px-2 py-0.5 text-[12px] leading-[14px] text-white mc-text-shadow"
                      >
                        {store.filteredModItems.length}
                      </span>
                    </button>

                    {#if !modsCollapsed}
                      {#if store.filteredModItems.length > 0}
                        <ModSlotGrid
                          items={store.filteredModItems}
                          selectedModId={activeBookMod?.id ?? null}
                          showNames={showSlotNames}
                          {locale}
                          onHover={handleSlotHover}
                          onLeave={handleSlotLeave}
                          onSelect={handleSlotSelect}
                        />
                      {:else}
                        <div class="border-2 border-[#373737] bg-[#8B8B8B] p-4 text-center text-[12px] text-white mc-text-shadow">
                          {t(locale, "list.emptyMods")}
                        </div>
                      {/if}
                    {/if}
                  </section>

                  <section bind:this={pluginSectionEl} class="mc-chest-box p-2.5">
                    <button
                      type="button"
                      onclick={() => (pluginsCollapsed = !pluginsCollapsed)}
                      aria-expanded={!pluginsCollapsed}
                      class="mc-chest-header mb-2 flex w-full cursor-pointer items-center justify-between px-3 py-2 text-left"
                    >
                      <span
                        class="flex items-center gap-2 text-[12px] leading-[16px] text-white mc-text-shadow"
                      >
                        {#if pluginsCollapsed}
                          <ChevronRight class="size-4" aria-hidden="true" />
                        {:else}
                          <ChevronDown class="size-4" aria-hidden="true" />
                        {/if}
                        <span
                          class="inline-block h-[12px] w-[10px] border border-black bg-[#E8BA46]"
                          aria-hidden="true"
                        ></span>
                        <span>{t(locale, "table.pluginsLabel")}</span>
                        <span
                          class="inline-flex items-center gap-1 bg-[#7A3FA8] px-1.5 py-0.5 text-[12px] leading-[12px] text-white mc-text-shadow"
                        >
                          <LoaderIcon name={pluginLoader} size="xs" />
                          {pluginLoader}
                        </span>
                        <span
                          class="bg-[#55FF55] px-1.5 py-0.5 text-[12px] leading-[12px] text-[#102610]"
                          style="text-shadow:none;"
                        >
                          {t(locale, "list.serverOnlyNote")}
                        </span>
                      </span>
                      <span
                        class="bg-[#7A3FA8] px-2 py-0.5 text-[12px] leading-[14px] text-white mc-text-shadow"
                      >
                        {store.filteredPluginItems.length}
                      </span>
                    </button>

                    {#if !pluginsCollapsed}
                      {#if store.filteredPluginItems.length > 0}
                        <ModSlotGrid
                          items={store.filteredPluginItems}
                          selectedModId={activeBookMod?.id ?? null}
                          showNames={showSlotNames}
                          {locale}
                          onHover={handleSlotHover}
                          onLeave={handleSlotLeave}
                          onSelect={handleSlotSelect}
                        />
                      {:else}
                        <div class="border-2 border-[#373737] bg-[#8B8B8B] p-4 text-center text-[12px] text-white mc-text-shadow">
                          {t(locale, "list.emptyHybrid")}
                        </div>
                      {/if}
                    {/if}
                  </section>
                </div>
              {:else}
                <ModSlotGrid
                  items={store.filteredMods}
                  selectedModId={activeBookMod?.id ?? null}
                  showNames={showSlotNames}
                  {locale}
                  onHover={handleSlotHover}
                  onLeave={handleSlotLeave}
                  onSelect={handleSlotSelect}
                />
              {/if}
            </div>

            <!-- Persistent Hotbar Inspect Strip -->
            <footer class="mt-3 flex shrink-0 items-center justify-between gap-3 border-2 border-[#000000] bg-[#1D1D1D] px-3 py-2">
              {#if inspectMod}
                {@const rarity = SIDE_RARITY_META[inspectMod.side]}
                {@const inspectNames = getModDisplayNames(inspectMod, locale)}
                <div class="flex min-w-0 items-center gap-2.5">
                  <div class="flex h-[32px] w-[32px] shrink-0 items-center justify-center border border-[#555555] bg-[#8B8B8B]">
                    <ModIconPixel mod={inspectMod} size={24} />
                  </div>
                  <div class="min-w-0">
                    <div class="flex flex-wrap items-baseline gap-2">
                      <span
                        class="truncate text-[12px] leading-[16px]"
                        style={`color:${rarity.color};`}
                      >
                        {inspectNames.primary}
                      </span>
                      {#if inspectNames.secondary}
                        <span class="truncate text-[12px] leading-[16px] text-[#AAAAAA]">
                          {inspectNames.secondary}
                        </span>
                      {/if}
                      <span class="text-[12px] leading-[16px] text-[#789BFF]">
                        v{inspectMod.version}
                      </span>
                    </div>
                    <div class="truncate text-[12px] leading-[16px] text-[#CCCCCC]">
                      {inspectMod.description ?? inspectMod.filename}
                    </div>
                  </div>
                </div>
                <button
                  type="button"
                  onclick={() => {
                    if (inspectMod) handleSlotSelect(inspectMod);
                  }}
                  class="mc-btn-stone shrink-0 px-3 py-1 text-[12px] leading-[16px] text-[#FFFF55]"
                >
                  {t(locale, "pixel.openCodex")}
                </button>
              {:else}
                <span class="text-[12px] leading-[16px] text-[#AAAAAA]">
                  {t(locale, "pixel.footerHint")}
                </span>
              {/if}
            </footer>
          </section>
        </div>
      {/if}
    </main>
  </div>

  <McTooltip
    mod={activeBookMod ? null : hoveredMod}
    anchorEl={activeBookMod ? null : hoveredAnchor}
    {locale}
    onPointerEnter={cancelTooltipHide}
    onPointerLeave={scheduleTooltipHide}
  />

  <ModBookModal
    mod={activeBookMod}
    index={activeBookIndex}
    total={store.filteredMods.length}
    {locale}
    onClose={() => (selectedModId = null)}
    onPrev={() => stepBook(-1)}
    onNext={() => stepBook(1)}
  />
</div>

<style>
.mc-root {
  font-family: "Fusion Pixel 12px Proportional SC", monospace;
  -webkit-font-smoothing: none;
  font-smooth: never;
  font-synthesis: none;
}

.mc-dirt-bg {
  background-color: #1f160f;
  background-image:
    radial-gradient(ellipse at center, rgba(28, 20, 14, 0.1) 0%, rgba(8, 5, 3, 0.72) 100%),
    repeating-linear-gradient(
      90deg,
      rgba(255, 220, 180, 0.03) 0px,
      rgba(255, 220, 180, 0.03) 4px,
      transparent 4px,
      transparent 12px,
      rgba(0, 0, 0, 0.14) 12px,
      rgba(0, 0, 0, 0.14) 16px
    ),
    repeating-linear-gradient(
      0deg,
      rgba(255, 210, 170, 0.03) 0px,
      rgba(255, 210, 170, 0.03) 4px,
      transparent 4px,
      transparent 12px,
      rgba(0, 0, 0, 0.16) 12px,
      rgba(0, 0, 0, 0.16) 16px
    ),
    repeating-conic-gradient(
      from 0deg at 50% 50%,
      #261b13 0% 25%,
      #1c130d 25% 50%,
      #2b1f16 50% 75%,
      #211710 75% 100%
    );
  background-size:
    100% 100%,
    64px 64px,
    64px 64px,
    32px 32px;
}

.mc-text-shadow {
  text-shadow: 2px 2px 0 #3f3f3f;
}

.mc-gui-panel {
  background: #c6c6c6;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #ffffff,
    inset -2px -2px 0 #555555;
}

.mc-btn-stone {
  cursor: pointer;
  background: #6f6f6f;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #a8a8a8,
    inset -2px -2px 0 #484848;
  text-shadow: 2px 2px 0 #3f3f3f;
}

.mc-btn-stone:hover:not(:disabled),
.mc-btn-stone:focus-visible:not(:disabled) {
  background: #6b7ac4;
  box-shadow:
    inset 2px 2px 0 #9aa9f0,
    inset -2px -2px 0 #424f8f;
  outline: none;
}

.mc-btn-stone:active:not(:disabled) {
  transform: translateY(1px);
}

.mc-btn-stone:disabled {
  cursor: not-allowed;
}

.mc-btn-active {
  cursor: pointer;
  background: #3d4d34;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #232d1e,
    inset -2px -2px 0 #6b885c;
  text-shadow: 2px 2px 0 #1d2618;
}

.mc-btn-active:hover,
.mc-btn-active:focus-visible {
  outline: 2px solid #ffff55;
  outline-offset: -4px;
}

.mc-creative-tab {
  position: relative;
  border: 2px solid #000000;
}

.mc-tab-idle {
  background: #777777;
  color: #ffffff;
  text-shadow: 1px 1px 0 #3f3f3f;
  box-shadow:
    inset 2px 2px 0 #a4a4a4,
    inset -2px -2px 0 #4d4d4d;
}

.mc-tab-idle:hover,
.mc-tab-idle:focus-visible {
  background: #8a94c4;
  color: #ffff55;
  outline: none;
}

.mc-tab-active {
  background: #c6c6c6;
  color: #1f1f1f;
  box-shadow:
    inset 2px 2px 0 #ffffff,
    inset -2px 0 0 #555555,
    inset 0 -3px 0 #ffff55;
}

.mc-search-box {
  background: #000000;
  border: 2px solid #a0a0a0;
  box-shadow: inset 2px 2px 0 #000000;
}

.mc-search-box:focus-within {
  border-color: #ffff55;
}

.mc-search-box:has(:focus-visible) {
  outline: 2px solid #ffff55;
  outline-offset: 2px;
}

.mc-search-box input::-webkit-search-cancel-button {
  display: none;
}

.mc-chest-box {
  background: #b8aa96;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #e0d3be,
    inset -2px -2px 0 #6e5a44;
}

.mc-chest-header {
  background: #7a5230;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #9f6f44,
    inset -2px -2px 0 #4d321b;
}

.mc-chest-header:hover,
.mc-chest-header:focus-visible {
  background: #8b5f39;
  outline: none;
}

.mc-gui-scroll::-webkit-scrollbar {
  width: 12px;
}

.mc-gui-scroll::-webkit-scrollbar-track {
  background: #373737;
  border: 2px solid #000000;
}

.mc-gui-scroll::-webkit-scrollbar-thumb {
  background: #c6c6c6;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #ffffff,
    inset -2px -2px 0 #555555;
}
</style>
