<script lang="ts">
  import { Boxes, ChevronDown, ChevronRight, Plug, X } from "@lucide/svelte";
  import { createVirtualizer } from "@tanstack/svelte-virtual";
  import { tick } from "svelte";
  import { get } from "svelte/store";
  import type { ServerCatalog } from "../../../domain/catalogSchema.js";
  import {
    getModDisplayNames,
    getServerDisplayName,
    hasModLocalizedZhName,
  } from "../../../domain/localize/names.js";
  import type { SortDir, SortField } from "../../../domain/ordering.js";
  import type { SideTag } from "../../../domain/side.js";
  import { t, translateSideTag } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { hasLoaderIcon } from "../../shared/loaderIcons.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import { paletteShortcutLabel } from "../../shared/shortcutLabels.js";
  import { resolveServerBlockIcon } from "../../views/minecraft/state.js";
  import type { McPopoverKind, McRailEntry } from "../../views/minecraft/types.js";
  import LoaderIcon from "../LoaderIcon.svelte";
  import McModIcon from "./McModIcon.svelte";
  import McPixelIcon from "./McPixelIcon.svelte";
  import McSideBadge from "./McSideBadge.svelte";

  let {
    store,
    activeServer,
    entries,
    selectedModId,
    openPopover,
    popoverId,
    controlsRowEl = $bindable<HTMLElement | null>(null),
    filterBtnEl = $bindable<HTMLButtonElement | null>(null),
    sortBtnEl = $bindable<HTMLButtonElement | null>(null),
    onSelectMod,
    onTogglePopover,
    onToggleGroup,
    onJumpToGroup,
    onOpenServers,
    onOpenCommandPalette,
    onPrefetchCommandPalette,
    onPrefetchFilterView,
    onOpenOptions,
  }: {
    store: CatalogStore;
    activeServer: ServerCatalog | null;
    entries: readonly McRailEntry[];
    selectedModId: string | null;
    openPopover: McPopoverKind;
    popoverId: string;
    controlsRowEl?: HTMLElement | null;
    filterBtnEl?: HTMLButtonElement | null;
    sortBtnEl?: HTMLButtonElement | null;
    onSelectMod: (modId: string) => void;
    onTogglePopover: (kind: Exclude<McPopoverKind, null>) => void;
    onToggleGroup: (group: "mod" | "plugin") => void;
    onJumpToGroup: (group: "mod" | "plugin") => void;
    onOpenServers: () => void;
    onOpenCommandPalette: () => void;
    onPrefetchCommandPalette?: () => void;
    onPrefetchFilterView?: () => void;
    onOpenOptions: () => void;
  } = $props();

  const isMac = isMacPlatform();
  let listEl = $state<HTMLDivElement | null>(null);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let lastServerId = "";

  export function focusSearch(): void {
    searchInputEl?.focus();
    searchInputEl?.select();
  }

  export function scrollToGroup(group: "mod" | "plugin"): void {
    const idx = entries.findIndex((entry) => entry.kind === "header" && entry.group === group);
    if (idx < 0) return;
    get(virtualizer).scrollToIndex(idx, { align: "start" });
  }

  const locale = $derived(store.locale);
  const settings = $derived(store.settings);
  const isCompact = $derived(settings.listDensity === "compact");
  const hasFilter = $derived(store.sideFilters.length > 0 || store.categoryFilters.length > 0);
  const hasCustomSort = $derived(store.sortBy !== "name" || store.sortDir !== "asc");
  const hasPaletteQuery = $derived(store.paletteQuery.trim().length > 0);

  function sortFieldLabel(field: SortField): string {
    if (field === "side") return t(locale, "toolbar.sortSide");
    if (field === "version") return t(locale, "minecraft.sortVersion");
    return t(locale, "toolbar.sortName");
  }

  function sortDirArrow(dir: SortDir): string {
    return dir === "asc" ? "↑" : "↓";
  }

  const estimateHeight = $derived(isCompact ? 34 : 46);

  const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: 0,
    getScrollElement: () => listEl,
    initialRect: { width: 320, height: 520 },
    estimateSize: () => 46,
    overscan: 10,
    getItemKey: (index) => entries[index]?.key ?? index,
  });

  function measureRow(
    node: HTMLDivElement,
    _index: number,
  ): { update(nextIndex: number): void; destroy(): void } {
    get(virtualizer).measureElement(node);
    return {
      update() {
        get(virtualizer).measureElement(node);
      },
      destroy() {
        get(virtualizer).measureElement(null);
      },
    };
  }

  $effect(() => {
    const instance = get(virtualizer) as unknown as {
      setOptions: (opts: unknown) => void;
    };
    const currentEntries = entries;
    const scrollEl = listEl;
    const est = estimateHeight;
    instance.setOptions({
      count: currentEntries.length,
      getScrollElement: () => scrollEl,
      estimateSize: () => est,
      overscan: 10,
      getItemKey: (index: number) => currentEntries[index]?.key ?? index,
    });
  });

  $effect(() => {
    const serverId = activeServer?.id ?? "";
    if (serverId !== lastServerId) {
      lastServerId = serverId;
      listEl?.scrollTo({ top: 0 });
    }
  });

  function handleListKeydown(event: KeyboardEvent): void {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const modPositions: { index: number; id: string }[] = [];
    for (let i = 0; i < entries.length; i += 1) {
      const entry = entries[i];
      if (entry.kind === "mod") {
        modPositions.push({ index: i, id: entry.mod.id });
      }
    }
    if (modPositions.length === 0) return;

    event.preventDefault();
    const currentPos = modPositions.findIndex((item) => item.id === selectedModId);
    let targetPos: number;
    if (event.key === "Home") {
      targetPos = 0;
    } else if (event.key === "End") {
      targetPos = modPositions.length - 1;
    } else if (event.key === "ArrowDown") {
      targetPos = currentPos < 0 ? 0 : Math.min(modPositions.length - 1, currentPos + 1);
    } else {
      targetPos = currentPos < 0 ? modPositions.length - 1 : Math.max(0, currentPos - 1);
    }
    const target = modPositions[targetPos];
    onSelectMod(target.id);
    get(virtualizer).scrollToIndex(target.index, { align: "auto" });
    void tick().then(() => {
      listEl?.querySelector<HTMLButtonElement>(`[data-index="${target.index}"] button`)?.focus();
    });
  }
</script>

<aside
  data-companion-surface="wall"
  class="mc-left-rail mc-dirt-outer"
>
  <div class="mc-rail-top">
    <button
      type="button"
      class="mc-rail-srv-btn"
      aria-label={t(locale, "minecraft.switchServer")}
      onclick={() => {
        onOpenServers();
      }}
    >
      {#if activeServer}
        <McPixelIcon kind={resolveServerBlockIcon(activeServer)} size={18} />
        <h1 class="mc-shadow mc-rail-srv-title">
          {getServerDisplayName(activeServer, locale)}
        </h1>
      {:else}
        <h1 class="mc-shadow mc-rail-srv-title">
          {t(locale, "app.title")}
        </h1>
      {/if}
    </button>
    {#if activeServer}
      <span class="mc-rail-count tabular-nums">
        {store.filteredMods.length} / {activeServer.mods.length}
      </span>
    {/if}
  </div>

  <div bind:this={controlsRowEl} class="mc-controls-row">
    <search class="mc-search-wrap">
      <input
        bind:this={searchInputEl}
        type="search"
        class="mc-input mc-search-input"
        aria-label={store.isActiveHybrid
        ? t(locale, "toolbar.searchLabelHybrid")
        : t(locale, "toolbar.searchLabel")}
        placeholder={store.isActiveHybrid
        ? t(locale, "toolbar.searchPlaceholderHybrid")
        : t(locale, "toolbar.searchPlaceholder")}
        bind:value={store.searchQuery}
      />
      {#if store.searchQuery}
        <button
          type="button"
          class="mc-search-clear"
          aria-label={t(locale, "toolbar.clearSearch")}
          onclick={() => (store.searchQuery = "")}
        >
          <McPixelIcon kind="x" size={12} />
        </button>
      {:else}
        <kbd aria-hidden="true" class="mc-kbd-hint mc-search-kbd">/</kbd>
      {/if}
    </search>

    <button
      bind:this={filterBtnEl}
      type="button"
      aria-label={t(locale, "minecraft.filterButton")}
      aria-expanded={openPopover === "filter"}
      aria-controls={openPopover === "filter" ? popoverId : undefined}
      class={[
        "mc-btn mc-btn-icon",
        openPopover === "filter" || hasFilter ? "mc-btn-active" : "",
      ].join(" ")}
      onclick={() => {
        onTogglePopover("filter");
      }}
    >
      <McPixelIcon kind="funnel" size={15} />
      {#if hasFilter}
        <span class="mc-btn-dot" aria-hidden="true"></span>
      {/if}
    </button>

    <button
      bind:this={sortBtnEl}
      type="button"
      aria-label={t(locale, "minecraft.sortButton")}
      aria-expanded={openPopover === "sort"}
      aria-controls={openPopover === "sort" ? popoverId : undefined}
      class={[
        "mc-btn mc-btn-icon",
        openPopover === "sort" || hasCustomSort ? "mc-btn-active" : "mc-btn-dark",
      ].join(" ")}
      onclick={() => {
        onTogglePopover("sort");
      }}
    >
      <McPixelIcon kind="sort" size={15} />
      {#if hasCustomSort}
        <span class="mc-btn-dot" aria-hidden="true"></span>
      {/if}
    </button>
  </div>

  {#if store.isActiveHybrid && (store.filteredModItems.length > 0 || store.filteredPluginItems.length > 0)}
    <div class="mc-hybrid-jumps">
      {#if store.filteredModItems.length > 0}
        <button
          type="button"
          class="mc-hybrid-jump-btn mc-hybrid-jump-mod"
          onclick={() => {
            onJumpToGroup("mod");
          }}
        >
          <Boxes class="mc-jump-icon" aria-hidden="true" />
          <span>{t(locale, "toolbar.modsJump", { count: store.filteredModItems.length })}</span>
        </button>
      {/if}
      {#if store.filteredPluginItems.length > 0}
        <button
          type="button"
          class="mc-hybrid-jump-btn mc-hybrid-jump-plugin"
          onclick={() => {
            onJumpToGroup("plugin");
          }}
        >
          <Plug class="mc-jump-icon" aria-hidden="true" />
          <span>{
            t(locale, "toolbar.pluginsJump", { count: store.filteredPluginItems.length })
          }</span>
        </button>
      {/if}
    </div>
  {/if}

  {#if hasFilter || hasCustomSort || hasPaletteQuery || store.hasActiveFilters}
    <div class="mc-active-chips">
      {#if hasPaletteQuery}
        <div class="mc-filter-view-chip-group">
          <button
            type="button"
            class="mc-filter-view-chip-open"
            onclick={() => {
              store.openFilterView();
            }}
            onpointerenter={onPrefetchFilterView}
            onfocus={onPrefetchFilterView}
          >
            {t(locale, "minecraft.openFilterView", { count: store.filterViewResults.length })}
          </button>
          <button
            type="button"
            class="mc-filter-view-chip-clear"
            aria-label={t(locale, "filterView.clear")}
            data-tooltip={t(locale, "filterView.clear")}
            data-tooltip-side="top"
            onclick={() => {
              store.exitFilterView(true);
            }}
          >
            <X class="mc-chip-clear-icon" aria-hidden="true" />
          </button>
        </div>
      {/if}

      {#each store.sideFilters as side (side)}
        {@const sideLabel = translateSideTag(side as SideTag, locale)}
        {@const chipText = t(locale, "minecraft.chipSide", { value: sideLabel })}
        <button
          type="button"
          class="mc-filter-chip"
          aria-label={t(locale, "minecraft.removeFilter", { label: chipText })}
          onclick={() => {
            store.toggleSideFilter(side);
          }}
        >
          <span>{chipText} ×</span>
        </button>
      {/each}

      {#each store.categoryFilters as catId (catId)}
        {@const catLabel = store.availableCategories.find((c) => c.id === catId)?.label ?? catId}
        {@const chipText = t(locale, "minecraft.chipCategory", { value: catLabel })}
        <button
          type="button"
          class="mc-filter-chip"
          aria-label={t(locale, "minecraft.removeFilter", { label: chipText })}
          onclick={() => {
            store.toggleCategoryFilter(catId);
          }}
        >
          <span>{chipText} ×</span>
        </button>
      {/each}

      {#if hasCustomSort}
        {@const chipText = t(locale, "minecraft.chipSort", {
          field: sortFieldLabel(store.sortBy),
          dir: sortDirArrow(store.sortDir),
        })}
        <button
          type="button"
          class="mc-filter-chip"
          aria-label={t(locale, "minecraft.removeFilter", { label: chipText })}
          onclick={() => {
            store.setSort("name", "asc");
          }}
        >
          <span>{chipText} ×</span>
        </button>
      {/if}

      {#if store.hasActiveFilters || hasCustomSort}
        <button
          type="button"
          class="mc-filter-chip mc-filter-reset-chip"
          onclick={() => {
            store.resetFilters();
            store.setSort("name", "asc");
          }}
        >
          {t(locale, "toolbar.reset")}
        </button>
      {/if}
    </div>
  {/if}

  <div
    bind:this={listEl}
    data-companion-scroll=""
    class="mc-mod-list mc-dirt-recessed mc-scroll"
  >
    {#if entries.length === 0}
      <div class="mc-empty-list">
        <p class="mc-empty-list-msg">
          {t(locale, store.isActiveHybrid ? "list.emptyHybrid" : "list.emptyMods")}
        </p>
        {#if store.hasActiveFilters}
          <button
            type="button"
            class="mc-btn mc-btn-xs"
            onclick={() => {
              store.resetFilters();
            }}
          >
            {t(locale, "list.resetFilters")}
          </button>
        {/if}
      </div>
    {:else}
      <div style={`position:relative;width:100%;height:${$virtualizer.getTotalSize()}px;`}>
        {#each $virtualizer.getVirtualItems() as virtualRow (virtualRow.key)}
          {@const entry = entries[virtualRow.index]}
          {#if entry}
            <div
              data-index={virtualRow.index}
              use:measureRow={virtualRow.index}
              style={`position:absolute;top:0;left:0;width:100%;transform:translateY(${virtualRow.start}px);padding-bottom:2px;`}
            >
              {#if entry.kind === "header"}
                <button
                  type="button"
                  aria-expanded={!entry.collapsed}
                  class={[
                    "mc-group-header",
                    entry.group === "plugin"
                      ? "mc-group-header-plugin"
                      : "mc-group-header-mod",
                  ].join(" ")}
                  onclick={() => {
                    onToggleGroup(entry.group);
                  }}
                  onkeydown={handleListKeydown}
                >
                  <span class="mc-group-header-left">
                    {#if entry.collapsed}
                      <ChevronRight class="mc-group-chevron" aria-hidden="true" />
                    {:else}
                      <ChevronDown class="mc-group-chevron" aria-hidden="true" />
                    {/if}
                    {#if hasLoaderIcon(entry.loader)}
                      <LoaderIcon name={entry.loader} size="xs" />
                    {:else if entry.group === "plugin"}
                      <Plug class="mc-jump-icon" aria-hidden="true" />
                    {:else}
                      <Boxes class="mc-jump-icon" aria-hidden="true" />
                    {/if}
                    <span>
                      {
                        t(
                          locale,
                          entry.group === "plugin" ? "list.pluginsSection" : "list.modsSection",
                          { loader: entry.loader },
                        )
                      }
                    </span>
                    <span class="tabular-nums mc-group-count">{entry.count}</span>
                  </span>
                  {#if entry.group === "plugin"}
                    <span class="mc-group-note">{t(locale, "list.serverOnlyNote")}</span>
                  {/if}
                </button>
              {:else}
                {@const mod = entry.mod}
                {@const names = getModDisplayNames(mod, locale)}
                {@const missingZh =
                locale === "zh-CN" && settings.showMissingZhBadge && !hasModLocalizedZhName(mod)}
                {@const showSub =
                (settings.showSecondaryName && Boolean(names.secondary)) || settings.showVersion}
                <button
                  type="button"
                  data-companion-surface="row"
                  aria-current={selectedModId === mod.id ? "true" : undefined}
                  class={[
                    "mc-mod-row",
                    isCompact ? "mc-compact" : "",
                    selectedModId === mod.id ? "mc-selected" : "",
                  ].join(" ")}
                  onclick={() => {
                    onSelectMod(mod.id);
                  }}
                  onkeydown={handleListKeydown}
                >
                  {#if settings.showModIcons}
                    <McModIcon
                      iconUrl={mod.iconUrl}
                      name={names.primary}
                      seed={mod.modId || mod.id}
                      size={isCompact ? 22 : 28}
                    />
                  {/if}
                  <div class="mc-mod-row-body">
                    <div class="mc-mod-row-title-line">
                      <span
                        data-tooltip={names.primary}
                        data-tooltip-overflow=""
                        class="mc-mod-row-name"
                      >
                        {names.primary}
                      </span>
                      {#if !entry.isPlugin && settings.showSideBadges}
                        <McSideBadge
                          side={mod.side}
                          activeSides={store.sideFilters}
                          {locale}
                          compact
                        />
                      {/if}
                      {#if missingZh}
                        <span class="mc-badge mc-badge-unknown">
                          {t(locale, "mod.missingZhBadge")}
                        </span>
                      {/if}
                    </div>
                    {#if showSub}
                      <div class="mc-mod-row-sub">
                        {#if settings.showSecondaryName && names.secondary}
                          <span>{names.secondary}</span>
                        {/if}
                        {#if settings.showSecondaryName && names.secondary && settings.showVersion}
                          <span> · </span>
                        {/if}
                        {#if settings.showVersion}
                          <span class="mc-mod-row-ver">v{mod.version}</span>
                        {/if}
                      </div>
                    {/if}
                  </div>
                </button>
              {/if}
            </div>
          {/if}
        {/each}
      </div>
    {/if}
  </div>

  <div class="mc-rail-bottom">
    <button
      type="button"
      class="mc-btn mc-rail-server-switch"
      onclick={() => {
        onOpenServers();
      }}
    >
      {t(locale, "minecraft.switchServerCount", { count: store.servers.length })}
    </button>
    <div class="mc-rail-bottom-utils">
      <button
        type="button"
        class="mc-btn mc-btn-sm mc-btn-dark"
        onclick={() => {
          onOpenOptions();
        }}
      >
        <McPixelIcon kind="gear" size={13} />
        <span>{t(locale, "settings.open")}</span>
      </button>
      <button
        type="button"
        class="mc-btn mc-btn-sm mc-btn-dark mc-rail-palette-btn"
        onclick={() => {
          onOpenCommandPalette();
        }}
        onpointerenter={onPrefetchCommandPalette}
        onfocus={onPrefetchCommandPalette}
      >
        <span class="mc-rail-palette-label">
          <McPixelIcon kind="terminal" size={13} />
          <span>{t(locale, "palette.title")}</span>
        </span>
        <kbd class="mc-kbd-hint mc-rail-palette-kbd">
          {paletteShortcutLabel(isMac)}
        </kbd>
      </button>
    </div>
  </div>
</aside>
