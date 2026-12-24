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
import { getServerDisplayName } from "../domain/localize.js";
import { parseQueryPlan } from "../domain/query.js";
import {
  DEFAULT_USER_SETTINGS,
  isPageView,
  type Locale,
  type ModItem,
  type MotionMode,
  type PageView,
  type PublishedCatalog,
  PublishedCatalogSchema,
  parseStoredUserSettings,
  type ServerCatalog,
  type SideTag,
  type SortDir,
  type SortField,
  type ThemeMode,
  type UserSettings,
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
const VIEW_STORAGE_KEY = "nff-view";
const LEGACY_VIEW_STORAGE_KEY = "nff-layout";
const SETTINGS_STORAGE_KEY = "nff-settings";
const LEGACY_PREFS_STORAGE_KEY = "nff-prefs";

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

  let activeMode = $state<"server" | "filter">("server");
  let activeServerId = $state<string>("");
  let searchQuery = $state("");
  let paletteQuery = $state("");
  let filterViewSearch = $state("");
  let sideFilters = $state<SideTag[]>([]);
  let categoryFilters = $state<string[]>([]);
  let sortBy = $state<SortField>("name");
  let sortDir = $state<SortDir>("asc");
  let theme = $state<ThemeMode>("auto");
  let view = $state<PageView>("list");
  let locale = $state<Locale>(DEFAULT_LOCALE);
  let settings = $state<UserSettings>({ ...DEFAULT_USER_SETTINGS });
  let toastMessage = $state<string | null>(null);
  let toastTone = $state<"success" | "error">("success");

  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function clearToastTimer(): void {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = undefined;
    }
  }

  function scheduleToastDismiss(): void {
    clearToastTimer();
    if (!toastMessage) return;
    toastTimer = setTimeout(() => {
      toastMessage = null;
      toastTimer = undefined;
    }, 2400);
  }

  function showToast(message: string, tone: "success" | "error" = "success"): void {
    toastMessage = message;
    toastTone = tone;
    scheduleToastDismiss();
  }

  function dismissToast(): void {
    clearToastTimer();
    toastMessage = null;
  }

  function pauseToast(): void {
    clearToastTimer();
  }

  function resumeToast(): void {
    if (toastMessage) {
      scheduleToastDismiss();
    }
  }

  function readStoredTheme(): ThemeMode {
    if (typeof window === "undefined") return "auto";
    try {
      const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
      return saved === "light" || saved === "dark" ? saved : "auto";
    } catch {
      return "auto";
    }
  }

  function applyResolvedTheme(mode: ThemeMode): void {
    if (typeof document === "undefined" || typeof window === "undefined") return;
    const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
    const isDark = mode === "dark" || (mode === "auto" && prefersDark);
    document.documentElement.classList.toggle("dark", isDark);
    const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
    if (meta) {
      meta.content = mode === "auto" ? "light dark" : mode;
    }
  }

  function initTheme(): () => void {
    if (typeof window === "undefined") return () => {};
    const initial = readStoredTheme();
    theme = initial;
    applyResolvedTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      if (theme === "auto") {
        applyResolvedTheme("auto");
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = readStoredTheme();
      theme = next;
      applyResolvedTheme(next);
    };
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }

  function setTheme(next: ThemeMode): void {
    theme = next;
    if (typeof window !== "undefined") {
      try {
        if (next === "auto") {
          window.localStorage.removeItem(THEME_STORAGE_KEY);
        } else {
          window.localStorage.setItem(THEME_STORAGE_KEY, next);
        }
      } catch {
        // Ignore storage errors when site data is blocked.
      }
    }
    applyResolvedTheme(next);
  }

  function cycleTheme(): void {
    const order: ThemeMode[] = ["auto", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  }

  function initView(): void {
    if (typeof window === "undefined") return;
    try {
      const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
      if (saved && isPageView(saved)) {
        view = saved;
      }
      window.localStorage.removeItem(LEGACY_VIEW_STORAGE_KEY);
    } catch {
      // Ignore storage errors when site data is blocked.
    }
  }

  function setView(next: PageView): void {
    view = next;
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(VIEW_STORAGE_KEY, next);
      } catch {
        // Ignore storage errors when site data is blocked.
      }
    }
  }

  function applyMotionPreference(mode: MotionMode): void {
    if (typeof document === "undefined") return;
    if (mode === "system") {
      document.documentElement.removeAttribute("data-motion");
    } else {
      document.documentElement.setAttribute("data-motion", mode);
    }
  }

  function initSettings(): void {
    if (typeof window === "undefined") return;
    try {
      let saved = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
      if (saved === null) {
        const legacy = window.localStorage.getItem(LEGACY_PREFS_STORAGE_KEY);
        if (legacy !== null) {
          saved = legacy;
          try {
            window.localStorage.setItem(SETTINGS_STORAGE_KEY, legacy);
            window.localStorage.removeItem(LEGACY_PREFS_STORAGE_KEY);
          } catch {
            // Keep the migrated value even when storage writes are blocked.
          }
        }
      }
      settings = parseStoredUserSettings(saved);
    } catch {
      settings = { ...DEFAULT_USER_SETTINGS };
    }
    applyMotionPreference(settings.motionMode);
  }

  function updateSettings(patch: Partial<UserSettings>): void {
    const next: UserSettings = { ...settings, ...patch };
    settings = next;
    applyMotionPreference(next.motionMode);
    if (typeof window !== "undefined") {
      try {
        window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors when site data is blocked.
      }
    }
  }

  function resetSettings(): void {
    setTheme("auto");
    setView("list");
    settings = { ...DEFAULT_USER_SETTINGS };
    applyMotionPreference("system");
    if (typeof window !== "undefined") {
      try {
        window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_PREFS_STORAGE_KEY);
        window.localStorage.removeItem(VIEW_STORAGE_KEY);
        window.localStorage.removeItem(LEGACY_VIEW_STORAGE_KEY);
      } catch {
        // Ignore storage errors when site data is blocked.
      }
    }
  }

  function syncDocumentTitle(
    nextLocale: Locale = locale,
    server: ServerCatalog | null = activeServer,
  ): void {
    if (typeof document === "undefined") return;
    const appTitle = t(nextLocale, "app.title");
    document.title = server
      ? `${getServerDisplayName(server, nextLocale)} | ${appTitle}`
      : appTitle;
  }

  function applyLocaleDocument(next: Locale): void {
    if (typeof document === "undefined") return;
    document.documentElement.lang = next;
    syncDocumentTitle(next, activeServer);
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
    activeMode === "filter" || paletteQuery.trim().length > 0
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
      activeMode === "filter"
        ? filterViewPool.map((entry) => entry.mod)
        : (activeServer?.mods ?? []),
    ),
  );

  const availableCategories = $derived(
    computeAvailableCategories(
      activeMode === "filter"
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

  const hasActiveFilters = $derived(
    searchQuery.trim().length > 0 || sideFilters.length > 0 || categoryFilters.length > 0,
  );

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

  function applyQuery(query: string): void {
    const trimmed = query.trim();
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
    activeMode = "filter";
  }

  function exitFilterView(clearQuery = false): void {
    activeMode = "server";
    if (clearQuery) {
      paletteQuery = "";
      filterViewSearch = "";
      categoryFilters = [];
    }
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

  async function copyServerPort(): Promise<boolean> {
    if (activeServer?.port == null) return false;
    const portText = String(activeServer.port);
    try {
      await navigator.clipboard.writeText(portText);
      showToast(t(locale, "toast.portCopied", { port: portText }));
      return true;
    } catch {
      showToast(t(locale, "toast.clipboardUnavailable"), "error");
      return false;
    }
  }

  function exportFiltered(format: "markdown" | "text", modsOverride?: readonly ModItem[]): void {
    const exportOptions = { includeMachineTranslation: settings.translatedDesc !== "off" };
    if (activeMode === "filter") {
      const rows = filterViewResults;
      if (format === "markdown") {
        const filename = "filter-view-mods.md";
        triggerDownload(
          filename,
          formatCrossServerExportMarkdown(rows, paletteQuery, locale, exportOptions),
          "text/markdown;charset=utf-8",
        );
        showToast(tp(locale, "toast.exported", rows.length, { filename }));
        return;
      }
      const filename = "filter-view-mods.txt";
      triggerDownload(
        filename,
        formatCrossServerExportText(rows, paletteQuery, locale, exportOptions),
        "text/plain;charset=utf-8",
      );
      showToast(tp(locale, "toast.exported", rows.length, { filename }));
      return;
    }

    if (!activeServer) return;
    const rows = modsOverride ?? filteredMods;
    const toastKey = isActiveHybrid ? "toast.exported" : "toast.exportedMods";
    if (format === "markdown") {
      const filename = `${activeServer.id}-mods.md`;
      triggerDownload(
        filename,
        formatExportMarkdown(activeServer, rows, locale, exportOptions),
        "text/markdown;charset=utf-8",
      );
      showToast(tp(locale, toastKey, rows.length, { filename }));
      return;
    }

    const filename = `${activeServer.id}-mods.txt`;
    triggerDownload(
      filename,
      formatExportText(activeServer, rows, locale, exportOptions),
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
    get activeMode() {
      return activeMode;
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
    get view() {
      return view;
    },
    get locale() {
      return locale;
    },
    get settings() {
      return settings;
    },
    get toastMessage() {
      return toastMessage;
    },
    get toastTone() {
      return toastTone;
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
    initTheme,
    initView,
    initLocale,
    initSettings,
    updateSettings,
    resetSettings,
    setLocale,
    syncDocumentTitle,
    load,
    selectServer,
    clearSideFilters,
    toggleSideFilter,
    clearCategoryFilters,
    toggleCategoryFilter,
    toggleSort,
    resetFilters,
    setTheme,
    cycleTheme,
    setView,
    copyServerPort,
    exportFiltered,
    showToast,
    dismissToast,
    pauseToast,
    resumeToast,
  };
}

export type CatalogStore = ReturnType<typeof createCatalogStore>;

export function formatSyncTime(iso: string, locale: Locale = DEFAULT_LOCALE): string {
  return formatLocalizedSyncTime(iso, locale);
}
