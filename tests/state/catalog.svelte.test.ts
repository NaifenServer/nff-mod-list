import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModItem, PublishedCatalog } from "../../src/domain/shared/catalogSchema.js";
import { DEFAULT_USER_SETTINGS, type UserSettings } from "../../src/domain/userSettings.js";
import { createCatalogStore } from "../../src/state/catalog.svelte.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_EN_UI,
  FIXTURE_ZH_CN_SERVERS,
  FIXTURE_ZH_CN_UI,
} from "../fixtures/i18nCatalogs.js";

function createStorage(entries: Record<string, string>): Storage {
  const values = new Map(Object.entries(entries));
  return {
    get length() {
      return values.size;
    },
    clear: () => values.clear(),
    getItem: (key: string) => values.get(key) ?? null,
    key: (index: number) => [...values.keys()][index] ?? null,
    removeItem: (key: string) => {
      values.delete(key);
    },
    setItem: (key: string, value: string) => {
      values.set(key, value);
    },
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("catalog store terminology migration", () => {
  it("migrates legacy nff-prefs settings to nff-settings", () => {
    const stored: Partial<UserSettings> = {
      keyboardShortcuts: false,
      listDensity: "compact",
      showSearchFallbacks: false,
    };
    const storage = createStorage({
      "nff-prefs": JSON.stringify(stored),
    });
    vi.stubGlobal("window", { localStorage: storage });

    const store = createCatalogStore();
    store.initSettings();

    expect(store.settings).toEqual({ ...DEFAULT_USER_SETTINGS, ...stored });
    expect(storage.getItem("nff-settings")).toBe(JSON.stringify(stored));
    expect(storage.getItem("nff-prefs")).toBeNull();
  });

  it("clears legacy nff-layout storage and defaults the view to list", () => {
    const storage = createStorage({
      "nff-layout": "default",
    });
    vi.stubGlobal("window", { localStorage: storage });

    const store = createCatalogStore();
    store.initView();

    expect(store.view).toBe("list");
    expect(storage.getItem("nff-layout")).toBeNull();
  });

  it("persists table view, restores it on initView, and resets to list", () => {
    const storage = createStorage({});
    vi.stubGlobal("window", { localStorage: storage });

    const store = createCatalogStore();
    store.setView("table");
    expect(store.view).toBe("table");
    expect(storage.getItem("nff-view")).toBe("table");

    const reloaded = createCatalogStore();
    reloaded.initView();
    expect(reloaded.view).toBe("table");

    reloaded.resetSettings();
    expect(reloaded.view).toBe("list");
    expect(storage.getItem("nff-view")).toBeNull();
  });

  it("persists minecraft view, restores it on initView, and sets explicit sort field/dir", () => {
    const storage = createStorage({});
    vi.stubGlobal("window", { localStorage: storage });

    const store = createCatalogStore();
    store.setView("minecraft");
    expect(store.view).toBe("minecraft");
    expect(storage.getItem("nff-view")).toBe("minecraft");

    store.setSort("side", "desc");
    expect(store.sortBy).toBe("side");
    expect(store.sortDir).toBe("desc");

    const reloaded = createCatalogStore();
    reloaded.initView();
    expect(reloaded.view).toBe("minecraft");

    reloaded.resetSettings();
    expect(reloaded.view).toBe("list");
    expect(storage.getItem("nff-view")).toBeNull();
  });

  it("uses localized server display names in the document title", () => {
    vi.stubGlobal("document", { title: "" });

    const store = createCatalogStore();
    store.syncDocumentTitle("en", {
      id: "ISG1.3",
      name: "stale-server-name",
      loader: "Forge",
      mcVersion: "1.16.5",
      port: null,
      lastSyncedAt: "2026-12-20T00:00:00.000Z",
      mods: [],
    });

    expect(document.title).toBe(
      `${FIXTURE_EN_SERVERS.servers["ISG1.3"]} | ${FIXTURE_EN_UI.app.title}`,
    );
  });

  it("exports server mods in the caller-supplied override order", async () => {
    const makeMod = (id: string, nameEn: string): ModItem => ({
      id,
      modId: id,
      filename: `${id}.jar`,
      source: "server",
      kind: "mod",
      loader: "Fabric",
      nameZh: null,
      nameEn,
      version: "1.0.0",
      side: "both_required",
      sideDetail: "Test",
      iconUrl: null,
      description: null,
      categories: [],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: {
        modrinth: "https://modrinth.com/mods?q=test",
        curseforge: "https://www.curseforge.com/minecraft/search?search=test",
        mcmod: "https://search.mcmod.cn/s?key=test",
      },
    });
    const modA = makeMod("alpha", "Alpha");
    const modB = makeMod("beta", "Beta");
    const catalog: PublishedCatalog = {
      schemaVersion: 1,
      generatedAt: "2026-12-20T00:00:00.000Z",
      servers: [
        {
          id: "srv-1",
          name: "Server One",
          loader: "Fabric",
          mcVersion: "1.21.1",
          port: 25565,
          lastSyncedAt: "2026-12-20T00:00:00.000Z",
          mods: [modA, modB],
        },
      ],
    };

    let capturedBlob: Blob | null = null;
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => catalog,
    }));
    vi.spyOn(URL, "createObjectURL").mockImplementation((blob: Blob | MediaSource) => {
      if (blob instanceof Blob) capturedBlob = blob;
      return "blob:mock";
    });
    vi.spyOn(URL, "revokeObjectURL").mockImplementation(() => {});
    vi.stubGlobal("document", {
      createElement: () => ({
        href: "",
        download: "",
        click: () => {},
        remove: () => {},
      }),
      body: { appendChild: () => {} },
    });

    const store = createCatalogStore();
    await store.load();
    expect(store.loadError).toBeNull();
    expect(store.activeServer?.id).toBe("srv-1");
    store.exportFiltered("text", [modB, modA]);

    if (!capturedBlob) {
      throw new Error("Expected exportFiltered to create a downloadable Blob");
    }
    const exportedText = await (capturedBlob as Blob).text();
    expect(exportedText.indexOf("Beta")).toBeGreaterThan(-1);
    expect(exportedText.indexOf("Alpha")).toBeGreaterThan(exportedText.indexOf("Beta"));
  });

  it("enforces dark mode in minecraft view while preserving saved light preference", () => {
    const storage = createStorage({
      "nff-theme": "light",
    });
    const classes = new Set<string>();
    const meta = { content: "light dark" };
    vi.stubGlobal("window", {
      localStorage: storage,
      matchMedia: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    vi.stubGlobal("document", {
      documentElement: {
        classList: {
          toggle: (name: string, force?: boolean) => {
            const next = force ?? !classes.has(name);
            if (next) classes.add(name);
            else classes.delete(name);
            return next;
          },
        },
        setAttribute: () => {},
        removeAttribute: () => {},
      },
      querySelector: (selector: string) => (selector === 'meta[name="color-scheme"]' ? meta : null),
    });

    const store = createCatalogStore();
    const cleanup = store.initTheme();
    store.initView();
    expect(store.theme).toBe("light");
    expect(classes.has("dark")).toBe(false);
    expect(meta.content).toBe("light");

    // Switching to minecraft forces dark mode without mutating stored preference
    store.setView("minecraft");
    expect(classes.has("dark")).toBe(true);
    expect(meta.content).toBe("dark");
    expect(store.theme).toBe("light");
    expect(storage.getItem("nff-theme")).toBe("light");

    // setTheme("light"), setTheme("auto"), and cycleTheme() are blocked in minecraft view
    store.setTheme("light");
    store.setTheme("auto");
    store.cycleTheme();
    expect(store.theme).toBe("light");
    expect(storage.getItem("nff-theme")).toBe("light");
    expect(classes.has("dark")).toBe(true);
    expect(meta.content).toBe("dark");

    // Returning to list restores saved light mode
    store.setView("list");
    expect(classes.has("dark")).toBe(false);
    expect(meta.content).toBe("light");

    // Startup with saved minecraft view + light theme enforces dark mode regardless of order
    storage.setItem("nff-view", "minecraft");
    const reloaded = createCatalogStore();
    const cleanupReloaded = reloaded.initTheme();
    reloaded.initView();
    expect(reloaded.view).toBe("minecraft");
    expect(reloaded.theme).toBe("light");
    expect(classes.has("dark")).toBe(true);
    expect(meta.content).toBe("dark");

    // resetSettings atomically switches from minecraft to list and resets theme to auto
    reloaded.resetSettings();
    expect(reloaded.view).toBe("list");
    expect(reloaded.theme).toBe("auto");
    expect(storage.getItem("nff-theme")).toBeNull();
    expect(storage.getItem("nff-view")).toBeNull();
    expect(classes.has("dark")).toBe(false);
    expect(meta.content).toBe("light dark");

    cleanup();
    cleanupReloaded();
  });

  it("handles throwing localStorage gracefully during initLocale and setLocale", () => {
    const throwingStorage = {
      getItem: () => {
        throw new Error("SecurityError");
      },
      setItem: () => {
        throw new Error("QuotaExceededError");
      },
    };
    vi.stubGlobal("window", { localStorage: throwingStorage });
    vi.stubGlobal("navigator", { languages: ["zh-CN"], language: "zh-CN" });
    vi.stubGlobal("document", { documentElement: { lang: "" }, title: "" });

    const store = createCatalogStore();
    expect(() => store.initLocale()).not.toThrow();
    expect(store.locale).toBe("zh-CN");
    expect(() => store.setLocale("en")).not.toThrow();
    expect(store.locale).toBe("en");
    expect(document.documentElement.lang).toBe("en");
  });

  it("scopes Filter View server selection, reflects AND Server into paletteQuery, and preserves eligible tabs", async () => {
    const makeMod = (id: string, nameEn: string, side: ModItem["side"], cat: string): ModItem => ({
      id,
      modId: id,
      filename: `${id}.jar`,
      source: "server",
      kind: "mod",
      loader: "Fabric",
      nameZh: null,
      nameEn,
      version: "1.0.0",
      side,
      sideDetail: "Test",
      iconUrl: null,
      description: null,
      categories: [cat],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: {
        modrinth: `https://modrinth.com/mods?q=${id}`,
        curseforge: `https://www.curseforge.com/minecraft/search?search=${id}`,
        mcmod: `https://search.mcmod.cn/s?key=${id}`,
      },
    });
    const catalog: PublishedCatalog = {
      schemaVersion: 1,
      generatedAt: "2026-12-20T00:00:00.000Z",
      servers: [
        {
          id: "srv-a",
          name: "Alpha",
          loader: "Fabric",
          mcVersion: "1.21.1",
          port: null,
          lastSyncedAt: "2026-12-20T00:00:00.000Z",
          mods: [makeMod("alpha-mod", "Alpha Mod", "both_required", "technology")],
        },
        {
          id: "srv-b",
          name: "Beta",
          loader: "Forge",
          mcVersion: "1.20.1",
          port: null,
          lastSyncedAt: "2026-12-20T00:00:00.000Z",
          mods: [makeMod("beta-mod", "Beta Mod", "server_only", "magic")],
        },
        {
          id: "srv-c",
          name: "Gamma",
          loader: "NeoForge",
          mcVersion: "1.21.1",
          port: null,
          lastSyncedAt: "2026-12-20T00:00:00.000Z",
          mods: [makeMod("gamma-mod", "Gamma Mod", "client_optional", "utility")],
        },
      ],
    };
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => catalog,
    }));

    const store = createCatalogStore();
    await store.load();

    // Limiting via OR restricts filterViewServers to matching servers only.
    store.applyQuery('Filters:(Server:"Alpha" OR Server:"Beta")');
    expect(store.filterViewServers.map((s) => s.id)).toEqual(["srv-a", "srv-b"]);
    expect(store.filterViewPinnedServerId).toBeNull();
    expect(store.filterViewResults.length).toBe(2);

    // Selecting Alpha reflects AND Server:"Alpha" into paletteQuery while keeping Beta tab visible.
    store.toggleFilterViewServer("srv-a");
    expect(store.paletteQuery).toBe(
      'Filters:((Server:"Alpha" OR Server:"Beta") AND Server:"Alpha")',
    );
    expect(store.filterViewServers.map((s) => s.id)).toEqual(["srv-a", "srv-b"]);
    expect(store.filterViewBaseServerMatchCounts).toEqual({ "srv-a": 1, "srv-b": 1 });
    expect(store.filterViewResults.map((e) => e.server.id)).toEqual(["srv-a"]);
    expect(store.filterViewPool.map((e) => e.server.id)).toEqual(["srv-a"]);
    expect(store.sideCounts.server).toBe(1);
    expect(store.sideCounts.client).toBe(1);
    expect(store.availableCategories.map((c) => c.id)).toEqual(["technology"]);

    // Switching to Beta replaces Alpha instead of chaining AND Server:"Alpha" AND Server:"Beta".
    store.toggleFilterViewServer("srv-b");
    expect(store.paletteQuery).toBe(
      'Filters:((Server:"Alpha" OR Server:"Beta") AND Server:"Beta")',
    );
    expect(store.filterViewResults.map((e) => e.server.id)).toEqual(["srv-b"]);

    // Toggling Beta off restores base query.
    store.toggleFilterViewServer("srv-b");
    expect(store.paletteQuery).toBe('Filters:(Server:"Alpha" OR Server:"Beta")');
    expect(store.filterViewResults.length).toBe(2);

    // Calling openFilterView() while already in filter mode clears server-tab scope.
    store.setFilterViewServer("srv-a");
    expect(store.filterViewScopedServer?.id).toBe("srv-a");
    store.openFilterView();
    expect(store.filterViewScopedServer).toBeNull();

    // Negation query excludes Gamma from filterViewServers.
    store.applyQuery('Filters:(NOT Server:"Gamma")');
    expect(store.filterViewScopedServer).toBeNull();
    expect(store.filterViewServers.map((s) => s.id)).toEqual(["srv-a", "srv-b"]);

    // Single-server query pins that server and avoids duplicate AND Server:"...".
    store.applyQuery('Filters:(Server:"Alpha")');
    expect(store.filterViewServers.map((s) => s.id)).toEqual(["srv-a"]);
    expect(store.filterViewPinnedServerId).toBe("srv-a");
    store.toggleFilterViewServer("srv-a");
    expect(store.paletteQuery).toBe('Filters:(Server:"Alpha")');

    // selectServer still exits Filter View into server mode.
    store.selectServer("srv-b");
    expect(store.activeMode).toBe("server");
    expect(store.activeServer?.id).toBe("srv-b");
  });

  it("resets preferences atomically, clears owned keys, and leaves companion skin storage", () => {
    const storage = createStorage({});
    vi.stubGlobal("window", {
      localStorage: storage,
      matchMedia: () => ({
        matches: false,
        addEventListener: () => {},
        removeEventListener: () => {},
      }),
      addEventListener: () => {},
      removeEventListener: () => {},
    });
    const classes = new Set<string>();
    const attributes = new Map<string, string>();
    const meta = { content: "light dark" };
    vi.stubGlobal("document", {
      title: "",
      documentElement: {
        lang: "",
        classList: {
          toggle: (name: string, force?: boolean) => {
            const next = force ?? !classes.has(name);
            if (next) classes.add(name);
            else classes.delete(name);
            return next;
          },
        },
        setAttribute: (name: string, value: string) => {
          attributes.set(name, value);
        },
        removeAttribute: (name: string) => {
          attributes.delete(name);
        },
      },
      querySelector: (selector: string) => (selector === 'meta[name="color-scheme"]' ? meta : null),
    });
    vi.stubGlobal("navigator", { languages: ["en-US"], language: "en-US" });

    const store = createCatalogStore();
    store.initTheme();
    store.initView();
    store.initSettings();
    store.initLocale();
    store.setView("table");
    store.setTheme("dark");
    store.updateSettings({ motionMode: "reduce", translatedDesc: "off" });
    store.setLocale("zh-CN");
    storage.setItem("nff-prefs", '{"motionMode":"reduce"}');
    storage.setItem("nff-layout", "default");
    storage.setItem("nff-companion-skin", "data:image/png;base64,AAAA");

    expect(store.view).toBe("table");
    expect(store.theme).toBe("dark");
    expect(store.locale).toBe("zh-CN");
    expect(attributes.get("data-motion")).toBe("reduce");

    const setItem = vi.spyOn(storage, "setItem");
    const removeItem = vi.spyOn(storage, "removeItem");
    store.resetSettings();

    expect(setItem).not.toHaveBeenCalled();
    expect(removeItem.mock.calls.map(([key]) => key)).not.toContain("nff-companion-skin");
    expect(removeItem.mock.calls.map(([key]) => key)).not.toContain("nff-locale");
    expect(store.view).toBe("list");
    expect(store.theme).toBe("auto");
    expect(store.locale).toBe("zh-CN");
    expect(store.settings).toEqual(DEFAULT_USER_SETTINGS);
    expect(storage.getItem("nff-settings")).toBeNull();
    expect(storage.getItem("nff-prefs")).toBeNull();
    expect(storage.getItem("nff-view")).toBeNull();
    expect(storage.getItem("nff-layout")).toBeNull();
    expect(storage.getItem("nff-theme")).toBeNull();
    expect(storage.getItem("nff-locale")).toBe("zh-CN");
    expect(storage.getItem("nff-companion-skin")).toBe("data:image/png;base64,AAAA");
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(document.title).toBe(FIXTURE_ZH_CN_UI.app.title);
    expect(classes.has("dark")).toBe(false);
    expect(meta.content).toBe("light dark");
    expect(attributes.has("data-motion")).toBe(false);
  });

  it("updates locale document title and lang through store locale switches", async () => {
    const storage = createStorage({});
    vi.stubGlobal("window", { localStorage: storage });
    vi.stubGlobal("navigator", { languages: ["zh-CN"], language: "zh-CN" });
    vi.stubGlobal("document", { title: "", documentElement: { lang: "" } });
    const catalog: PublishedCatalog = {
      schemaVersion: 1,
      generatedAt: "2026-12-20T00:00:00.000Z",
      servers: [
        {
          id: "ISG1.3",
          name: "stale-server-name",
          loader: "Forge",
          mcVersion: "1.16.5",
          port: null,
          lastSyncedAt: "2026-12-20T00:00:00.000Z",
          mods: [],
        },
      ],
    };
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => catalog,
    }));

    const store = createCatalogStore();
    store.initLocale();
    await store.load();
    expect(store.locale).toBe("zh-CN");
    store.syncDocumentTitle();
    expect(document.documentElement.lang).toBe("zh-CN");
    expect(document.title).toBe(
      `${FIXTURE_ZH_CN_SERVERS.servers["ISG1.3"]} | ${FIXTURE_ZH_CN_UI.app.title}`,
    );

    store.setLocale("en");
    expect(store.locale).toBe("en");
    expect(storage.getItem("nff-locale")).toBe("en");
    expect(document.documentElement.lang).toBe("en");
    expect(document.title).toBe(
      `${FIXTURE_EN_SERVERS.servers["ISG1.3"]} | ${FIXTURE_EN_UI.app.title}`,
    );
  });

  it("derives server-mode filtered mods, plugin split, counts, and active filter state", async () => {
    const makeMod = (
      id: string,
      nameEn: string,
      side: ModItem["side"],
      category: string,
      kind: ModItem["kind"],
    ): ModItem => ({
      id,
      modId: id,
      filename: `${id}.jar`,
      source: "server",
      kind,
      loader: "Fabric",
      nameZh: null,
      nameEn,
      version: "1.0.0",
      side,
      sideDetail: "Test",
      iconUrl: null,
      description: null,
      categories: [category],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: {
        modrinth: `https://modrinth.com/mods?q=${id}`,
        curseforge: `https://www.curseforge.com/minecraft/search?search=${id}`,
        mcmod: `https://search.mcmod.cn/s?key=${id}`,
      },
    });
    const catalog: PublishedCatalog = {
      schemaVersion: 1,
      generatedAt: "2026-12-20T00:00:00.000Z",
      servers: [
        {
          id: "srv-1",
          name: "Server One",
          loader: "Fabric",
          mcVersion: "1.21.1",
          port: null,
          lastSyncedAt: "2026-12-20T00:00:00.000Z",
          mods: [
            makeMod("alpha-mod", "Alpha", "both_required", "technology", "mod"),
            makeMod("beta-mod", "Beta", "server_only", "magic", "mod"),
            makeMod("gamma-plugin", "Gamma", "server_only", "utility", "plugin"),
          ],
        },
      ],
    };
    vi.stubGlobal("fetch", async () => ({
      ok: true,
      json: async () => catalog,
    }));

    const store = createCatalogStore();
    await store.load();

    expect(store.filteredMods.map((m) => m.id)).toEqual(["alpha-mod", "beta-mod", "gamma-plugin"]);
    expect(store.filteredModItems.map((m) => m.id)).toEqual(["alpha-mod", "beta-mod"]);
    expect(store.filteredPluginItems.map((m) => m.id)).toEqual(["gamma-plugin"]);
    expect(store.sideCounts).toEqual({ server: 3, client: 1, unknown: 0 });
    expect(store.availableCategories.map((c) => c.id).sort()).toEqual([
      "magic",
      "technology",
      "utility",
    ]);
    expect(store.hasActiveFilters).toBe(false);
    expect(store.isActiveHybrid).toBe(true);

    store.searchQuery = "alpha";
    expect(store.hasActiveFilters).toBe(true);
    expect(store.filteredMods.map((m) => m.id)).toEqual(["alpha-mod"]);

    store.searchQuery = "";
    store.toggleSideFilter("client");
    expect(store.sideFilters).toEqual(["client"]);
    expect(store.filteredMods.map((m) => m.id)).toEqual(["alpha-mod"]);
    expect(store.filteredPluginItems).toEqual([]);

    store.resetFilters();
    expect(store.hasActiveFilters).toBe(false);
    expect(store.filteredMods).toHaveLength(3);

    store.toggleCategoryFilter("magic");
    expect(store.categoryFilters).toEqual(["magic"]);
    expect(store.filteredMods.map((m) => m.id)).toEqual(["beta-mod"]);

    store.resetFilters();
    store.setSort("name", "desc");
    expect(store.sortBy).toBe("name");
    expect(store.sortDir).toBe("desc");
    expect(store.filteredMods.map((m) => m.id)).toEqual(["gamma-plugin", "beta-mod", "alpha-mod"]);

    store.setSort("side", "asc");
    expect(store.sortBy).toBe("side");
    expect(store.sortDir).toBe("asc");
  });
});
