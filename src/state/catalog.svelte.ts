import {
  type ModItem,
  type PublishedCatalog,
  PublishedCatalogSchema,
  type ServerCatalog,
} from "../domain/shared/catalogSchema.js";
import {
  type CrossServerModEntry,
  evaluateCrossServerQuery,
  filterCrossServerEntries,
  sortCrossServerEntries,
} from "../domain/crossServer.js";
import type { Locale } from "../i18n/locale.js";
import {
  computeAvailableCategories,
  computeSideCounts,
  filterAndSortMods,
} from "../domain/modFilter.js";
import { parseQueryPlan } from "../domain/query/analyze.js";
import { applyServerFilterToQuery } from "../domain/query/serverScope.js";
import {
  resolveEffectiveServerPool,
  resolvePinnedServerId,
} from "../domain/query/serverTargets.js";
import { isHybridServer } from "../domain/shared/serverConfig.js";
import { t } from "../i18n/messages.js";
import {
  copyServerPort as copyServerPortAction,
  exportFiltered as exportFilteredAction,
} from "../ui/shared/exportActions.js";
import { createFilterController } from "./filter.svelte.js";
import { createPreferencesController } from "./preferences.svelte.js";
import { createToastController } from "./toast.svelte.js";

export function createCatalogStore() {
  let catalog = $state<PublishedCatalog | null>(null);
  let loading = $state(true);
  let loadError = $state<string | null>(null);

  const filterController = createFilterController();
  const preferences = createPreferencesController();
  const toastController = createToastController();

  const servers = $derived<ServerCatalog[]>(catalog?.servers ?? []);

  const activeServer = $derived<ServerCatalog | null>(
    servers.find((s) => s.id === filterController.activeServerId) ?? servers[0] ?? null,
  );

  const hasFilterView = $derived(
    filterController.activeMode === "filter" || filterController.basePaletteQuery.trim().length > 0,
  );

  const filterViewBasePlan = $derived(
    hasFilterView ? parseQueryPlan(filterController.basePaletteQuery) : null,
  );

  const filterViewBasePool = $derived<CrossServerModEntry[]>(
    hasFilterView
      ? evaluateCrossServerQuery(servers, filterController.basePaletteQuery, preferences.locale)
      : [],
  );

  const filterViewBasePoolCounts = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const entry of filterViewBasePool) {
      counts[entry.server.id] = (counts[entry.server.id] ?? 0) + 1;
    }
    return counts;
  });

  const filterViewServers = $derived.by(() => {
    const explicitPool = resolveEffectiveServerPool(
      filterViewBasePlan?.filter ?? null,
      servers,
      preferences.locale,
    );
    const candidates = explicitPool ?? servers;
    return candidates.filter((srv) => (filterViewBasePoolCounts[srv.id] ?? 0) > 0);
  });

  const filterViewPinnedServerId = $derived.by(() => {
    const pinned = resolvePinnedServerId(
      filterViewBasePlan?.filter ?? null,
      servers,
      preferences.locale,
    );
    return pinned && filterViewServers.some((srv) => srv.id === pinned) ? pinned : null;
  });

  const filterViewScopedServer = $derived<ServerCatalog | null>(
    filterController.filterViewServerId &&
      filterController.filterViewServerId !== filterViewPinnedServerId
      ? (filterViewServers.find((srv) => srv.id === filterController.filterViewServerId) ?? null)
      : null,
  );

  const filterViewActiveServer = $derived<ServerCatalog | null>(
    filterViewScopedServer ??
      (filterViewPinnedServerId
        ? (filterViewServers.find((srv) => srv.id === filterViewPinnedServerId) ?? null)
        : null),
  );

  const effectivePaletteQuery = $derived(
    filterViewScopedServer
      ? applyServerFilterToQuery(
          filterController.basePaletteQuery,
          filterViewScopedServer,
          preferences.locale,
          servers,
        )
      : filterController.basePaletteQuery,
  );

  const filterViewBaseResults = $derived<CrossServerModEntry[]>(
    filterCrossServerEntries(filterViewBasePool, {
      viewSearch: filterController.filterViewSearch,
      sideFilters: filterController.sideFilters,
      categoryFilters: filterController.categoryFilters,
      locale: preferences.locale,
    }),
  );

  const filterViewBaseServerMatchCounts = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const entry of filterViewBaseResults) {
      counts[entry.server.id] = (counts[entry.server.id] ?? 0) + 1;
    }
    return counts;
  });

  const filterViewPool = $derived<CrossServerModEntry[]>(
    filterViewScopedServer
      ? filterViewBasePool.filter((entry) => entry.server.id === filterViewScopedServer.id)
      : filterViewBasePool,
  );

  const filterViewResults = $derived<CrossServerModEntry[]>(
    sortCrossServerEntries(
      filterViewScopedServer
        ? filterViewBaseResults.filter((entry) => entry.server.id === filterViewScopedServer.id)
        : filterViewBaseResults,
      filterController.sortBy,
      filterController.sortDir,
      preferences.locale,
    ),
  );

  const filterViewServerMatchCounts = $derived.by(() => {
    const counts: Record<string, number> = {};
    for (const entry of filterViewResults) {
      counts[entry.server.id] = (counts[entry.server.id] ?? 0) + 1;
    }
    return counts;
  });

  const sideCounts = $derived(
    computeSideCounts(
      filterController.activeMode === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
    ),
  );

  const availableCategories = $derived(
    computeAvailableCategories(
      filterController.activeMode === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
      preferences.locale,
    ),
  );

  const filteredMods = $derived(
    filterAndSortMods(activeServer?.mods ?? [], {
      query: filterController.searchQuery,
      sideFilters: filterController.sideFilters,
      categoryFilters: filterController.categoryFilters,
      sortBy: filterController.sortBy,
      sortDir: filterController.sortDir,
      locale: preferences.locale,
      server: activeServer ?? undefined,
    }),
  );

  const isActiveHybrid = $derived(activeServer ? isHybridServer(activeServer) : false);

  const filteredModItems = $derived(filteredMods.filter((m) => m.kind !== "plugin"));

  const filteredPluginItems = $derived(filteredMods.filter((m) => m.kind === "plugin"));

  const hasActiveFilters = $derived(
    filterController.searchQuery.trim().length > 0 ||
      filterController.sideFilters.length > 0 ||
      filterController.categoryFilters.length > 0,
  );

  function syncDocumentTitle(
    nextLocale: Locale = preferences.locale,
    server: ServerCatalog | null = activeServer,
  ): void {
    preferences.syncDocumentTitle(nextLocale, server);
  }

  function initLocale(): void {
    preferences.initLocale(activeServer);
  }

  function setLocale(next: Locale): void {
    preferences.setLocale(next, activeServer);
  }

  function resetSettings(): void {
    preferences.resetSettings();
  }

  async function load(): Promise<void> {
    loading = true;
    loadError = null;
    try {
      const response = await fetch("/catalog.json");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }
      const raw: unknown = await response.json();
      const parsed = PublishedCatalogSchema.parse(raw);
      catalog = parsed;
      if (parsed.servers.length > 0) {
        filterController.ensureActiveServer(parsed.servers[0].id);
      }
    } catch (err) {
      loadError =
        err instanceof Error ? err.message : t(preferences.locale, "app.loadErrorFallback");
    } finally {
      loading = false;
    }
  }

  function copyServerPort(server: ServerCatalog | null = activeServer): Promise<boolean> {
    return copyServerPortAction({
      server,
      locale: preferences.locale,
      showToast: toastController.showToast,
    });
  }

  function exportFiltered(format: "markdown" | "text", modsOverride?: readonly ModItem[]): void {
    exportFilteredAction({
      format,
      modsOverride,
      activeMode: filterController.activeMode,
      filterViewResults,
      paletteQuery: effectivePaletteQuery,
      locale: preferences.locale,
      activeServer,
      filteredMods,
      isActiveHybrid,
      translatedDesc: preferences.settings.translatedDesc,
      showToast: toastController.showToast,
    });
  }

  return {
    get catalog() {
      return catalog;
    },
    get loading() {
      return loading;
    },
    get loadError() {
      return loadError;
    },
    get servers() {
      return servers;
    },
    get activeMode() {
      return filterController.activeMode;
    },
    get activeServer() {
      return activeServer;
    },
    get searchQuery() {
      return filterController.searchQuery;
    },
    set searchQuery(v: string) {
      filterController.searchQuery = v;
    },
    get paletteQuery() {
      return effectivePaletteQuery;
    },
    get filterViewServers() {
      return filterViewServers;
    },
    get filterViewBaseResults() {
      return filterViewBaseResults;
    },
    get filterViewBaseServerMatchCounts() {
      return filterViewBaseServerMatchCounts;
    },
    get filterViewScopedServer() {
      return filterViewScopedServer;
    },
    get filterViewActiveServer() {
      return filterViewActiveServer;
    },
    get filterViewPinnedServerId() {
      return filterViewPinnedServerId;
    },
    get filterViewSearch() {
      return filterController.filterViewSearch;
    },
    set filterViewSearch(v: string) {
      filterController.filterViewSearch = v;
    },
    get filterViewPool() {
      return filterViewPool;
    },
    get filterViewResults() {
      return filterViewResults;
    },
    get filterViewServerMatchCounts() {
      return filterViewServerMatchCounts;
    },
    applyQuery: filterController.applyQuery,
    openFilterView: filterController.openFilterView,
    exitFilterView: filterController.exitFilterView,
    setFilterViewServer: filterController.setFilterViewServer,
    toggleFilterViewServer: filterController.toggleFilterViewServer,
    get sideFilters() {
      return filterController.sideFilters;
    },
    get categoryFilters() {
      return filterController.categoryFilters;
    },
    get sortBy() {
      return filterController.sortBy;
    },
    get sortDir() {
      return filterController.sortDir;
    },
    get theme() {
      return preferences.theme;
    },
    get view() {
      return preferences.view;
    },
    get locale() {
      return preferences.locale;
    },
    get settings() {
      return preferences.settings;
    },
    get toastMessage() {
      return toastController.toastMessage;
    },
    get toastTone() {
      return toastController.toastTone;
    },
    get sideCounts() {
      return sideCounts;
    },
    get availableCategories() {
      return availableCategories;
    },
    get filteredMods() {
      return filteredMods;
    },
    get hasActiveFilters() {
      return hasActiveFilters;
    },
    get isActiveHybrid() {
      return isActiveHybrid;
    },
    get filteredModItems() {
      return filteredModItems;
    },
    get filteredPluginItems() {
      return filteredPluginItems;
    },
    initTheme: preferences.initTheme,
    initView: preferences.initView,
    initLocale,
    initSettings: preferences.initSettings,
    updateSettings: preferences.updateSettings,
    resetSettings,
    setLocale,
    syncDocumentTitle,
    load,
    selectServer: filterController.selectServer,
    clearSideFilters: filterController.clearSideFilters,
    toggleSideFilter: filterController.toggleSideFilter,
    clearCategoryFilters: filterController.clearCategoryFilters,
    toggleCategoryFilter: filterController.toggleCategoryFilter,
    toggleSort: filterController.toggleSort,
    setSort: filterController.setSort,
    resetFilters: filterController.resetFilters,
    setTheme: preferences.setTheme,
    cycleTheme: preferences.cycleTheme,
    setView: preferences.setView,
    copyServerPort,
    exportFiltered,
    showToast: toastController.showToast,
    dismissToast: toastController.dismissToast,
    pauseToast: toastController.pauseToast,
    resumeToast: toastController.resumeToast,
  };
}

export type CatalogStore = ReturnType<typeof createCatalogStore>;
