<script lang="ts">
  import { ArrowUpRight, Boxes, ChevronDown, ChevronRight, Plug } from "@lucide/svelte";
  import { createVirtualizer } from "@tanstack/svelte-virtual";
  import { tick, untrack } from "svelte";
  import type { Attachment } from "svelte/attachments";
  import { get } from "svelte/store";
  import { getModDisplayNames, getServerDisplayName } from "../../../domain/localize/catalog.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { shouldShowMissingZhBadge } from "../../shared/catalogPresentation.js";
  import { hasLoaderIcon } from "../../shared/loaderIcons.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import { paletteShortcutLabel } from "../../shared/shortcutLabels.js";
  import {
    buildMcFilterRailEntries,
    resolveSelectedFilterEntry,
  } from "../../views/minecraft/filterState.js";
  import { resolveServerBlockIcon } from "../../views/minecraft/state.js";
  import type { McDetailTab, McPopoverKind } from "../../views/minecraft/types.js";
  import FilterQueryBar from "../filterView/FilterQueryBar.svelte";
  import LoaderIcon from "../LoaderIcon.svelte";
  import McModDetailPane from "./McModDetailPane.svelte";
  import McModIcon from "./McModIcon.svelte";
  import McPixelIcon from "./McPixelIcon.svelte";
  import McScrollBox from "./McScrollBox.svelte";
  import McSideBadge from "./McSideBadge.svelte";

  let {
    store,
    activeTab,
    onChangeTab,
    onOpenCommandPalette,
    onPrefetchCommandPalette,
    onOpenOptions,
    onJumpServer,
    controlsRowEl = $bindable<HTMLElement | null>(null),
    filterBtnEl = $bindable<HTMLButtonElement | null>(null),
    sortBtnEl = $bindable<HTMLButtonElement | null>(null),
    openPopover,
    popoverId,
    onTogglePopover,
  }: {
    store: CatalogStore;
    activeTab: McDetailTab;
    onChangeTab: (tab: McDetailTab) => void;
    onOpenCommandPalette: () => void;
    onPrefetchCommandPalette?: () => void;
    onOpenOptions: () => void;
    onJumpServer: (serverId: string) => void;
    controlsRowEl?: HTMLElement | null;
    filterBtnEl?: HTMLButtonElement | null;
    sortBtnEl?: HTMLButtonElement | null;
    openPopover: McPopoverKind;
    popoverId: string;
    onTogglePopover: (kind: Exclude<McPopoverKind, null>) => void;
  } = $props();

  const isMac = isMacPlatform();
  const locale = $derived(store.locale);
  const settings = $derived(store.settings);
  const isCompact = $derived(settings.listDensity === "compact");
  const hasFilter = $derived(store.sideFilters.length > 0 || store.categoryFilters.length > 0);
  const hasCustomSort = $derived(store.sortBy !== "name" || store.sortDir !== "asc");

  let listEl = $state<HTMLDivElement | null>(null);
  let searchInputEl = $state<HTMLInputElement | null>(null);
  let selectedEntryKey = $state<string | null>(null);
  let modsCollapsed = $state(false);
  let pluginsCollapsed = $state(false);
  let lastEffectiveServerId: string | null = null;

  const matchedServers = $derived(store.filterViewServers);
  const scopedServer = $derived(store.filterViewActiveServer);
  const pinnedServerId = $derived(store.filterViewPinnedServerId);
  const effectiveServerId = $derived(scopedServer?.id ?? null);
  const railEntries = $derived(
    buildMcFilterRailEntries({
      entries: store.filterViewResults,
      scopedServer,
      modsCollapsed,
      pluginsCollapsed,
      locale,
    }),
  );
  const selectableEntries = $derived(
    railEntries.flatMap((item) => (item.kind === "entry" ? [item.entry] : [])),
  );
  const selectedEntry = $derived(
    resolveSelectedFilterEntry(selectableEntries, selectedEntryKey),
  );

  const estimateHeight = $derived(isCompact ? 42 : 56);

  const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: 0,
    getScrollElement: () => listEl,
    initialRect: { width: 320, height: 520 },
    estimateSize: () => 48,
    overscan: 10,
    getItemKey: (index) => railEntries[index]?.key ?? index,
  });

  function measureRow(_index: number): Attachment<HTMLDivElement> {
    return (node) => {
      untrack(() => {
        get(virtualizer).measureElement(node);
      });
      return () => {
        untrack(() => {
          get(virtualizer).measureElement(null);
        });
      };
    };
  }

  $effect(() => {
    const instance = get(virtualizer) as unknown as {
      setOptions: (opts: unknown) => void;
    };
    const currentEntries = railEntries;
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
    if (effectiveServerId !== lastEffectiveServerId) {
      lastEffectiveServerId = effectiveServerId;
      modsCollapsed = false;
      pluginsCollapsed = false;
      listEl?.scrollTo({ top: 0 });
    }
  });

  $effect(() => {
    if (selectedEntry && selectedEntry.key !== selectedEntryKey) {
      selectedEntryKey = selectedEntry.key;
    }
  });

  export function focusSearch(): void {
    searchInputEl?.focus();
    searchInputEl?.select();
  }

  function selectTab(serverId: string | null, event: MouseEvent): void {
    if (serverId === null) {
      store.setFilterViewServer(null);
    } else if (serverId !== pinnedServerId) {
      store.toggleFilterViewServer(serverId);
    }
    (event.currentTarget as HTMLElement | null)?.scrollIntoView({
      block: "nearest",
      inline: "nearest",
    });
  }

  function handleToggleGroup(group: "mod" | "plugin"): void {
    if (group === "mod") {
      modsCollapsed = !modsCollapsed;
    } else {
      pluginsCollapsed = !pluginsCollapsed;
    }
  }

  function handleListKeydown(event: KeyboardEvent): void {
    if (
      event.key !== "ArrowDown" &&
      event.key !== "ArrowUp" &&
      event.key !== "Home" &&
      event.key !== "End"
    ) {
      return;
    }
    const entryPositions: { index: number; key: string }[] = [];
    for (let i = 0; i < railEntries.length; i += 1) {
      const item = railEntries[i];
      if (item.kind === "entry") {
        entryPositions.push({ index: i, key: item.entry.key });
      }
    }
    if (entryPositions.length === 0) return;

    event.preventDefault();
    const currentPos = entryPositions.findIndex((item) => item.key === selectedEntry?.key);
    let targetPos: number;
    if (event.key === "Home") {
      targetPos = 0;
    } else if (event.key === "End") {
      targetPos = entryPositions.length - 1;
    } else if (event.key === "ArrowDown") {
      targetPos = currentPos < 0 ? 0 : Math.min(entryPositions.length - 1, currentPos + 1);
    } else {
      targetPos = currentPos < 0 ? entryPositions.length - 1 : Math.max(0, currentPos - 1);
    }
    const target = entryPositions[targetPos];
    selectedEntryKey = target.key;
    get(virtualizer).scrollToIndex(target.index, { align: "auto" });
    void tick().then(() => {
      listEl?.querySelector<HTMLButtonElement>(`[data-index="${target.index}"] button`)?.focus();
    });
  }
</script>

<div class="mc-fv-col-shell">
  <!-- Row 1: Minecraft-styled shared Filter Query bar -->
  <header data-companion-surface="ledge" class="mc-fv-top-bar mc-dirt-outer">
    <FilterQueryBar
      query={store.paletteQuery}
      locale={store.locale}
      onEdit={onOpenCommandPalette}
      onPrefetchEdit={onPrefetchCommandPalette}
      onClear={() => store.exitFilterView(true)}
      minecraft
    />
  </header>

  <!-- Creative-Style Horizontal Server Filter Tabs -->
  <nav
    data-companion-surface="ledge"
    class="mc-fv-creative-tabs mc-dirt-outer"
    aria-label={t(locale, "filterView.matchedServersAria")}
  >
    {#if !pinnedServerId}
      <button
        type="button"
        aria-pressed={scopedServer === null}
        class={["mc-fv-creative-tab", scopedServer === null ? "mc-active" : ""].join(" ")}
        onclick={(event) => selectTab(null, event)}
      >
        <span>{t(locale, "sidebar.all")}</span>
        <span class="mc-fv-tab-count tabular-nums">{store.filterViewBaseResults.length}</span>
      </button>
    {/if}

    {#each matchedServers as srv (srv.id)}
      {const active = $derived(scopedServer?.id === srv.id)}
      {const count = $derived(store.filterViewBaseServerMatchCounts[srv.id] ?? 0)}
      <button
        type="button"
        aria-pressed={active}
        class={[
          "mc-fv-creative-tab",
          active ? "mc-active" : "",
          count === 0 ? "mc-fv-tab-empty" : "",
        ].join(" ")}
        onclick={(event) => selectTab(srv.id, event)}
      >
        <McPixelIcon kind={resolveServerBlockIcon(srv)} size={14} />
        <span class="mc-fv-tab-label">{getServerDisplayName(srv, locale)}</span>
        <span class="mc-fv-tab-count tabular-nums">{count}</span>
      </button>
    {/each}
  </nav>

  <!-- Main 2-Pane Split -->
  <div class="mc-shell mc-fv-flex-shell">
    <aside data-companion-surface="wall" class="mc-left-rail mc-dirt-outer">
      {#if scopedServer}
        <div class="mc-fv-scoped-bar">
          <div class="mc-fv-scoped-title">
            <McPixelIcon kind={resolveServerBlockIcon(scopedServer)} size={14} />
            <span class="mc-fv-scoped-name">{getServerDisplayName(scopedServer, locale)}</span>
          </div>
          <button
            type="button"
            class="mc-btn mc-btn-xs mc-btn-dark"
            onclick={() => onJumpServer(scopedServer.id)}
          >
            <span>{t(locale, "filterView.openServer")}</span>
            <ArrowUpRight class="mc-fv-jump-svg" aria-hidden="true" />
          </button>
        </div>
      {/if}

      <div bind:this={controlsRowEl} class="mc-controls-row">
        <search class="mc-search-wrap">
          <input
            bind:this={searchInputEl}
            type="search"
            class="mc-input mc-search-input"
            aria-label={t(locale, "filterView.searchPlaceholder")}
            placeholder={t(locale, "filterView.searchPlaceholder")}
            bind:value={store.filterViewSearch}
          />
          {#if store.filterViewSearch}
            <button
              type="button"
              class="mc-search-clear"
              aria-label={t(locale, "toolbar.clearSearch")}
              onclick={() => (store.filterViewSearch = "")}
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
            openPopover === "sort" || hasCustomSort ? "mc-btn-active" : "",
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

      <McScrollBox
        bind:viewportEl={listEl}
        companionScroll
        class="mc-mod-list mc-dirt-recessed"
        viewportClass="mc-mod-list-inner"
      >
        {#if railEntries.length === 0}
          <div class="mc-empty-list">
            <p class="mc-empty-list-msg">{t(locale, "filterView.emptyTitle")}</p>
            <div class="mc-fv-empty-actions">
              <button
                type="button"
                class="mc-btn mc-btn-xs"
                onclick={() => store.resetFilters()}
              >
                {t(locale, "list.resetFilters")}
              </button>
              <button
                type="button"
                class="mc-btn mc-btn-xs mc-btn-dark"
                onclick={onOpenCommandPalette}
              >
                {t(locale, "filterView.editQuery")}
              </button>
            </div>
          </div>
        {:else}
          <div style={`position:relative;width:100%;height:${$virtualizer.getTotalSize()}px;`}>
            {#each $virtualizer.getVirtualItems() as virtualRow (virtualRow.key)}
              {const item = $derived(railEntries[virtualRow.index])}
              {#if item}
                <div
                  data-index={virtualRow.index}
                  {@attach measureRow(virtualRow.index)}
                  style={`position:absolute;top:0;left:0;width:100%;transform:translateY(${virtualRow.start}px);padding-bottom:5px;`}
                >
                  {#if item.kind === "header"}
                    <button
                      type="button"
                      aria-expanded={!item.collapsed}
                      class={[
                        "mc-group-header",
                        item.group === "plugin"
                          ? "mc-group-header-plugin"
                          : "mc-group-header-mod",
                      ].join(" ")}
                      onclick={() => handleToggleGroup(item.group)}
                      onkeydown={handleListKeydown}
                    >
                      <span class="mc-group-header-left">
                        {#if item.collapsed}
                          <ChevronRight class="mc-group-chevron" aria-hidden="true" />
                        {:else}
                          <ChevronDown class="mc-group-chevron" aria-hidden="true" />
                        {/if}
                        {#if hasLoaderIcon(item.loader)}
                          <LoaderIcon name={item.loader} size="xs" />
                        {:else if item.group === "plugin"}
                          <Plug class="mc-jump-icon" aria-hidden="true" />
                        {:else}
                          <Boxes class="mc-jump-icon" aria-hidden="true" />
                        {/if}
                        <span>
                          {
                            t(
                              locale,
                              item.group === "plugin" ? "list.pluginsSection" : "list.modsSection",
                              { loader: item.loader },
                            )
                          }
                        </span>
                        <span class="tabular-nums mc-group-count">{item.count}</span>
                      </span>
                      {#if item.group === "plugin"}
                        <span class="mc-group-note">{t(locale, "list.serverOnlyNote")}</span>
                      {/if}
                    </button>
                  {:else}
                    {const entry = $derived(item.entry)}
                    {const mod = $derived(entry.mod)}
                    {const names = $derived(getModDisplayNames(mod, locale))}
                    {
                      const missingZh = $derived(
                      shouldShowMissingZhBadge(mod, locale, settings.showMissingZhBadge))
                    }
                    {const showServerPrefix = $derived(scopedServer === null)}
                    {
                      const showSecondary = $derived(settings.showSecondaryName && Boolean(names.secondary))
                    }
                    {
                      const showSub = $derived(showServerPrefix || showSecondary || settings.showVersion)
                    }
                    <button
                      type="button"
                      data-companion-surface="row"
                      aria-current={selectedEntry?.key === entry.key ? "true" : undefined}
                      class={[
                        "mc-mod-row",
                        isCompact ? "mc-compact" : "",
                        selectedEntry?.key === entry.key ? "mc-selected" : "",
                      ].join(" ")}
                      onclick={() => {
                        selectedEntryKey = entry.key;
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
                          {#if !item.isPlugin && settings.showSideBadges}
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
                            {#if showServerPrefix}
                              <span class="mc-fv-inline-srv">
                                {getServerDisplayName(entry.server, locale)}
                              </span>
                            {/if}
                            {#if showServerPrefix && (showSecondary || settings.showVersion)}
                              <span> · </span>
                            {/if}
                            {#if showSecondary}
                              <span>{names.secondary}</span>
                            {/if}
                            {#if showSecondary && settings.showVersion}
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
      </McScrollBox>

      <div class="mc-rail-bottom">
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

    <McModDetailPane
      {store}
      activeServer={selectedEntry?.server ?? store.activeServer}
      mod={selectedEntry?.mod ?? null}
      {activeTab}
      {onChangeTab}
      {onJumpServer}
    />
  </div>
</div>
