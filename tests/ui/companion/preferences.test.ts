import { existsSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import {
  COMPANION_SKIN_STORAGE_KEY,
  readStoredCompanionSkin,
  saveStoredCompanionSkin,
} from "../../../src/ui/companion/assets/index.js";
import {
  registerCompanionRuntimeReset,
  resetCompanionPreferences,
} from "../../../src/ui/companion/preferences.js";

function stubStorage(): Map<string, string> {
  const store = new Map<string, string>();
  vi.stubGlobal("window", {
    localStorage: {
      getItem: (key: string) => store.get(key) ?? null,
      setItem: (key: string, value: string) => {
        store.set(key, value);
      },
      removeItem: (key: string) => {
        store.delete(key);
      },
    },
  });
  return store;
}

afterEach(() => {
  registerCompanionRuntimeReset(null);
  vi.unstubAllGlobals();
});

describe("companion preference reset", () => {
  it("clears stored companion skin even when the runtime is not loaded", () => {
    const store = stubStorage();
    expect(saveStoredCompanionSkin("data:image/png;base64,AAAA")).toBe(true);
    expect(store.has(COMPANION_SKIN_STORAGE_KEY)).toBe(true);

    resetCompanionPreferences();

    expect(store.has(COMPANION_SKIN_STORAGE_KEY)).toBe(false);
    expect(readStoredCompanionSkin()).toBeNull();
  });

  it("notifies the loaded companion runtime only after clearing storage", () => {
    const store = stubStorage();
    expect(saveStoredCompanionSkin("data:image/png;base64,AAAA")).toBe(true);
    const resetRuntime = vi.fn(() => {
      expect(store.has(COMPANION_SKIN_STORAGE_KEY)).toBe(false);
    });
    registerCompanionRuntimeReset(resetRuntime);

    resetCompanionPreferences();
    expect(resetRuntime).toHaveBeenCalledOnce();

    registerCompanionRuntimeReset(null);
    resetCompanionPreferences();
    expect(resetRuntime).toHaveBeenCalledOnce();
  });
});

function staticValueImports(source: string): string[] {
  const specifiers: string[] = [];
  for (const match of source.matchAll(
    /\bimport\s+(?!type\b)(?:[\s\S]*?\sfrom\s*)?["']([^"']+)["']/g,
  )) {
    specifiers.push(match[1] ?? "");
  }
  for (const match of source.matchAll(/\bexport\s+(?!type\b)[\s\S]*?\sfrom\s*["']([^"']+)["']/g)) {
    specifiers.push(match[1] ?? "");
  }
  return specifiers;
}

function resolveLocalModule(specifier: string, importerPath: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const base = resolve(dirname(importerPath), specifier.replace(/\.(?:js|ts|svelte)$/, ""));
  for (const ext of [".ts", ".svelte", ".js"]) {
    const candidate = `${base}${ext}`;
    if (existsSync(candidate)) return candidate;
  }
  return null;
}

function collectStaticImportGraph(entryPath: string): Set<string> {
  const visited = new Set<string>();
  const queue = [resolve(entryPath)];
  while (queue.length > 0) {
    const filePath = queue.pop();
    if (!filePath || visited.has(filePath)) continue;
    visited.add(filePath);
    const source = readFileSync(filePath, "utf8");
    for (const specifier of staticValueImports(source)) {
      const dependency = resolveLocalModule(specifier, filePath);
      if (dependency) queue.push(dependency);
    }
  }
  return visited;
}

describe("companion reset helper import graph", () => {
  it("does not statically import the default animation pack or companion state", () => {
    const graph = collectStaticImportGraph(
      resolve(process.cwd(), "src/ui/companion/preferences.ts"),
    );

    expect(graph.size).toBeGreaterThan(0);
    const forbidden = [...graph].filter((filePath) =>
      /(?:^|\/)(?:state\.svelte\.ts|assets\.ts|assets\/animation\.ts|assets\/animationData\.ts|assets\/skin\.ts|runtime\.ts|simulation\/|renderer\/)/.test(
        filePath.replaceAll("\\", "/"),
      ),
    );
    expect(forbidden).toEqual([]);
  });
});
