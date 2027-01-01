import type { PageView } from "../domain/appearance.js";
import {
  type ModItem,
  type PublishedCatalog,
  PublishedCatalogSchema,
  type ServerCatalog,
} from "../domain/catalogSchema.js";
import type { Locale } from "../domain/locale.js";
import { t } from "../i18n/messages.js";
import { createCatalogDerivations } from "./catalogDerivations.svelte.js";
import { syncDocumentTitle as applyDocumentTitle } from "./documentEffects.js";
import {
  copyServerPort as copyServerPortAction,
  exportFiltered as exportFilteredAction,
} from "./exportActions.js";
import { createFilterController } from "./filter.svelte.js";
import { createLocaleController } from "./locale.svelte.js";
import { createSettingsController } from "./settings.svelte.js";
import { clearPreferencesStorage } from "./storage.js";
import { createThemeController } from "./theme.svelte.js";
import { createToastController } from "./toast.svelte.js";
import { createViewController } from "./view.svelte.js";

export function createCatalogStore() {
  let catalog = $state<PublishedCatalog | null>(null);
  let loading = $state(true);
  let loadError = $state<string | null>(null);

  const filterController = createFilterController();
  const viewController = createViewController();
  const themeController = createThemeController({
    getView: () => viewController.view,
  });
  const settingsController = createSettingsController();
  const localeController = createLocaleController();
  const toastController = createToastController();

  const derivations = createCatalogDerivations({
    get catalog() {
      return catalog;
    },
    get activeServerId() {
      return filterController.activeServerId;
    },
    get activeMode() {
      return filterController.activeMode;
    },
    get basePaletteQuery() {
      return filterController.basePaletteQuery;
    },
    get filterViewServerId() {
      return filterController.filterViewServerId;
    },
    get filterViewSearch() {
      return filterController.filterViewSearch;
    },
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
    get locale() {
      return localeController.locale;
    },
    get searchQuery() {
      return filterController.searchQuery;
    },
  });

  function syncDocumentTitle(
    nextLocale: Locale = localeController.locale,
    server: ServerCatalog | null = derivations.activeServer,
  ): void {
    applyDocumentTitle(nextLocale, server);
  }

  function initLocale(): void {
    localeController.initLocale(derivations.activeServer);
  }

  function setLocale(next: Locale): void {
    localeController.setLocale(next, derivations.activeServer);
  }

  function initView(): void {
    viewController.initView();
    themeController.syncDocumentTheme(viewController.view);
  }

  function setView(next: PageView): void {
    viewController.setView(next);
    themeController.syncDocumentTheme(next);
  }

  function resetSettings(): void {
    viewController.setView("list");
    themeController.setTheme("auto");
    settingsController.resetSettings();
    clearPreferencesStorage();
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
        err instanceof Error ? err.message : t(localeController.locale, "app.loadErrorFallback");
    } finally {
      loading = false;
    }
  }

  function copyServerPort(): Promise<boolean> {
    return copyServerPortAction({
      server: derivations.activeServer,
      locale: localeController.locale,
      showToast: toastController.showToast,
    });
  }

  function exportFiltered(format: "markdown" | "text", modsOverride?: readonly ModItem[]): void {
    exportFilteredAction({
      format,
      modsOverride,
      activeMode: filterController.activeMode,
      filterViewResults: derivations.filterViewResults,
      paletteQuery: derivations.effectivePaletteQuery,
      locale: localeController.locale,
      activeServer: derivations.activeServer,
      filteredMods: derivations.filteredMods,
      isActiveHybrid: derivations.isActiveHybrid,
      translatedDesc: settingsController.settings.translatedDesc,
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
      return derivations.servers;
    },
    get activeMode() {
      return filterController.activeMode;
    },
    get activeServer() {
      return derivations.activeServer;
    },
    get searchQuery() {
      return filterController.searchQuery;
    },
    set searchQuery(v: string) {
      filterController.searchQuery = v;
    },
    get paletteQuery() {
      return derivations.effectivePaletteQuery;
    },
    get filterViewServers() {
      return derivations.filterViewServers;
    },
    get filterViewBaseResults() {
      return derivations.filterViewBaseResults;
    },
    get filterViewBaseServerMatchCounts() {
      return derivations.filterViewBaseServerMatchCounts;
    },
    get filterViewScopedServer() {
      return derivations.filterViewScopedServer;
    },
    get filterViewActiveServer() {
      return derivations.filterViewActiveServer;
    },
    get filterViewPinnedServerId() {
      return derivations.filterViewPinnedServerId;
    },
    get filterViewSearch() {
      return filterController.filterViewSearch;
    },
    set filterViewSearch(v: string) {
      filterController.filterViewSearch = v;
    },
    get filterViewPool() {
      return derivations.filterViewPool;
    },
    get filterViewResults() {
      return derivations.filterViewResults;
    },
    get filterViewServerMatchCounts() {
      return derivations.filterViewServerMatchCounts;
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
      return themeController.theme;
    },
    get view() {
      return viewController.view;
    },
    get locale() {
      return localeController.locale;
    },
    get settings() {
      return settingsController.settings;
    },
    get toastMessage() {
      return toastController.toastMessage;
    },
    get toastTone() {
      return toastController.toastTone;
    },
    get sideCounts() {
      return derivations.sideCounts;
    },
    get availableCategories() {
      return derivations.availableCategories;
    },
    get filteredMods() {
      return derivations.filteredMods;
    },
    get hasActiveFilters() {
      return derivations.hasActiveFilters;
    },
    get isActiveHybrid() {
      return derivations.isActiveHybrid;
    },
    get filteredModItems() {
      return derivations.filteredModItems;
    },
    get filteredPluginItems() {
      return derivations.filteredPluginItems;
    },
    initTheme: themeController.initTheme,
    initView,
    initLocale,
    initSettings: settingsController.initSettings,
    updateSettings: settingsController.updateSettings,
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
    setTheme: themeController.setTheme,
    cycleTheme: themeController.cycleTheme,
    setView,
    copyServerPort,
    exportFiltered,
    showToast: toastController.showToast,
    dismissToast: toastController.dismissToast,
    pauseToast: toastController.pauseToast,
    resumeToast: toastController.resumeToast,
  };
}

export type CatalogStore = ReturnType<typeof createCatalogStore>;
