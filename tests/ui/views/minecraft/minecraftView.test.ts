import { describe, expect, it } from "vitest";
import type { ModItem, ServerCatalog } from "../../../../src/domain/catalogSchema.js";
import {
  buildRailEntries,
  computeServerPresence,
  formatSingleModMarkdown,
  resolveSelectedMod,
  resolveServerBlockIcon,
} from "../../../../src/ui/views/minecraft/state.js";

function makeMod(overrides: Partial<ModItem> = {}): ModItem {
  const id = overrides.id ?? "jei";
  return {
    id,
    modId: overrides.modId ?? id,
    filename: overrides.filename ?? `${id}.jar`,
    source: overrides.source ?? "server",
    kind: overrides.kind ?? "mod",
    loader: overrides.loader,
    nameZh: overrides.nameZh ?? null,
    nameEn: overrides.nameEn ?? "Just Enough Items",
    version: overrides.version ?? "19.21.0",
    side: overrides.side ?? "both_required",
    sideDetail: overrides.sideDetail ?? "Modrinth",
    iconUrl: overrides.iconUrl ?? null,
    description: overrides.description ?? "Recipe viewer",
    categories: overrides.categories ?? ["utility"],
    links: overrides.links ?? { modrinth: null, curseforge: null, mcmod: null },
    searchFallbacks: overrides.searchFallbacks ?? {
      modrinth: "https://modrinth.com/mods?q=jei",
      curseforge: "https://www.curseforge.com/minecraft/search?search=jei",
      mcmod: "https://search.mcmod.cn/s?key=jei",
    },
  };
}

function makeServer(overrides: Partial<ServerCatalog> = {}): ServerCatalog {
  return {
    id: overrides.id ?? "srv-a",
    name: overrides.name ?? "Server A",
    loader: overrides.loader ?? "NeoForge",
    loaders: overrides.loaders,
    mcVersion: overrides.mcVersion ?? "1.21.1",
    port: overrides.port === undefined ? 25565 : overrides.port,
    lastSyncedAt: overrides.lastSyncedAt ?? "2026-12-23T12:00:00.000Z",
    mods: overrides.mods ?? [],
  };
}

describe("minecraft view state helpers", () => {
  it("resolves server block icons deterministically by loader and hybrid status", () => {
    expect(
      resolveServerBlockIcon({
        id: "h1",
        loader: "Forge + Paper",
        loaders: [
          { kind: "mod", name: "Forge" },
          { kind: "plugin", name: "Paper" },
        ],
        mods: [],
      }),
    ).toBe("moss");
    expect(resolveServerBlockIcon({ id: "nf", loader: "NeoForge", mods: [] })).toBe("grass");
    expect(resolveServerBlockIcon({ id: "fab", loader: "Fabric", mods: [] })).toBe("amethyst");
    expect(resolveServerBlockIcon({ id: "pp", loader: "Paper", mods: [] })).toBe("copper");
  });

  it("builds flat rail entries for standard servers and grouped headers for hybrid servers", () => {
    const modA = makeMod({ id: "a", kind: "mod" });
    const pluginB = makeMod({ id: "b", kind: "plugin", side: "server_only" });
    const standard = makeServer({ id: "s1", mods: [modA] });
    expect(
      buildRailEntries({
        server: standard,
        filteredMods: [modA],
        filteredModItems: [modA],
        filteredPluginItems: [],
        isHybrid: false,
      }),
    ).toEqual([{ kind: "mod", key: "mod:a", mod: modA, isPlugin: false }]);

    const hybrid = makeServer({
      id: "h1",
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
      mods: [modA, pluginB],
    });
    const hybridEntries = buildRailEntries({
      server: hybrid,
      filteredMods: [modA, pluginB],
      filteredModItems: [modA],
      filteredPluginItems: [pluginB],
      isHybrid: true,
    });
    expect(hybridEntries.map((entry) => entry.key)).toEqual([
      "header:mod",
      "mod:a",
      "header:plugin",
      "plugin:b",
    ]);

    const modsCollapsedEntries = buildRailEntries({
      server: hybrid,
      filteredMods: [modA, pluginB],
      filteredModItems: [modA],
      filteredPluginItems: [pluginB],
      isHybrid: true,
      modsCollapsed: true,
      pluginsCollapsed: false,
    });
    expect(modsCollapsedEntries.map((entry) => entry.key)).toEqual([
      "header:mod",
      "header:plugin",
      "plugin:b",
    ]);
    expect(
      modsCollapsedEntries[0]?.kind === "header" ? modsCollapsedEntries[0].collapsed : null,
    ).toBe(true);

    const bothCollapsedEntries = buildRailEntries({
      server: hybrid,
      filteredMods: [modA, pluginB],
      filteredModItems: [modA],
      filteredPluginItems: [pluginB],
      isHybrid: true,
      modsCollapsed: true,
      pluginsCollapsed: true,
    });
    expect(bothCollapsedEntries.map((entry) => entry.key)).toEqual(["header:mod", "header:plugin"]);
    expect(bothCollapsedEntries.every((entry) => entry.kind === "header" && entry.collapsed)).toBe(
      true,
    );
  });

  it("preserves selected mod when present and falls back to the first item", () => {
    const a = makeMod({ id: "a" });
    const b = makeMod({ id: "b" });
    expect(resolveSelectedMod([], "a")).toBeNull();
    expect(resolveSelectedMod([a, b], "b")?.id).toBe("b");
    expect(resolveSelectedMod([a, b], "missing")?.id).toBe("a");
  });

  it("computes cross-server presence by case-insensitive modId", () => {
    const target = makeMod({ id: "a-1", modId: "JEI" });
    const otherVersion = makeMod({ id: "b-1", modId: "jei", version: "15.0.0" });
    const servers = [
      makeServer({ id: "s1", mods: [target] }),
      makeServer({ id: "s2", mods: [otherVersion] }),
      makeServer({ id: "s3", mods: [] }),
    ];
    const presence = computeServerPresence(target, servers, "s1");
    expect(
      presence.map((p) => [p.server.id, p.installed, p.isCurrent, p.installedMod?.version]),
    ).toEqual([
      ["s1", true, true, "19.21.0"],
      ["s2", true, false, "15.0.0"],
      ["s3", false, false, undefined],
    ]);
  });

  it("formats single-mod markdown", () => {
    const md = formatSingleModMarkdown(
      makeMod({ id: "waystones", nameEn: "Waystones", version: "21.1.0" }),
      "en",
    );
    expect(md).toContain("**Waystones**");
    expect(md).toContain("`v21.1.0`");
  });
});
