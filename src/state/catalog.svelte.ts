import {
  computeAvailableCategories,
  computeSideCounts,
  filterAndSortMods,
  formatExportMarkdown,
  formatExportText,
  isHybridServer,
} from "../domain/catalog.js";
import {
  isPageLayout,
  type PageLayout,
  type PublishedCatalog,
  PublishedCatalogSchema,
  type ServerCatalog,
  type SideTag,
  type SortDir,
  type SortField,
  type ThemeMode,
  type UiLanguage,
} from "../domain/schema.js";

const THEME_STORAGE_KEY = "nff-theme";
const LAYOUT_STORAGE_KEY = "nff-layout";
const LANGUAGE_STORAGE_KEY = "nff-language";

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

  let activeServerId = $state<string>("");
  let searchQuery = $state("");
  let sideFilters = $state<SideTag[]>([]);
  let categoryFilters = $state<string[]>([]);
  let sortBy = $state<SortField>("name");
  let sortDir = $state<SortDir>("asc");
  let theme = $state<ThemeMode>("auto");
  let layout = $state<PageLayout>("default");
  let language = $state<UiLanguage>("zh-CN");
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

  function applyLanguage(next: UiLanguage): void {
    if (typeof document !== "undefined") {
      document.documentElement.lang = next;
    }
  }

  function initLanguage(): void {
    if (typeof window === "undefined") return;
    const saved = window.localStorage.getItem(LANGUAGE_STORAGE_KEY);
    const initial: UiLanguage = saved === "en" || saved === "zh-CN" ? saved : "zh-CN";
    language = initial;
    applyLanguage(initial);
  }

  function setLanguage(next: UiLanguage): void {
    language = next;
    if (typeof window !== "undefined") {
      window.localStorage.setItem(LANGUAGE_STORAGE_KEY, next);
    }
    applyLanguage(next);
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
      loadError = err instanceof Error ? err.message : "加载数据失败";
    } finally {
      loading = false;
    }
  }

  const servers = $derived<ServerCatalog[]>(catalog?.servers ?? []);

  const activeServer = $derived<ServerCatalog | null>(
    servers.find((s) => s.id === activeServerId) ?? servers[0] ?? null,
  );

  const sideCounts = $derived(computeSideCounts(activeServer?.mods ?? []));

  const availableCategories = $derived(computeAvailableCategories(activeServer?.mods ?? []));

  const filteredMods = $derived(
    filterAndSortMods(activeServer?.mods ?? [], {
      query: searchQuery,
      sideFilters,
      categoryFilters,
      sortBy,
      sortDir,
      server: activeServer ?? undefined,
    }),
  );

  const isActiveHybrid = $derived(activeServer ? isHybridServer(activeServer) : false);

  const filteredModItems = $derived(filteredMods.filter((m) => m.kind !== "plugin"));

  const filteredPluginItems = $derived(filteredMods.filter((m) => m.kind === "plugin"));

  function selectServer(serverId: string): void {
    activeServerId = serverId;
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

  function applyQuery(query: string, serverId?: string): void {
    if (serverId && serverId !== activeServer?.id && servers.some((srv) => srv.id === serverId)) {
      activeServerId = serverId;
      categoryFilters = [];
    }
    searchQuery = query;
  }

  function resetFilters(): void {
    searchQuery = "";
    sideFilters = [];
    categoryFilters = [];
  }

  async function copyServerPort(): Promise<void> {
    if (activeServer?.port == null) return;
    const portText = String(activeServer.port);
    try {
      await navigator.clipboard.writeText(portText);
      showToast(language === "en" ? `Copied port: ${portText}` : `已复制端口：${portText}`);
    } catch {
      showToast(
        language === "en"
          ? "Clipboard unavailable; check browser permissions"
          : "剪贴板不可用，请检查浏览器权限",
      );
    }
  }

  function exportFiltered(format: "markdown" | "text"): void {
    if (!activeServer) return;
    const rows = filteredMods;
    if (format === "markdown") {
      const filename = `${activeServer.id}-mods.md`;
      triggerDownload(
        filename,
        formatExportMarkdown(activeServer, rows),
        "text/markdown;charset=utf-8",
      );
      showToast(
        language === "en"
          ? `Exported ${rows.length} entries: ${filename}`
          : `已导出${rows.length}个模组：${filename}`,
      );
      return;
    }

    const filename = `${activeServer.id}-mods.txt`;
    triggerDownload(filename, formatExportText(activeServer, rows), "text/plain;charset=utf-8");
    showToast(
      language === "en"
        ? `Exported ${rows.length} entries: ${filename}`
        : `已导出${rows.length}个模组：${filename}`,
    );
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
    get activeServer() {
      return activeServer;
    },
    get searchQuery() {
      return searchQuery;
    },
    set searchQuery(v: string) {
      searchQuery = v;
    },
    applyQuery,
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
    get language() {
      return language;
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
    initLanguage,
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
    setLanguage,
    copyServerPort,
    exportFiltered,
  };
}

export type CatalogStore = ReturnType<typeof createCatalogStore>;

export function formatSyncTime(iso: string, language: UiLanguage = "zh-CN"): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(language === "en" ? "en-US" : "zh-CN", {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}
