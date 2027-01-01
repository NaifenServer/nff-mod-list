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
import { parseQueryPlan } from "../domain/query/analyze.js";
import { applyServerFilterToQuery } from "../domain/query/serverScope.js";
import {
  resolveEffectiveServerPool,
  resolvePinnedServerId,
} from "../domain/query/serverTargets.js";
import { isHybridServer } from "../domain/serverConfig.js";
import type { SideTag } from "../domain/side.js";
import type { CatalogMode } from "./filter.svelte.js";

export interface CatalogDerivationInputs {
  get catalog(): PublishedCatalog | null;
  get activeServerId(): string;
  get activeMode(): CatalogMode;
  get basePaletteQuery(): string;
  get filterViewServerId(): string | null;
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

  const hasFilterView = $derived(
    input.activeMode === "filter" || input.basePaletteQuery.trim().length > 0,
  );

  const filterViewBasePlan = $derived(
    hasFilterView ? parseQueryPlan(input.basePaletteQuery) : null,
  );

  const filterViewBasePool = $derived<CrossServerModEntry[]>(
    hasFilterView ? evaluateCrossServerQuery(servers, input.basePaletteQuery, input.locale) : [],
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
      input.locale,
    );
    const candidates = explicitPool ?? servers;
    return candidates.filter((srv) => (filterViewBasePoolCounts[srv.id] ?? 0) > 0);
  });

  const filterViewPinnedServerId = $derived.by(() => {
    const pinned = resolvePinnedServerId(filterViewBasePlan?.filter ?? null, servers, input.locale);
    return pinned && filterViewServers.some((srv) => srv.id === pinned) ? pinned : null;
  });

  const filterViewScopedServer = $derived<ServerCatalog | null>(
    input.filterViewServerId && input.filterViewServerId !== filterViewPinnedServerId
      ? (filterViewServers.find((srv) => srv.id === input.filterViewServerId) ?? null)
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
          input.basePaletteQuery,
          filterViewScopedServer,
          input.locale,
          servers,
        )
      : input.basePaletteQuery,
  );

  const filterViewBaseResults = $derived<CrossServerModEntry[]>(
    filterCrossServerEntries(filterViewBasePool, {
      viewSearch: input.filterViewSearch,
      sideFilters: input.sideFilters,
      categoryFilters: input.categoryFilters,
      locale: input.locale,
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
    get effectivePaletteQuery() {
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
