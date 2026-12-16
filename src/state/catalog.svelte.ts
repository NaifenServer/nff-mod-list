import {
  type CrossServerModEntry,
  computeAvailableCategories,
  computeSideCounts,
  evaluateCrossServerQuery,
  filterAndSortMods,
  filterCrossServerEntries,
  formatCrossServerExportMarkdown,
  formatCrossServerExportText,
  formatExportMarkdown,
  formatExportText,
  isHybridServer,
  sortCrossServerEntries,
} from "../domain/catalog.js";
import { parseQueryPlan } from "../domain/query.js";
import {
  isPageLayout,
  type Locale,
  type PageLayout,
  type PublishedCatalog,
  PublishedCatalogSchema,
  type ServerCatalog,
  type SideTag,
  type SortDir,
  type SortField,
  type ThemeMode,
} from "../domain/schema.js";
import {
  DEFAULT_LOCALE,
  formatSyncTime as formatLocalizedSyncTime,
  LOCALE_STORAGE_KEY,
  resolveInitialLocale,
  t,
  tp,
} from "../i18n/index.js";

const THEME_STORAGE_KEY = "nff-theme";
const LAYOUT_STORAGE_KEY = "nff-layout";

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export function createCatalogStore() {
  let catalog = $state<PublishedCatalog | null>(null);
  let loading = $state(true);
  let loadError = $state<string | null>(null);

  let activeView = $state<"server" | "filter">("server");
  let activeServerId = $state<string>("");
  let searchQuery = $state("");
  let paletteQuery = $state("");
  let filterViewSearch = $state("");
  let sideFilters = $state<SideTag[]>([]);
  let categoryFilters = $state<string[]>([]);
  let sortBy = $state<SortField>("name");
  let sortDir = $state<SortDir>("asc");
  let theme = $state<ThemeMode>("auto");
  let layout = $state<PageLayout>("default");
  let locale = $state<Locale>(DEFAULT_LOCALE);
  let toastMessage = $state<string | null>(null);

  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function showToast(message: string): void {
    toastMessage = message;
    if (toastTimer) clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
      toastMessage = null;
    }, 2200);
  }

  function applyResolvedTheme(mode: ThemeMode): void {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = mode === "dark" || (mode === "auto" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
  }

  function initTheme(): () => void {
    if (typeof window === "undefined") return () => {};
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    const initial: ThemeMode =
      saved === "light" || saved === "dark" || saved === "auto" ? saved : "auto";
    theme = initial;
    applyResolvedTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = () => {
      if (theme === "auto") {
        applyResolvedTheme("auto");
      }
    };
    media.addEventListener("change", onChange);
    return () => media.removeEventListener("change", onChange);
  }

  function setTheme(next: ThemeMode): void {
    theme = next;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_STORAGE_KEY, next);
    }
    applyResolvedTheme(next);
  }

  function cycleTheme(): void {
    const order: ThemeMode[] = ["auto", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  }

  function initLayout(): void {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(LAYOUT_STORAGE_KEY);
    if (saved && isPageLayout(saved)) {
      layout = saved;
    }
  }

  function setLayout(next: PageLayout): void {
    layout = next;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LAYOUT_STORAGE_KEY, next);
    }
  }

  function applyLocaleDocument(next: Locale): void {
    if (typeof document === "undefined") return;
    document.documentElement.lang = next;
    document.title = t(next, "app.title");
  }

  function initLocale(): void {
    if (typeof window === "undefined") return;
    const initial = resolveInitialLocale({
      stored: window.localStorage.getItem(LOCALE_STORAGE_KEY),
      languages: navigator.languages,
      language: navigator.language,
    });
    locale = initial;
    applyLocaleDocument(initial);
  }

  function setLocale(next: Locale): void {
    locale = next;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LOCALE_STORAGE_KEY, next);
    }
    applyLocaleDocument(next);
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
      if (!activeServerId && parsed.servers.length > 0) {
        activeServerId = parsed.servers[0].id;
      }
    } catch (err) {
      loadError = err instanceof Error ? err.message : t(locale, "app.loadErrorFallback");
    } finally {
      loading = false;
    }
  }

  const servers = $derived<ServerCatalog[]>(catalog?.servers ?? []);

  const activeServer = $derived<ServerCatalog | null>(
    servers.find((s) => s.id === activeServerId) ?? servers[0] ?? null,
  );

  const filterViewPool = $derived<CrossServerModEntry[]>(
    activeView === "filter" || paletteQuery.trim().length > 0
      ? evaluateCrossServerQuery(servers, paletteQuery, locale)
      : [],
  );

  const filterViewResults = $derived<CrossServerModEntry[]>(
    sortCrossServerEntries(
      filterCrossServerEntries(filterViewPool, {
        viewSearch: filterViewSearch,
        sideFilters,
        categoryFilters,
        locale,
      }),
      sortBy,
      sortDir,
      locale,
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
      activeView === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
    ),
  );

  const availableCategories = $derived(
    computeAvailableCategories(
      activeView === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
      locale,
    ),
  );

  const filteredMods = $derived(
    filterAndSortMods(activeServer?.mods ?? [], {
      query: searchQuery,
      sideFilters,
      categoryFilters,
      sortBy,
      sortDir,
      locale,
      server: activeServer ?? undefined,
    }),
  );

  const isActiveHybrid = $derived(activeServer ? isHybridServer(activeServer) : false);

  const filteredModItems = $derived(filteredMods.filter((m) => m.kind !== "plugin"));

  const filteredPluginItems = $derived(filteredMods.filter((m) => m.kind === "plugin"));

  function selectServer(serverId: string): void {
    activeServerId = serverId;
    activeView = "server";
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

  function applyQuery(query: string, _serverId?: string): void {
    const trimmed = query.trim();
    if (!trimmed) {
      paletteQuery = "";
      filterViewSearch = "";
      activeView = "server";
      return;
    }
    paletteQuery = trimmed;
    filterViewSearch = "";
    categoryFilters = [];
    activeView = "filter";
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
    activeView = "filter";
  }

  function exitFilterView(clearQuery = false): void {
    activeView = "server";
    if (clearQuery) {
      paletteQuery = "";
      filterViewSearch = "";
      categoryFilters = [];
    }
  }

  function resetFilters(): void {
    if (activeView === "filter") {
      filterViewSearch = "";
      sideFilters = [];
      categoryFilters = [];
      return;
    }
    searchQuery = "";
    sideFilters = [];
    categoryFilters = [];
  }

  async function copyServerPort(): Promise<void> {
    if (activeServer?.port == null) return;
    const portText = String(activeServer.port);
    try {
      await navigator.clipboard.writeText(portText);
      showToast(t(locale, "toast.portCopied", { port: portText }));
    } catch {
      showToast(t(locale, "toast.clipboardUnavailable"));
    }
  }

  function exportFiltered(format: "markdown" | "text"): void {
    if (activeView === "filter") {
      const rows = filterViewResults;
      if (format === "markdown") {
        const filename = "filter-view-mods.md";
        triggerDownload(
          filename,
          formatCrossServerExportMarkdown(rows, paletteQuery, locale),
          "text/markdown;charset=utf-8",
        );
        showToast(tp(locale, "toast.exported", rows.length, { filename }));
        return;
      }
      const filename = "filter-view-mods.txt";
      triggerDownload(
        filename,
        formatCrossServerExportText(rows, paletteQuery, locale),
        "text/plain;charset=utf-8",
      );
      showToast(tp(locale, "toast.exported", rows.length, { filename }));
      return;
    }

    if (!activeServer) return;
    const rows = filteredMods;
    const toastKey = isActiveHybrid ? "toast.exported" : "toast.exportedMods";
    if (format === "markdown") {
      const filename = `${activeServer.id}-mods.md`;
      triggerDownload(
        filename,
        formatExportMarkdown(activeServer, rows, locale),
        "text/markdown;charset=utf-8",
      );
      showToast(tp(locale, toastKey, rows.length, { filename }));
      return;
    }

    const filename = `${activeServer.id}-mods.txt`;
    triggerDownload(
      filename,
      formatExportText(activeServer, rows, locale),
      "text/plain;charset=utf-8",
    );
    showToast(tp(locale, toastKey, rows.length, { filename }));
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
    get activeView() {
      return activeView;
    },
    get activeServer() {
      return activeServer;
    },
    get searchQuery() {
      return searchQuery;
    },
    set searchQuery(v: string) {
      searchQuery = v;
    },
    get paletteQuery() {
      return paletteQuery;
    },
    get filterViewSearch() {
      return filterViewSearch;
    },
    set filterViewSearch(v: string) {
      filterViewSearch = v;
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
    applyQuery,
    openFilterView,
    exitFilterView,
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
    get theme() {
      return theme;
    },
    get layout() {
      return layout;
    },
    get locale() {
      return locale;
    },
    get toastMessage() {
      return toastMessage;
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
    initTheme,
    initLayout,
    initLocale,
    setLocale,
    load,
    selectServer,
    clearSideFilters,
    toggleSideFilter,
    clearCategoryFilters,
    toggleCategoryFilter,
    toggleSort,
    setSort,
    resetFilters,
    setTheme,
    cycleTheme,
    setLayout,
    copyServerPort,
    exportFiltered,
  };
}

export type CatalogStore = ReturnType<typeof createCatalogStore>;

export function formatSyncTime(iso: string, locale: Locale = DEFAULT_LOCALE): string {
  return formatLocalizedSyncTime(iso, locale);
}
