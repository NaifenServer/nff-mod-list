import type { PublishedCatalog, ServerCatalog } from "../domain/catalogSchema.js";
import {
  type CrossServerModEntry,
  evaluateCrossServerQuery,
  filterCrossServerEntries,
  sortCrossServerEntries,
} from "../domain/crossServer.js";
import type { Locale } from "../domain/locale.js";
import {
  computeAvailableCategories,
  computeSideCounts,
  filterAndSortMods,
} from "../domain/modFilter.js";
import type { SortDir, SortField } from "../domain/ordering.js";
import { isHybridServer } from "../domain/serverConfig.js";
import type { SideTag } from "../domain/side.js";
import type { CatalogMode } from "./filter.svelte.js";

export interface CatalogDerivationInputs {
  get catalog(): PublishedCatalog | null;
  get activeServerId(): string;
  get activeMode(): CatalogMode;
  get paletteQuery(): string;
  get filterViewSearch(): string;
  get sideFilters(): SideTag[];
  get categoryFilters(): string[];
  get sortBy(): SortField;
  get sortDir(): SortDir;
  get locale(): Locale;
  get searchQuery(): string;
}

export function createCatalogDerivations(input: CatalogDerivationInputs) {
  const servers = $derived<ServerCatalog[]>(input.catalog?.servers ?? []);

  const activeServer = $derived<ServerCatalog | null>(
    servers.find((s) => s.id === input.activeServerId) ?? servers[0] ?? null,
  );

  const filterViewPool = $derived<CrossServerModEntry[]>(
    input.activeMode === "filter" || input.paletteQuery.trim().length > 0
      ? evaluateCrossServerQuery(servers, input.paletteQuery, input.locale)
      : [],
  );

  const filterViewResults = $derived<CrossServerModEntry[]>(
    sortCrossServerEntries(
      filterCrossServerEntries(filterViewPool, {
        viewSearch: input.filterViewSearch,
        sideFilters: input.sideFilters,
        categoryFilters: input.categoryFilters,
        locale: input.locale,
      }),
      input.sortBy,
      input.sortDir,
      input.locale,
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
      input.activeMode === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
    ),
  );

  const availableCategories = $derived(
    computeAvailableCategories(
      input.activeMode === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
      input.locale,
    ),
  );

  const filteredMods = $derived(
    filterAndSortMods(activeServer?.mods ?? [], {
      query: input.searchQuery,
      sideFilters: input.sideFilters,
      categoryFilters: input.categoryFilters,
      sortBy: input.sortBy,
      sortDir: input.sortDir,
      locale: input.locale,
      server: activeServer ?? undefined,
    }),
  );

  const isActiveHybrid = $derived(activeServer ? isHybridServer(activeServer) : false);

  const filteredModItems = $derived(filteredMods.filter((m) => m.kind !== "plugin"));

  const filteredPluginItems = $derived(filteredMods.filter((m) => m.kind === "plugin"));

  const hasActiveFilters = $derived(
    input.searchQuery.trim().length > 0 ||
      input.sideFilters.length > 0 ||
      input.categoryFilters.length > 0,
  );

  return {
    get servers() {
      return servers;
    },
    get activeServer() {
      return activeServer;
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
    get sideCounts() {
      return sideCounts;
    },
    get availableCategories() {
      return availableCategories;
    },
    get filteredMods() {
      return filteredMods;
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
    get hasActiveFilters() {
      return hasActiveFilters;
    },
  };
}
