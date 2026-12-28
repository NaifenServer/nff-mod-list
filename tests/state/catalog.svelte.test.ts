import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModItem, PublishedCatalog } from "../../src/domain/catalogSchema.js";
import { DEFAULT_USER_SETTINGS, type UserSettings } from "../../src/domain/userSettings.js";
import { createCatalogStore } from "../../src/state/catalog.svelte.js";
import { FIXTURE_EN_SERVERS, FIXTURE_EN_UI } from "../fixtures/i18nCatalogs.js";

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
});
