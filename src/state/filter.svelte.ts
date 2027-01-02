import type { SortDir, SortField } from "../domain/ordering.js";
import { parseQueryPlan } from "../domain/query/analyze.js";
import type { SideTag } from "../domain/shared/side.js";

export type CatalogMode = "server" | "filter";

export function createFilterController() {
  let activeMode = $state<CatalogMode>("server");
  let activeServerId = $state<string>("");
  let searchQuery = $state("");
  let paletteQuery = $state("");
  let filterViewServerId = $state<string | null>(null);
  let filterViewSearch = $state("");
  let sideFilters = $state<SideTag[]>([]);
  let categoryFilters = $state<string[]>([]);
  let sortBy = $state<SortField>("name");
  let sortDir = $state<SortDir>("asc");

  function ensureActiveServer(serverId: string): void {
    if (!activeServerId) {
      activeServerId = serverId;
    }
  }

  function selectServer(serverId: string): void {
    activeServerId = serverId;
    activeMode = "server";
    categoryFilters = [];
  }

  function clearSideFilters(): void {
    sideFilters = [];
  }

  function toggleSideFilter(side: SideTag): void {
    if (sideFilters.includes(side)) {
      sideFilters = sideFilters.filter((s) => s !== side);
    } else {
      sideFilters = [...sideFilters, side];
    }
  }

  function clearCategoryFilters(): void {
    categoryFilters = [];
  }

  function toggleCategoryFilter(category: string): void {
    if (categoryFilters.includes(category)) {
      categoryFilters = categoryFilters.filter((c) => c !== category);
    } else {
      categoryFilters = [...categoryFilters, category];
    }
  }

  function toggleSort(field: SortField): void {
    if (sortBy === field) {
      sortDir = sortDir === "asc" ? "desc" : "asc";
    } else {
      sortBy = field;
      sortDir = "asc";
    }
  }

  function setSort(field: SortField, dir: SortDir): void {
    sortBy = field;
    sortDir = dir;
  }

  function applyQuery(query: string): void {
    const trimmed = query.trim();
    filterViewServerId = null;
    if (!trimmed) {
      paletteQuery = "";
      filterViewSearch = "";
      activeMode = "server";
      return;
    }
    paletteQuery = trimmed;
    filterViewSearch = "";
    activeMode = "filter";
    const plan = parseQueryPlan(trimmed);
    if (plan.sort) {
      sortBy = plan.sort.field;
      sortDir = plan.sort.dir;
    }
  }

  function openFilterView(query?: string): void {
    if (query !== undefined) {
      applyQuery(query);
      return;
    }
    if (activeMode === "filter") {
      filterViewServerId = null;
      return;
    }
    activeMode = "filter";
  }

  function exitFilterView(clearQuery = false): void {
    activeMode = "server";
    if (clearQuery) {
      paletteQuery = "";
      filterViewServerId = null;
      filterViewSearch = "";
      categoryFilters = [];
    }
  }

  function setFilterViewServer(serverId: string | null): void {
    filterViewServerId = serverId;
  }

  function toggleFilterViewServer(serverId: string): void {
    filterViewServerId = filterViewServerId === serverId ? null : serverId;
  }

  function resetFilters(): void {
    if (activeMode === "filter") {
      filterViewSearch = "";
      sideFilters = [];
      categoryFilters = [];
      return;
    }
    searchQuery = "";
    sideFilters = [];
    categoryFilters = [];
  }

  return {
    get activeMode() {
      return activeMode;
    },
    get activeServerId() {
      return activeServerId;
    },
    get searchQuery() {
      return searchQuery;
    },
    set searchQuery(v: string) {
      searchQuery = v;
    },
    get basePaletteQuery() {
      return paletteQuery;
    },
    get filterViewServerId() {
      return filterViewServerId;
    },
    get filterViewSearch() {
      return filterViewSearch;
    },
    set filterViewSearch(v: string) {
      filterViewSearch = v;
    },
    get sideFilters() {
      return sideFilters;
    },
    get categoryFilters() {
      return categoryFilters;
    },
    get sortBy() {
      return sortBy;
    },
    get sortDir() {
      return sortDir;
    },
    ensureActiveServer,
    selectServer,
    clearSideFilters,
    toggleSideFilter,
    clearCategoryFilters,
    toggleCategoryFilter,
    toggleSort,
    setSort,
    applyQuery,
    openFilterView,
    exitFilterView,
    setFilterViewServer,
    toggleFilterViewServer,
    resetFilters,
  };
}
