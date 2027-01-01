<script lang="ts">
  import "./minecraft.css";
  import { getServerDisplayName } from "../../../domain/localize/catalog.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import type { SettingsSectionId } from "../../shared/settingsCatalog.js";
  import { getDirtTileDataUrl } from "../../views/minecraft/dirtTile.js";
  import { buildRailEntries, resolveSelectedMod } from "../../views/minecraft/state.js";
  import type { McDetailTab, McPopoverKind } from "../../views/minecraft/types.js";
  import McExportDialog from "./McExportDialog.svelte";
  import McModDetailPane from "./McModDetailPane.svelte";
  import McModRail from "./McModRail.svelte";
  import McOptionsDialog from "./McOptionsDialog.svelte";
  import McFilterView from "./McFilterView.svelte";
  import McRailPopovers from "./McRailPopovers.svelte";
  import McServerSelectDialog from "./McServerSelectDialog.svelte";

  let {
    store,
    onOpenCommandPalette,
    onPrefetchCommandPalette,
    onEnsureCompanionState,
    onLoadError,
  }: {
    store: CatalogStore;
    onOpenCommandPalette: () => void;
    onPrefetchCommandPalette?: () => void;
    onEnsureCompanionState?: () => Promise<void>;
    onLoadError?: (err: unknown) => void;
  } = $props();

  const popoverId = $props.id();

  let railRef = $state<{
    focusSearch: () => void;
  } | null>(null);
  let filterHostRef = $state<{
    focusSearch: () => void;
  } | null>(null);
  let controlsRowEl = $state<HTMLElement | null>(null);
  let filterBtnEl = $state<HTMLButtonElement | null>(null);
  let sortBtnEl = $state<HTMLButtonElement | null>(null);

  let selectedModId = $state<string | null>(null);
  let narrowDetailOpen = $state(false);
  let openPopover = $state<McPopoverKind>(null);
  let activeTab = $state<McDetailTab>("overview");
  let modsCollapsed = $state(false);
  let pluginsCollapsed = $state(false);
  let lastServerId = "";
  let serverDialogOpen = $state(false);
  let optionsDialogOpen = $state(false);
  let optionsSection = $state<SettingsSectionId>("general");
  let exportDialogOpen = $state(false);
  let exportFormat = $state<"text" | "markdown">("text");

  const dirtTile = $derived(getDirtTileDataUrl() ?? "none");
  const activeServer = $derived(store.activeServer);

  const railEntries = $derived(
    buildRailEntries({
      server: activeServer,
      filteredMods: store.filteredMods,
      filteredModItems: store.filteredModItems,
      filteredPluginItems: store.filteredPluginItems,
      isHybrid: store.isActiveHybrid,
      modsCollapsed,
      pluginsCollapsed,
      locale: store.locale,
    }),
  );

  const selectedMod = $derived(resolveSelectedMod(store.filteredMods, selectedModId));
  const selectedIndex = $derived(
    selectedMod ? store.filteredMods.findIndex((m) => m.id === selectedMod.id) : -1,
  );

  $effect(() => {
    document.documentElement.dataset.activeView = "minecraft";
    return () => {
      if (document.documentElement.dataset.activeView === "minecraft") {
        delete document.documentElement.dataset.activeView;
      }
    };
  });

  $effect(() => {
    const serverId = activeServer?.id ?? "";
    if (serverId !== lastServerId) {
      lastServerId = serverId;
      modsCollapsed = false;
      pluginsCollapsed = false;
      narrowDetailOpen = false;
    }
  });

  $effect(() => {
    if (!selectedMod) {
      narrowDetailOpen = false;
    } else if (selectedMod.id !== selectedModId) {
      selectedModId = selectedMod.id;
    }
  });

  let lastFilterViewOpen = $state(false);

  $effect(() => {
    const isFilterView = store.activeMode === "filter";
    if (isFilterView !== lastFilterViewOpen) {
      lastFilterViewOpen = isFilterView;
      openPopover = null;
    }
  });

  export function focusSearch(): void {
    if (store.activeMode === "filter") {
      filterHostRef?.focusSearch();
      return;
    }
    railRef?.focusSearch();
  }

  export function openOptions(targetSection?: SettingsSectionId): void {
    openPopover = null;
    if (targetSection) optionsSection = targetSection;
    serverDialogOpen = false;
    exportDialogOpen = false;
    optionsDialogOpen = true;
  }

  export function hasOpenOverlay(): boolean {
    return serverDialogOpen || optionsDialogOpen || exportDialogOpen || openPopover !== null;
  }

  function handleSelectServer(serverId: string): void {
    store.selectServer(serverId);
    const srv = store.servers.find((s) => s.id === serverId);
    if (srv) {
      store.showToast(
        t(store.locale, "minecraft.switchedServer", {
          server: getServerDisplayName(srv, store.locale),
        }),
      );
    }
  }

  function stepMod(delta: number): void {
    const list = store.filteredMods;
    if (list.length === 0) return;
    const baseIdx = selectedIndex < 0 ? 0 : selectedIndex;
    const nextIdx = (baseIdx + delta + list.length) % list.length;
    const next = list[nextIdx];
    if (next) selectedModId = next.id;
  }

  function handleNarrowEscape(event: KeyboardEvent): void {
    if (event.key !== "Escape") return;
    if (!narrowDetailOpen || hasOpenOverlay()) return;
    if (typeof window !== "undefined" && window.innerWidth <= 820) {
      event.preventDefault();
      narrowDetailOpen = false;
    }
  }

  function handleToggleGroup(group: "mod" | "plugin"): void {
    if (group === "mod") {
      modsCollapsed = !modsCollapsed;
    } else {
      pluginsCollapsed = !pluginsCollapsed;
    }
  }
</script>

<svelte:window onkeydown={handleNarrowEscape} />

<div
  class="mc-view-root mc-dirt-outer"
  style={`width:100%;height:100%;--mc-dirt-tile:${dirtTile};`}
>
  {#if store.activeMode === "filter"}
    <McFilterView
      bind:this={filterHostRef}
      {store}
      {activeTab}
      onChangeTab={(tab) => {
        activeTab = tab;
      }}
      onOpenCommandPalette={() => {
        openPopover = null;
        onOpenCommandPalette();
      }}
      {onPrefetchCommandPalette}
      onOpenOptions={() => openOptions()}
      onJumpServer={handleSelectServer}
      bind:controlsRowEl={controlsRowEl}
      bind:filterBtnEl={filterBtnEl}
      bind:sortBtnEl={sortBtnEl}
      {openPopover}
      {popoverId}
      onTogglePopover={(kind) => {
        openPopover = openPopover === kind ? null : kind;
      }}
    />
  {:else}
    <div class="mc-shell" data-narrow-view={narrowDetailOpen && selectedMod ? "detail" : "list"}>
      <McModRail
        bind:this={railRef}
        bind:controlsRowEl={controlsRowEl}
        bind:filterBtnEl={filterBtnEl}
        bind:sortBtnEl={sortBtnEl}
        {store}
        {activeServer}
        entries={railEntries}
        selectedModId={selectedMod?.id ?? null}
        {openPopover}
        {popoverId}
        onSelectMod={(id) => {
          selectedModId = id;
          narrowDetailOpen = true;
        }}
        onTogglePopover={(kind) => {
          openPopover = openPopover === kind ? null : kind;
        }}
        onToggleGroup={handleToggleGroup}
        onOpenServers={() => {
          openPopover = null;
          serverDialogOpen = true;
        }}
        onOpenCommandPalette={() => {
          openPopover = null;
          onOpenCommandPalette();
        }}
        {onPrefetchCommandPalette}
        onOpenOptions={() => openOptions()}
      />

      <div
        class="mc-narrow-scrim"
        aria-hidden="true"
        onclick={() => {
          narrowDetailOpen = false;
        }}
      >
      </div>

      <McModDetailPane
        {store}
        {activeServer}
        mod={selectedMod}
        {activeTab}
        onChangeTab={(tab) => {
          activeTab = tab;
        }}
        onJumpServer={handleSelectServer}
        onBackToList={() => {
          narrowDetailOpen = false;
        }}
        modPosition={selectedIndex + 1}
        modTotal={store.filteredMods.length}
        onStepMod={stepMod}
      />
    </div>
  {/if}

  <McRailPopovers
    id={popoverId}
    kind={openPopover}
    {controlsRowEl}
    triggerEl={openPopover === "filter" ? filterBtnEl : openPopover === "sort" ? sortBtnEl : null}
    {filterBtnEl}
    {sortBtnEl}
    locale={store.locale}
    sideFilters={store.sideFilters}
    sideCounts={store.sideCounts}
    categoryFilters={store.categoryFilters}
    availableCategories={store.availableCategories}
    sortBy={store.sortBy}
    sortDir={store.sortDir}
    onToggleSide={(side) => store.toggleSideFilter(side)}
    onClearSides={() => store.clearSideFilters()}
    onToggleCategory={(cat) => store.toggleCategoryFilter(cat)}
    onClearCategories={() => store.clearCategoryFilters()}
    onSetSort={(field, dir) => store.setSort(field, dir)}
    onClose={() => {
      openPopover = null;
    }}
  />

  <McServerSelectDialog
    bind:open={serverDialogOpen}
    {store}
    onSelectServer={handleSelectServer}
  />

  <McOptionsDialog
    bind:open={optionsDialogOpen}
    bind:section={optionsSection}
    {store}
    ensureCompanionState={onEnsureCompanionState}
    {onLoadError}
    onOpenExport={(format) => {
      exportFormat = format;
      exportDialogOpen = true;
    }}
  />

  <McExportDialog
    bind:open={exportDialogOpen}
    format={exportFormat}
    {store}
  />
</div>
