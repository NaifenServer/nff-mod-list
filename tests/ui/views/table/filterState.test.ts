import { describe, expect, it } from "vitest";
import type { ModItem, ServerCatalog } from "../../../../src/domain/shared/catalogSchema.js";
import type { CrossServerModEntry } from "../../../../src/domain/crossServer.js";
import { DEFAULT_USER_SETTINGS } from "../../../../src/domain/userSettings.js";
import {
  nextTableFilterLocalSort,
  resolveTableFilterColumnVisibility,
  sortCrossServerTableEntries,
} from "../../../../src/ui/views/table/filterState.js";

function makeMod(overrides: Partial<ModItem> & { id: string; nameEn: string }): ModItem {
  return {
    modId: overrides.id,
    filename: overrides.filename ?? `${overrides.id}.jar`,
    source: "server",
    kind: "mod",
    loader: "Fabric",
    nameZh: null,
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
    ...overrides,
  };
}

function makeServer(id: string, name: string): ServerCatalog {
  return {
    id,
    name,
    loader: "Fabric",
    mcVersion: "1.21.1",
    port: null,
    lastSyncedAt: "2026-12-20T00:00:00.000Z",
    mods: [],
  };
}

function makeEntry(server: ServerCatalog, mod: ModItem): CrossServerModEntry {
  return {
    key: `${server.id}::${mod.id}`,
    server,
    mod,
  };
}

describe("DataTableFilterView state helpers", () => {
  it("cycles local sort null -> asc -> desc -> null and switches cleanly across keys", () => {
    const first = nextTableFilterLocalSort(null, "server");
    expect(first).toEqual({ key: "server", dir: "asc" });

    const second = nextTableFilterLocalSort(first, "server");
    expect(second).toEqual({ key: "server", dir: "desc" });

    const third = nextTableFilterLocalSort(second, "server");
    expect(third).toBeNull();

    const switched = nextTableFilterLocalSort(second, "version");
    expect(switched).toEqual({ key: "version", dir: "asc" });
  });

  it("returns a shallow copy without reordering when localSort is null", () => {
    const srvA = makeServer("srv-a", "Alpha");
    const entries = [
      makeEntry(srvA, makeMod({ id: "b", nameEn: "Bravo" })),
      makeEntry(srvA, makeMod({ id: "a", nameEn: "Alpha" })),
    ];
    const result = sortCrossServerTableEntries(entries, null, "en");
    expect(result.map((e) => e.mod.id)).toEqual(["b", "a"]);
    expect(result).not.toBe(entries);
  });

  it("sorts by server name with primary mod name tie-breaker", () => {
    const srvA = makeServer("srv-a", "Alpha Server");
    const srvB = makeServer("srv-b", "Beta Server");
    const entries = [
      makeEntry(srvB, makeMod({ id: "b1", nameEn: "Zulu" })),
      makeEntry(srvA, makeMod({ id: "a2", nameEn: "Yankee" })),
      makeEntry(srvA, makeMod({ id: "a1", nameEn: "Apple" })),
    ];

    expect(
      sortCrossServerTableEntries(entries, { key: "server", dir: "asc" }, "en").map(
        (e) => e.mod.id,
      ),
    ).toEqual(["a1", "a2", "b1"]);
    expect(
      sortCrossServerTableEntries(entries, { key: "server", dir: "desc" }, "en").map(
        (e) => e.mod.id,
      ),
    ).toEqual(["b1", "a1", "a2"]);
  });

  it("keeps empty secondaryName and empty categories last on both asc and desc", () => {
    const srv = makeServer("srv-a", "Server A");
    const secondaryEntries = [
      makeEntry(srv, makeMod({ id: "none", nameEn: "Missing", nameZh: null })),
      makeEntry(srv, makeMod({ id: "b", nameEn: "B", nameZh: "Beta" })),
      makeEntry(srv, makeMod({ id: "a", nameEn: "A", nameZh: "Alpha" })),
      makeEntry(srv, makeMod({ id: "same", nameEn: "Same", nameZh: "Same" })),
    ];
    const secAsc = sortCrossServerTableEntries(
      secondaryEntries,
      { key: "secondaryName", dir: "asc" },
      "en",
    ).map((e) => e.mod.id);
    expect(secAsc.slice(0, 2)).toEqual(["a", "b"]);
    expect(secAsc.slice(2).sort()).toEqual(["none", "same"]);

    const secDesc = sortCrossServerTableEntries(
      secondaryEntries,
      { key: "secondaryName", dir: "desc" },
      "en",
    ).map((e) => e.mod.id);
    expect(secDesc.slice(0, 2)).toEqual(["b", "a"]);
    expect(secDesc.slice(2).sort()).toEqual(["none", "same"]);

    const catEntries = [
      makeEntry(srv, makeMod({ id: "empty", nameEn: "Zeta", categories: [] })),
      makeEntry(srv, makeMod({ id: "util", nameEn: "Broom", categories: ["utility"] })),
      makeEntry(srv, makeMod({ id: "tech", nameEn: "Engine", categories: ["technology"] })),
    ];
    expect(
      sortCrossServerTableEntries(catEntries, { key: "categories", dir: "asc" }, "en").map(
        (e) => e.mod.id,
      ),
    ).toEqual(["tech", "util", "empty"]);
    expect(
      sortCrossServerTableEntries(catEntries, { key: "categories", dir: "desc" }, "en").map(
        (e) => e.mod.id,
      ),
    ).toEqual(["util", "tech", "empty"]);
  });

  it("sorts version and filename using numeric-aware collator", () => {
    const srv = makeServer("srv-a", "Server A");
    const entries = [
      makeEntry(
        srv,
        makeMod({ id: "v10", nameEn: "C", version: "1.10.0", filename: "mod-10.jar" }),
      ),
      makeEntry(srv, makeMod({ id: "v2", nameEn: "A", version: "1.2.0", filename: "mod-2.jar" })),
      makeEntry(srv, makeMod({ id: "v1", nameEn: "B", version: "1.1.0", filename: "mod-1.jar" })),
    ];

    expect(
      sortCrossServerTableEntries(entries, { key: "version", dir: "asc" }, "en").map(
        (e) => e.mod.id,
      ),
    ).toEqual(["v1", "v2", "v10"]);
    expect(
      sortCrossServerTableEntries(entries, { key: "filename", dir: "desc" }, "en").map(
        (e) => e.mod.id,
      ),
    ).toEqual(["v10", "v2", "v1"]);
  });

  it("merges display settings with overrides and always keeps name column visible", () => {
    const vis = resolveTableFilterColumnVisibility(
      {
        ...DEFAULT_USER_SETTINGS,
        showFilenames: false,
        showModIcons: false,
        platformLinksVisibility: "hidden",
      },
      {
        filename: true,
        name: false,
        version: false,
      },
    );

    expect(vis.name).toBe(true);
    expect(vis.icon).toBe(false);
    expect(vis.filename).toBe(true);
    expect(vis.version).toBe(false);
    expect(vis.links).toBe(false);
    expect(vis.side).toBe(true);
    expect(vis.categories).toBe(true);
    expect(vis.secondaryName).toBe(true);
  });
});
