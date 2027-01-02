import { describe, expect, it } from "vitest";
import type { ModItem, ServerCatalog } from "../../../../src/domain/shared/catalogSchema.js";
import {
  buildMcFilterRailEntries,
  resolveSelectedFilterEntry,
} from "../../../../src/ui/views/minecraft/filterState.js";
import {
  computeScrollContentInsetEnd,
  computeScrollThumbMetrics,
  computeScrollTopFromDrag,
  computeScrollTopFromTrackClick,
  SCROLLBAR_CLIP_BUFFER_PX,
} from "../../../../src/ui/views/minecraft/scrollbar.js";
import {
  buildRailEntries,
  computeServerPresence,
  formatSingleModMarkdown,
  resolveSelectedMod,
  resolveServerBlockIcon,
} from "../../../../src/ui/views/minecraft/model.js";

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

  it("localizes missing hybrid loader fallback names in rail entries", () => {
    const modA = makeMod({ id: "a", kind: "mod" });
    const pluginB = makeMod({ id: "b", kind: "plugin", side: "server_only" });
    const hybrid = makeServer({
      id: "h1",
      loader: "Paper",
      loaders: [{ kind: "plugin", name: "Paper" }],
      mods: [modA, pluginB],
    });

    const railEntries = buildRailEntries({
      server: hybrid,
      filteredMods: [modA, pluginB],
      filteredModItems: [modA],
      filteredPluginItems: [pluginB],
      isHybrid: true,
      locale: "zh-CN",
    });
    const railHeaders = railEntries.filter((entry) => entry.kind === "header");
    expect(railHeaders.map((entry) => entry.loader)).toEqual(["模组", "Paper"]);

    const entries = [
      { key: "h1::a", server: hybrid, mod: modA },
      { key: "h1::b", server: hybrid, mod: pluginB },
    ];
    const filterEntries = buildMcFilterRailEntries({
      entries,
      scopedServer: hybrid,
      locale: "zh-CN",
    });
    const filterHeaders = filterEntries.filter((item) => item.kind === "header");
    expect(filterHeaders.map((item) => item.loader)).toEqual(["模组", "Paper"]);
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

describe("minecraft scrollbar metrics", () => {
  it("hides the thumb when content fits without scrolling", () => {
    expect(
      computeScrollThumbMetrics({
        clientHeight: 200,
        scrollHeight: 200,
        scrollTop: 0,
        trackInnerHeight: 196,
      }),
    ).toEqual({
      canScroll: false,
      thumbHeight: 0,
      thumbTop: 0,
      maxThumbTop: 0,
      scrollable: 0,
    });
    expect(
      computeScrollThumbMetrics({
        clientHeight: 200,
        scrollHeight: 201,
        scrollTop: 0,
        trackInnerHeight: 196,
      }),
    ).toEqual({
      canScroll: false,
      thumbHeight: 0,
      thumbTop: 0,
      maxThumbTop: 0,
      scrollable: 0,
    });
  });

  it("computes proportional thumb size with min-height clamp and top/mid/bottom offsets", () => {
    const top = computeScrollThumbMetrics({
      clientHeight: 200,
      scrollHeight: 800,
      scrollTop: 0,
      trackInnerHeight: 200,
    });
    expect(top).toEqual({
      canScroll: true,
      thumbHeight: 50,
      thumbTop: 0,
      maxThumbTop: 150,
      scrollable: 600,
    });

    const mid = computeScrollThumbMetrics({
      clientHeight: 200,
      scrollHeight: 800,
      scrollTop: 300,
      trackInnerHeight: 200,
    });
    expect(mid.thumbTop).toBe(75);

    const bottom = computeScrollThumbMetrics({
      clientHeight: 200,
      scrollHeight: 800,
      scrollTop: 999,
      trackInnerHeight: 200,
    });
    expect(bottom.thumbTop).toBe(150);

    const tiny = computeScrollThumbMetrics({
      clientHeight: 100,
      scrollHeight: 10000,
      scrollTop: 0,
      trackInnerHeight: 200,
    });
    expect(tiny.thumbHeight).toBe(34);
  });

  it("clamps drag and track-click scroll targets to scrollable bounds", () => {
    expect(
      computeScrollTopFromDrag({
        startScrollTop: 100,
        deltaY: 50,
        maxThumbTop: 100,
        scrollable: 400,
      }),
    ).toBe(300);
    expect(
      computeScrollTopFromDrag({
        startScrollTop: 350,
        deltaY: 100,
        maxThumbTop: 100,
        scrollable: 400,
      }),
    ).toBe(400);
    expect(
      computeScrollTopFromDrag({
        startScrollTop: 50,
        deltaY: -100,
        maxThumbTop: 100,
        scrollable: 400,
      }),
    ).toBe(0);

    expect(
      computeScrollTopFromTrackClick({
        clickOffsetY: 0,
        thumbHeight: 40,
        maxThumbTop: 160,
        scrollable: 640,
      }),
    ).toBe(0);
    expect(
      computeScrollTopFromTrackClick({
        clickOffsetY: 100,
        thumbHeight: 40,
        maxThumbTop: 160,
        scrollable: 640,
      }),
    ).toBe(320);
    expect(
      computeScrollTopFromTrackClick({
        clickOffsetY: 400,
        thumbHeight: 40,
        maxThumbTop: 160,
        scrollable: 640,
      }),
    ).toBe(640);
  });

  it("computes content end inset to keep visible width stable with or without native scrollbar", () => {
    expect(SCROLLBAR_CLIP_BUFFER_PX).toBe(32);
    expect(
      computeScrollContentInsetEnd({
        bufferPx: SCROLLBAR_CLIP_BUFFER_PX,
        offsetWidth: 400,
        clientWidth: 400,
      }),
    ).toBe(32);
    expect(
      computeScrollContentInsetEnd({
        bufferPx: SCROLLBAR_CLIP_BUFFER_PX,
        offsetWidth: 400,
        clientWidth: 383,
      }),
    ).toBe(15);
    expect(
      computeScrollContentInsetEnd({
        bufferPx: SCROLLBAR_CLIP_BUFFER_PX,
        offsetWidth: 400,
        clientWidth: 360,
      }),
    ).toBe(0);
  });
});

describe("minecraft filter view helpers", () => {
  it("builds flat entries for All, flat for non-hybrid server, and collapsible groups for hybrid", () => {
    const modA = makeMod({ id: "a", kind: "mod" });
    const pluginB = makeMod({ id: "b", kind: "plugin", side: "server_only" });
    const std = makeServer({ id: "s1", loader: "Fabric", mods: [modA] });
    const hybrid = makeServer({
      id: "h1",
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
      mods: [modA, pluginB],
    });
    const entries = [
      { key: "s1::a", server: std, mod: modA },
      { key: "h1::a", server: hybrid, mod: modA },
      { key: "h1::b", server: hybrid, mod: pluginB },
    ];

    expect(
      buildMcFilterRailEntries({ entries, scopedServer: null }).map((item) => item.key),
    ).toEqual(["s1::a", "h1::a", "h1::b"]);

    expect(
      buildMcFilterRailEntries({ entries, scopedServer: std }).map((item) => item.key),
    ).toEqual(["s1::a"]);

    const hybridItems = buildMcFilterRailEntries({
      entries,
      scopedServer: hybrid,
      modsCollapsed: false,
      pluginsCollapsed: false,
    });
    expect(hybridItems.map((item) => item.key)).toEqual([
      "header:mod",
      "h1::a",
      "header:plugin",
      "h1::b",
    ]);

    const collapsedHybrid = buildMcFilterRailEntries({
      entries,
      scopedServer: hybrid,
      modsCollapsed: true,
      pluginsCollapsed: false,
    });
    expect(collapsedHybrid.map((item) => item.key)).toEqual([
      "header:mod",
      "header:plugin",
      "h1::b",
    ]);
  });

  it("preserves selected filter entry when present and falls back to the first", () => {
    const srv = makeServer({ id: "s1" });
    const entryA = { key: "s1::a", server: srv, mod: makeMod({ id: "a" }) };
    const entryB = { key: "s1::b", server: srv, mod: makeMod({ id: "b" }) };

    expect(resolveSelectedFilterEntry([], "s1::a")).toBeNull();
    expect(resolveSelectedFilterEntry([entryA, entryB], "s1::b")?.key).toBe("s1::b");
    expect(resolveSelectedFilterEntry([entryA, entryB], "missing")?.key).toBe("s1::a");
  });
});
