import { afterEach, describe, expect, it, vi } from "vitest";
import { DEFAULT_USER_SETTINGS, type UserSettings } from "../../src/domain/schema.js";
import { createCatalogStore } from "../../src/state/catalog.svelte.js";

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
});
