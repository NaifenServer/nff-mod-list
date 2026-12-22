import { describe, expect, it } from "vitest";
import {
  buildShardedIndex,
  getIndexBucketKey as getScriptBucketKey,
  parseHmclModCsv,
} from "../../scripts/sync-zh-mcmod-index.js";
import {
  applyServerConfigOverrides,
  buildSearchFallbacks,
  computeSideCounts,
  discoverServerConfigs,
  evaluateCrossServerQuery,
  filterAndSortMods,
  filterCrossServerEntries,
  formatCrossServerExportMarkdown,
  formatCrossServerExportText,
  formatExportMarkdown,
  formatExportText,
  getBestModLink,
  getIndexBucketKey,
  getModDescriptionDisplay,
  getModSearchFallbacks,
  getServerLoaders,
  groupEntriesByServer,
  isHybridServer,
  isValidatedTranslation,
  mergeServerCatalog,
  normalizeDescription,
  parseBracketChinesePrefix,
  resolveServerSources,
  stripJsoncComments,
} from "../../src/domain/catalog.js";
import {
  type ModItem,
  type RawInventoryRequest,
  type RawJarMeta,
  type ServerCatalog,
  ServerConfigEntrySchema,
} from "../../src/domain/schema.js";
import { getSideTags, resolveSideRequirement } from "../../src/domain/side.js";

function makeRawMod(options: {
  filename: string;
  shaChar: string;
  kind?: "mod" | "plugin";
  loaderHint: RawJarMeta["loaderHint"];
  modId: string;
}): RawInventoryRequest["mods"][number] {
  return {
    ...(options.kind ? { kind: options.kind } : {}),
    filename: options.filename,
    sizeBytes: 100,
    sha512: options.shaChar.repeat(128),
    murmur2: 111,
    jarMeta: {
      loaderHint: options.loaderHint,
      modId: options.modId,
      displayName: options.modId,
      version: "1.0.0",
      description: null,
      sideHint: "unknown",
    },
  };
}

function makeInventory(
  inventoryId: string,
  mods: RawInventoryRequest["mods"],
): RawInventoryRequest {
  return {
    serverId: inventoryId,
    inventoryHash: "0123456789abcdef0123456789abcdef",
    scannedAt: "2026-12-10T00:00:00Z",
    mods,
  };
}

describe("stripJsoncComments", () => {
  it("strips line and block comments without corrupting URLs inside strings", () => {
    const input = `{
      // line comment
      "url": "https://www.mcmod.cn/class/459.html", /* block comment */
      "note": "keep /* inside */ // strings"
    }`;
    const parsed = JSON.parse(stripJsoncComments(input)) as { url: string; note: string };
    expect(parsed.url).toBe("https://www.mcmod.cn/class/459.html");
    expect(parsed.note).toBe("keep /* inside */ // strings");
  });
});

describe("resolveSideRequirement precedence (ADR-0002)", () => {
  it("gives Mod Override precedence over Modrinth and JAR hints", () => {
    const resolved = resolveSideRequirement({
      overrideSide: "server_only",
      modrinthClient: "required",
      modrinthServer: "required",
      jarSideHint: "client_optional",
    });
    expect(resolved.side).toBe("server_only");
  });

  it("uses Modrinth client_side/server_side when no override exists", () => {
    expect(
      resolveSideRequirement({ modrinthClient: "unsupported", modrinthServer: "required" }).side,
    ).toBe("server_only");
    expect(
      resolveSideRequirement({ modrinthClient: "required", modrinthServer: "required" }).side,
    ).toBe("both_required");
    expect(
      resolveSideRequirement({ modrinthClient: "required", modrinthServer: "optional" }).side,
    ).toBe("client_optional");
  });

  it("falls back to JAR hint, plugin server_only default, and finally unknown", () => {
    expect(resolveSideRequirement({ jarSideHint: "server_only" }).side).toBe("server_only");
    expect(resolveSideRequirement({ kind: "plugin", loaderName: "Paper" })).toEqual({
      side: "server_only",
      detail: "Paper plugin: server-only",
    });
    expect(resolveSideRequirement({}).side).toBe("unknown");
  });

  it("maps SideRequirement to decoupled SideTag badges", () => {
    expect(getSideTags("both_required")).toEqual(["server", "client"]);
    expect(getSideTags("server_only")).toEqual(["server"]);
    expect(getSideTags("client_optional")).toEqual(["client"]);
    expect(getSideTags("client_only")).toEqual(["client"]);
    expect(getSideTags("unknown")).toEqual(["unknown"]);
  });
});

describe("filterAndSortMods & export formatting", () => {
  const sampleMods: ModItem[] = [
    {
      id: "s1:jei:1",
      modId: "jei",
      filename: "[JEI物品管理器] jei.jar",
      source: "server",
      kind: "mod",
      nameZh: "JEI物品管理器",
      nameEn: "Just Enough Items",
      version: "19.64.0",
      side: "client_optional",
      sideDetail: "Modrinth",
      iconUrl: null,
      description: "查看配方",
      categories: ["实用工具"],
      links: {
        modrinth: "https://modrinth.com/mod/jei",
        curseforge: null,
        mcmod: "https://www.mcmod.cn/class/459.html",
      },
      searchFallbacks: buildSearchFallbacks("Just Enough Items", "JEI物品管理器"),
    },
    {
      id: "s1:lithium:1",
      modId: "lithium",
      filename: "lithium.jar",
      source: "server",
      kind: "mod",
      nameZh: "锂",
      nameEn: "Lithium",
      version: "0.14.7",
      side: "server_only",
      sideDetail: "Modrinth",
      iconUrl: null,
      description: "服务端优化",
      categories: ["性能优化"],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: buildSearchFallbacks("Lithium", "锂"),
    },
    {
      id: "s1:hud:1",
      modId: "hud",
      filename: "hud.jar",
      source: "server",
      kind: "mod",
      nameZh: null,
      nameEn: "MiniHUD",
      version: "1.0.0",
      side: "client_only",
      sideDetail: "Modrinth",
      iconUrl: null,
      description: null,
      categories: [],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: buildSearchFallbacks("MiniHUD", null),
    },
    {
      id: "s1:create:1",
      modId: "create",
      filename: "create.jar",
      source: "server",
      kind: "mod",
      nameZh: "机械动力",
      nameEn: "Create",
      version: "6.0.0",
      side: "both_required",
      sideDetail: "Modrinth",
      iconUrl: null,
      description: "自动化机械",
      categories: ["科技"],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: buildSearchFallbacks("Create", "机械动力"),
    },
  ];

  it("counts both_required under both server and client tags and supports multi-select side/category filters", () => {
    const counts = computeSideCounts(sampleMods);
    expect(counts).toEqual({ server: 2, client: 3, unknown: 0 });

    const serverFiltered = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: ["server"],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(serverFiltered.map((m) => m.modId)).toEqual(["create", "lithium"]);

    const clientFiltered = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: ["client"],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(clientFiltered.map((m) => m.modId)).toEqual(["create", "jei", "hud"]);

    const multiSide = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: ["server", "client"],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(multiSide).toHaveLength(4);

    const multiCatEn = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: [],
      categoryFilters: ["utility", "optimization"],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(multiCatEn.map((m) => m.modId)).toEqual(["jei", "lithium"]);

    const multiCatZh = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: [],
      categoryFilters: ["实用工具", "性能优化"],
      sortBy: "name",
      sortDir: "asc",
      locale: "zh-CN",
    });
    expect(multiCatZh.map((m) => m.modId)).toEqual(["lithium", "jei"]);

    const localizedCatSearchEn = filterAndSortMods(sampleMods, {
      query: "optimization",
      sideFilters: [],
      categoryFilters: [],
      sortBy: "name",
      sortDir: "asc",
      locale: "en",
    });
    expect(localizedCatSearchEn.map((m) => m.modId)).toEqual(["lithium"]);
  });

  it("selects machine translation only in zh-CN and exposes replacement metadata", () => {
    const baseMod = sampleMods[0];
    if (!baseMod) throw new Error("missing sample mod");
    const mod: ModItem = {
      ...baseMod,
      description: "View recipes",
      translatedDescription: "查看合成配方",
    };
    expect(getModDescriptionDisplay(mod, "en", "hover")).toEqual({
      original: "View recipes",
      translated: null,
      defaultToTranslated: false,
    });
    expect(getModDescriptionDisplay(mod, "en", "always")).toEqual({
      original: "View recipes",
      translated: null,
      defaultToTranslated: false,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "View recipes",
      translated: "查看合成配方",
      defaultToTranslated: false,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "always")).toEqual({
      original: "View recipes",
      translated: "查看合成配方",
      defaultToTranslated: true,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "off")).toEqual({
      original: "View recipes",
      translated: null,
      defaultToTranslated: false,
    });
    expect(
      getModDescriptionDisplay({ ...mod, translatedDescription: null }, "zh-CN", "always"),
    ).toEqual({
      original: "View recipes",
      translated: null,
      defaultToTranslated: false,
    });
    expect(getModDescriptionDisplay({ ...mod, description: null }, "zh-CN", "hover")).toBeNull();
  });

  it("extracts bracket Chinese filename prefixes", () => {
    expect(parseBracketChinesePrefix("[JEI物品管理器] jei.jar")).toBe("JEI物品管理器");
    expect(parseBracketChinesePrefix("[1.21.1] jei.jar")).toBeNull();
  });

  it("formats text and markdown exports in English by default and zh-CN when requested", () => {
    const server: ServerCatalog = {
      id: "s1",
      name: "测试服",
      loader: "NeoForge",
      mcVersion: "1.21.1",
      port: 25565,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: sampleMods,
    };

    const txtEn = formatExportText(server, sampleMods);
    expect(txtEn).toContain("测试服 [NeoForge 1.21.1] (4 mods)");
    expect(txtEn).toContain("1. Just Enough Items (JEI物品管理器) — v19.64.0 [Client]");
    expect(txtEn).toContain("— 查看配方");
    const mdEn = formatExportMarkdown(server, sampleMods);
    expect(mdEn).toContain("| Mod Name | Version | Side | Description | Platform Links |");
    expect(mdEn).toContain("[Modrinth](https://modrinth.com/mod/jei)");
    expect(mdEn).toContain("| 查看配方 |");

    const txtZh = formatExportText(server, sampleMods, "zh-CN");
    expect(txtZh).toContain("1. JEI物品管理器(Just Enough Items)");
    expect(txtZh).toContain("[服务端／客户端]");
    expect(txtZh).toContain("— 经典物品与合成配方查询工具，支持R/U快捷键查看合成与用途。");
    expect(txtZh).not.toContain("查看配方");
    expect(txtZh).not.toContain("双端");
    const mdZh = formatExportMarkdown(server, sampleMods, "zh-CN");
    expect(mdZh).toContain("[Modrinth](https://modrinth.com/mod/jei)");
    expect(mdZh).toContain("| 模组名称 | 版本 | 端侧 | 描述 | 平台外链 |");
    expect(mdZh).toContain("| 经典物品与合成配方查询工具，支持R/U快捷键查看合成与用途。 |");
    expect(mdZh).toContain("| 平台外链 |");
    expect(mdZh).toContain("| 服务端／客户端 |");
    expect(mdZh).not.toContain("双端");

    const escapeMod: ModItem = {
      ...sampleMods[2],
      id: "s1:raw-desc:1",
      modId: "raw-desc-mod",
      filename: "raw-desc.jar",
      nameEn: "Raw Desc",
      description: "line | pipe\nnext line",
    };
    const mdEscaped = formatExportMarkdown(server, [escapeMod]);
    expect(mdEscaped).toContain("| line \\| pipe next line |");
    const txtEscaped = formatExportText(server, [escapeMod]);
    expect(txtEscaped).toContain("— line | pipe next line");
  });
});

describe("discoverServerConfigs and server config overrides", () => {
  const taggedSplits = (): Map<string, RawInventoryRequest> =>
    new Map([
      [
        "Foo-mods",
        makeInventory("Foo-mods", [
          makeRawMod({
            filename: "forge.jar",
            shaChar: "a",
            kind: "mod",
            loaderHint: "forge",
            modId: "forge-mod",
          }),
        ]),
      ],
      [
        "Foo-plugins",
        makeInventory("Foo-plugins", [
          makeRawMod({
            filename: "paper.jar",
            shaChar: "b",
            kind: "plugin",
            loaderHint: "paper",
            modId: "paper-plugin",
          }),
        ]),
      ],
    ]);

  it("groups tagged -mods and -plugins inventories into one base server", () => {
    const configs = discoverServerConfigs(taggedSplits());
    expect(configs.map((config) => config.id)).toEqual(["Foo"]);
    expect(configs[0]?.sources).toEqual([
      { inventoryId: "Foo-mods", kind: "mod", loader: "Forge" },
      { inventoryId: "Foo-plugins", kind: "plugin", loader: "Paper" },
    ]);
  });

  it("prefers a tagged base inventory over tagged split inventories", () => {
    const rawByInventoryId = taggedSplits();
    rawByInventoryId.set(
      "Foo",
      makeInventory("Foo", [
        makeRawMod({
          filename: "base-mod.jar",
          shaChar: "c",
          kind: "mod",
          loaderHint: "fabric",
          modId: "base-mod",
        }),
        makeRawMod({
          filename: "base-plugin.jar",
          shaChar: "d",
          kind: "plugin",
          loaderHint: "paper",
          modId: "base-plugin",
        }),
      ]),
    );

    const configs = discoverServerConfigs(rawByInventoryId);
    expect(configs.map((config) => config.id)).toEqual(["Foo"]);
    expect(configs[0]?.sources).toEqual([
      { inventoryId: "Foo", kind: "mod", loader: "Fabric" },
      { inventoryId: "Foo", kind: "plugin", loader: "Paper" },
    ]);
  });

  it("applies overlay loader to every inherited source and dedupes catalog loader", () => {
    const discovered = discoverServerConfigs(taggedSplits());
    const overridden = applyServerConfigOverrides(discovered, [{ id: "Foo", loader: "Custom" }]);
    expect(overridden[0]?.sources).toEqual([
      { inventoryId: "Foo-mods", kind: "mod", loader: "Custom" },
      { inventoryId: "Foo-plugins", kind: "plugin", loader: "Custom" },
    ]);
    const config = overridden[0];
    if (!config?.sources) return;

    const merged = mergeServerCatalog({
      serverConfig: config,
      sourceInventories: config.sources.map((source) => ({
        source,
        rawInventory: makeInventory(source.inventoryId, []),
      })),
      cacheBySha512: new Map(),
      communityIndex: new Map(),
      overrides: {},
    });
    expect(merged.loader).toBe("Custom");
    expect(merged.loaders).toEqual([
      { kind: "mod", name: "Custom" },
      { kind: "plugin", name: "Custom" },
    ]);
  });

  it("keeps explicit override sources and their loaders intact", () => {
    const discovered = discoverServerConfigs(taggedSplits());
    const overridden = applyServerConfigOverrides(discovered, [
      {
        id: "Foo",
        loader: "Custom",
        sources: [
          { inventoryId: "Foo-mods", kind: "mod", loader: "Forge" },
          { inventoryId: "Foo-plugins", kind: "plugin", loader: "Paper" },
        ],
      },
    ]);
    expect(overridden[0]?.sources).toEqual([
      { inventoryId: "Foo-mods", kind: "mod", loader: "Forge" },
      { inventoryId: "Foo-plugins", kind: "plugin", loader: "Paper" },
    ]);
  });

  it("keeps single-loader shorthand for servers without explicit sources", () => {
    const config = {
      id: "Solo",
      loader: "NeoForge",
      mcVersion: "1.21.1",
      port: null,
      hidden: false,
    };
    expect(resolveServerSources(config)).toEqual([
      { inventoryId: "Solo", kind: "mod", loader: "NeoForge" },
    ]);

    const merged = mergeServerCatalog({
      serverConfig: config,
      rawInventory: makeInventory("Solo", [
        makeRawMod({
          filename: "jei.jar",
          shaChar: "e",
          loaderHint: "neoforge",
          modId: "jei",
        }),
      ]),
      cacheBySha512: new Map(),
      communityIndex: new Map(),
      overrides: {},
    });
    expect(merged.loader).toBe("NeoForge");
    expect(merged.loaders).toEqual([{ kind: "mod", name: "NeoForge" }]);
    expect(merged.mods[0]?.loader).toBe("NeoForge");
  });
});

describe("mergeServerCatalog", () => {
  it("applies override fields over cache and community index", () => {
    const merged = mergeServerCatalog({
      serverConfig: {
        id: "srv1",
        loader: "NeoForge",
        mcVersion: "1.21.1",
        port: 25565,
        hidden: false,
      },
      rawInventory: {
        serverId: "srv1",
        inventoryHash: "0123456789abcdef0123456789abcdef",
        scannedAt: "2026-12-10T00:00:00Z",
        mods: [
          {
            filename: "jei.jar",
            sizeBytes: 123,
            sha512: "a".repeat(128),
            murmur2: 12345,
            jarMeta: {
              loaderHint: "neoforge",
              modId: "jei",
              displayName: "JEI",
              version: "19.0",
              description: "jar desc",
              sideHint: "unknown",
            },
          },
        ],
      },
      cacheBySha512: new Map([
        [
          "a".repeat(128),
          {
            sha512: "a".repeat(128),
            murmur2: 12345,
            modrinth: {
              projectId: "p1",
              slug: "jei",
              title: "Just Enough Items",
              description: "mr desc",
              iconUrl: null,
              categories: ["utility"],
              clientSide: "optional",
              serverSide: "optional",
              versionNumber: "19.0",
            },
            curseforge: null,
            cfChecked: false,
            translation: null,
            translationChecked: true,
            incomplete: false,
            cachedAt: "2026-12-10T00:00:00Z",
          },
        ],
      ]),
      communityIndex: new Map([["jei", { nameZh: "旧译名", mcmodId: 459 }]]),
      overrides: {
        jei: {
          side: "both_required",
        },
      },
    });

    expect(merged.mods[0]?.nameZh).toBe("旧译名");
    expect(merged.mods[0]?.description).toBe("mr desc");
    expect(merged.mods[0]?.side).toBe("both_required");
    const mod = merged.mods[0];
    expect(mod?.links.mcmod).toBe("https://www.mcmod.cn/class/459.html");
    if (!mod) return;
    expect(mod.searchFallbacks).toEqual(buildSearchFallbacks("Just Enough Items", "旧译名", "mod"));
    expect(getModSearchFallbacks(mod).mcmod).toBe(
      buildSearchFallbacks("Just Enough Items", "JEI物品管理器").mcmod,
    );
    expect(merged.name).toBe("srv1");
  });

  it("publishes MCIM translation only when original matches and override description wins", () => {
    const sha = "c".repeat(128);
    const rawInventory = makeInventory("srv1", [
      makeRawMod({
        filename: "jei.jar",
        shaChar: "c",
        loaderHint: "neoforge",
        modId: "jei",
      }),
    ]);
    const serverConfig = {
      id: "srv1",
      name: "测试服",
      loader: "NeoForge",
      mcVersion: "1.21.1",
      port: 25565,
      hidden: false,
    };
    const cache = new Map([
      [
        sha,
        {
          sha512: sha,
          murmur2: 111,
          modrinth: {
            projectId: "p1",
            slug: "jei",
            title: "Just Enough Items",
            description: "View items and recipes.",
            iconUrl: null,
            categories: ["utility"],
            clientSide: "required",
            serverSide: "required",
            versionNumber: "19.0",
          },
          curseforge: null,
          cfChecked: false,
          incomplete: false,
          translationChecked: true,
          translation: {
            original: "View items and recipes.",
            translated: "查看物品和配方。",
            translatedAt: "2026-12-10T00:00:00Z",
          },
          cachedAt: "2026-12-10T00:00:00Z",
        },
      ],
    ]);

    const translated = mergeServerCatalog({
      serverConfig,
      rawInventory,
      cacheBySha512: cache,
      communityIndex: new Map(),
      overrides: {},
    });
    expect(translated.mods[0]?.description).toBe("View items and recipes.");
    expect(translated.mods[0]?.translatedDescription).toBe("查看物品和配方。");

    const overridden = mergeServerCatalog({
      serverConfig,
      rawInventory,
      cacheBySha512: cache,
      communityIndex: new Map(),
      overrides: { jei: { description: "人工中文简介。" } },
    });
    expect(overridden.mods[0]?.description).toBe("人工中文简介。");
    expect(overridden.mods[0]?.translatedDescription).toBeNull();

    const staleCache = new Map([
      [
        sha,
        {
          ...(() => {
            const base = cache.get(sha);
            if (!base) throw new Error("missing cache fixture");
            return base;
          })(),
          translation: {
            original: "Older upstream text",
            translated: "过期翻译。",
            translatedAt: "2026-12-10T00:00:00Z",
          },
        },
      ],
    ]);
    const stale = mergeServerCatalog({
      serverConfig,
      rawInventory,
      cacheBySha512: staleCache,
      communityIndex: new Map(),
      overrides: {},
    });
    expect(stale.mods[0]?.translatedDescription).toBeNull();
  });

  it("normalizes whitespace and validates cached translations against current descriptions", () => {
    expect(normalizeDescription("  View\n items\tand  recipes. ")).toBe("View items and recipes.");
    expect(
      isValidatedTranslation(
        {
          original: "View\nitems and   recipes.",
          translated: " 查看 物品。 ",
          translatedAt: "2026-12-10T00:00:00Z",
        },
        "View items and recipes.",
      ),
    ).toBe(true);
    expect(
      isValidatedTranslation(
        {
          original: "Different upstream text",
          translated: "过期翻译。",
          translatedAt: "2026-12-10T00:00:00Z",
        },
        "View items and recipes.",
      ),
    ).toBe(false);
    expect(
      isValidatedTranslation(
        {
          original: "View items and recipes.",
          translated: "   ",
          translatedAt: "2026-12-10T00:00:00Z",
        },
        "View items and recipes.",
      ),
    ).toBe(false);
    expect(isValidatedTranslation(null, "View items and recipes.")).toBe(false);
  });

  it("maps and deduplicates CurseForge categories and resolves community index via cfSlug", () => {
    const sha = "b".repeat(128);
    const merged = mergeServerCatalog({
      serverConfig: {
        id: "srv1",
        loader: "NeoForge",
        mcVersion: "1.21.1",
        port: 25565,
        hidden: false,
      },
      rawInventory: {
        serverId: "srv1",
        inventoryHash: "0123456789abcdef0123456789abcdef",
        scannedAt: "2026-12-10T00:00:00Z",
        mods: [
          {
            filename: "custom-tech.jar",
            sizeBytes: 456,
            sha512: sha,
            murmur2: 54321,
            jarMeta: {
              loaderHint: "neoforge",
              modId: "custom_tech_internal",
              displayName: "Custom Tech",
              version: "2.0.0",
              description: null,
              sideHint: "unknown",
            },
          },
        ],
      },
      cacheBySha512: new Map([
        [
          sha,
          {
            sha512: sha,
            murmur2: 54321,
            modrinth: null,
            curseforge: {
              modId: 99999,
              slug: "custom-tech-slug",
              name: "Custom Tech",
              summary: "CF summary",
              iconUrl: null,
              websiteUrl: null,
              categories: ["technology", "technology-energy", "library-api"],
            },
            cfChecked: true,
            translation: null,
            translationChecked: true,
            incomplete: false,
            cachedAt: "2026-12-10T00:00:00Z",
          },
        ],
      ]),
      communityIndex: new Map([
        [
          "custom-tech-slug",
          {
            nameZh: "自定义科技",
            mcmodId: 12345,
            cfSlug: "custom-tech-slug",
            mrSlug: "custom-tech-mr",
          },
        ],
      ]),
      overrides: {},
    });

    const mod = merged.mods[0];
    expect(mod?.categories).toEqual(["technology", "library"]);
    expect(mod?.nameZh).toBe("自定义科技");
    expect(mod?.links).toEqual({
      modrinth: "https://modrinth.com/mod/custom-tech-mr",
      curseforge: "https://www.curseforge.com/minecraft/mc-mods/custom-tech-slug",
      mcmod: "https://www.mcmod.cn/class/12345.html",
    });
  });

  it("derives mod and plugin loader slices from one raw inventory with per-item kinds", () => {
    const raw: RawInventoryRequest = {
      serverId: "Hybrid",
      inventoryHash: "0123456789abcdef0123456789abcdef",
      scannedAt: "2026-12-10T01:00:00Z",
      mods: [
        {
          kind: "mod",
          filename: "forge-mod.jar",
          sizeBytes: 100,
          sha512: "a".repeat(128),
          murmur2: 111,
          jarMeta: {
            loaderHint: "forge",
            modId: "forge-mod",
            displayName: "Forge Mod",
            version: "1.0.0",
            description: null,
            sideHint: "unknown",
          },
        },
        {
          kind: "plugin",
          filename: "EssentialsX.jar",
          sizeBytes: 200,
          sha512: "b".repeat(128),
          murmur2: 222,
          jarMeta: {
            loaderHint: "paper",
            modId: "essentialsx",
            displayName: "EssentialsX",
            version: "2.19.7",
            description: null,
            sideHint: "unknown",
          },
        },
      ],
    };

    const configs = discoverServerConfigs(new Map([["Hybrid", raw]]));
    expect(configs).toHaveLength(1);
    const config = configs[0];
    expect(config?.sources).toEqual([
      { inventoryId: "Hybrid", kind: "mod", loader: "Forge" },
      { inventoryId: "Hybrid", kind: "plugin", loader: "Paper" },
    ]);
    if (!config?.sources) return;

    const merged = mergeServerCatalog({
      serverConfig: config,
      sourceInventories: config.sources.map((source) => ({
        source,
        rawInventory: raw,
      })),
      cacheBySha512: new Map(),
      communityIndex: new Map(),
      overrides: {},
    });
    expect(isHybridServer(merged)).toBe(true);
    expect(merged.loaders).toEqual([
      { kind: "mod", name: "Forge" },
      { kind: "plugin", name: "Paper" },
    ]);
    expect(merged.mods.map((m) => [m.kind, m.loader, m.side])).toEqual([
      ["mod", "Forge", "unknown"],
      ["plugin", "Paper", "server_only"],
    ]);
  });

  it("composes multi-source hybrid servers with plugin defaults, URLs, and exports", () => {
    const validHybrid = ServerConfigEntrySchema.parse({
      id: "ISG1.3",
      mcVersion: "1.16.5",
      port: null,
      hidden: false,
      sources: [
        { inventoryId: "ISG1.3-mods", kind: "mod", loader: "Forge" },
        { inventoryId: "ISG1.3-plugins", kind: "plugin", loader: "Paper" },
      ],
    });
    expect(resolveServerSources(validHybrid)).toHaveLength(2);
    expect(() => ServerConfigEntrySchema.parse({ id: "bad", mcVersion: "1.20.1" })).toThrow();

    const modSha = "c".repeat(128);
    const pluginSha = "d".repeat(128);
    const merged = mergeServerCatalog({
      serverConfig: validHybrid,
      sourceInventories: [
        {
          source: { inventoryId: "ISG1.3-mods", kind: "mod", loader: "Forge" },
          rawInventory: {
            serverId: "ISG1.3-mods",
            inventoryHash: "0123456789abcdef0123456789abcdef",
            scannedAt: "2026-12-10T01:00:00Z",
            mods: [
              {
                filename: "create.jar",
                sizeBytes: 100,
                sha512: modSha,
                murmur2: 111,
                jarMeta: {
                  loaderHint: "forge",
                  modId: "create",
                  displayName: "Create",
                  version: "0.3.2g",
                  description: null,
                  sideHint: "both_required",
                },
              },
            ],
          },
        },
        {
          source: { inventoryId: "ISG1.3-plugins", kind: "plugin", loader: "Paper" },
          rawInventory: {
            serverId: "ISG1.3-plugins",
            inventoryHash: "fedcba9876543210fedcba9876543210",
            scannedAt: "2026-12-10T02:00:00Z",
            mods: [
              {
                filename: "EssentialsX.jar",
                sizeBytes: 200,
                sha512: pluginSha,
                murmur2: 222,
                jarMeta: {
                  loaderHint: "paper",
                  modId: "essentialsx",
                  displayName: "EssentialsX",
                  version: "2.19.7",
                  description: null,
                  sideHint: "unknown",
                },
              },
            ],
          },
        },
      ],
      cacheBySha512: new Map([
        [
          pluginSha,
          {
            sha512: pluginSha,
            murmur2: 222,
            modrinth: {
              projectId: "p-ess",
              slug: "essentialsx",
              title: "EssentialsX",
              description: "Essential commands",
              iconUrl: null,
              categories: ["management"],
              clientSide: "unknown",
              serverSide: "unknown",
              versionNumber: "2.19.7",
            },
            curseforge: null,
            cfChecked: false,
            translation: null,
            translationChecked: true,
            incomplete: false,
            cachedAt: "2026-12-10T02:00:00Z",
          },
        ],
      ]),
      communityIndex: new Map([["essentialsx", { nameZh: "基础指令插件" }]]),
      overrides: {},
    });

    expect(isHybridServer(merged)).toBe(true);
    expect(getServerLoaders(merged)).toEqual([
      { kind: "mod", name: "Forge" },
      { kind: "plugin", name: "Paper" },
    ]);
    expect(merged.loader).toBe("Forge + Paper");
    expect(merged.lastSyncedAt).toBe("2026-12-10T02:00:00Z");

    const plugin = merged.mods.find((m) => m.kind === "plugin");
    expect(plugin?.side).toBe("server_only");
    expect(plugin?.links.modrinth).toBe("https://modrinth.com/plugin/essentialsx");
    expect(plugin?.searchFallbacks.modrinth).toBe("https://modrinth.com/plugins?q=EssentialsX");

    const txtEn = formatExportText(merged, merged.mods);
    expect(txtEn).toContain("(2 items)");
    expect(txtEn).toContain("[Mod]");
    expect(txtEn).toContain("[Plugin]");
    expect(txtEn).toContain("— Essential commands");
    const mdEn = formatExportMarkdown(merged, merged.mods);
    expect(mdEn).toContain("| Kind | Name | Version | Side | Description | Platform Links |");
    expect(mdEn).toContain("| Plugin |");
    expect(mdEn).toContain("| Essential commands |");

    const txtZh = formatExportText(merged, merged.mods, "zh-CN");
    expect(txtZh).toContain("（共2项）");
    expect(txtZh).toContain("[模组]");
    expect(txtZh).toContain("[插件]");
    const mdZh = formatExportMarkdown(merged, merged.mods, "zh-CN");
    expect(mdZh).toContain("| 类型 | 名称 | 版本 | 端侧 | 描述 | 平台外链 |");
    expect(mdZh).toContain("| 插件 |");
    expect(mdZh).toContain("| Essential commands |");
  });
});

describe("sync-zh-mcmod-index parser and sharding", () => {
  it("parses HMCL addon/mod.csv, filters CJK names, rejects malformed slugs, and matches TS shard keys", () => {
    const csv = [
      "# comment",
      "260,applied-energistics-2,ae2,应用能源2,Applied Energistics 2,AE2,appliedenergistics2;ae2",
      "2230,tweakeroo,tweakeroo,Tweakeroo,,,tweakeroo",
      '6601,,unsuspicious-stew",Unsuspicious Stew (Reloaded),,,unsuspicious-stew',
      "459,jei,jei,JEI物品管理器,Just Enough Items,JEI,jei;JEI",
      "9999,jei-fake,jei-fake,假JEI,,,jei",
      "12345,,some-mod,没有中文名,,,minecraft",
    ].join("\n");

    const parsed = parseHmclModCsv(csv);
    expect(parsed).toHaveLength(6);
    expect(parsed[1]?.nameZh).toBeUndefined();
    expect(parsed[2]?.mrSlug).toBeUndefined();

    const shards = buildShardedIndex(parsed);
    expect(Object.keys(shards).sort()).toEqual([
      "0",
      "1",
      "2",
      "3",
      "4",
      "5",
      "6",
      "7",
      "8",
      "9",
      "a",
      "b",
      "c",
      "d",
      "e",
      "f",
    ]);

    for (const key of ["ae2", "appliedenergistics2", "jei", "tweakeroo", "unsuspicious-stew"]) {
      expect(getScriptBucketKey(key)).toBe(getIndexBucketKey(key));
    }

    const jeiEntry = shards[getIndexBucketKey("jei")]?.jei;
    expect(jeiEntry).toEqual({
      mcmodId: 459,
      nameZh: "JEI物品管理器",
      cfSlug: "jei",
      mrSlug: "jei",
    });

    const tweakEntry = shards[getIndexBucketKey("tweakeroo")]?.tweakeroo;
    expect(tweakEntry).toEqual({
      mcmodId: 2230,
      cfSlug: "tweakeroo",
      mrSlug: "tweakeroo",
    });

    // Generic loader/game keys like "minecraft" are excluded
    expect(shards[getIndexBucketKey("minecraft")]?.minecraft).toBeUndefined();
  });

  it("picks the highest-priority direct link or falls back to Modrinth search", () => {
    const base: ModItem = {
      id: "s1:mod:test:1",
      modId: "test",
      filename: "test.jar",
      source: "server",
      kind: "mod",
      nameZh: "测试模组",
      nameEn: "Test Mod",
      version: "1.0.0",
      side: "both_required",
      sideDetail: "Modrinth",
      iconUrl: null,
      description: null,
      categories: [],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: buildSearchFallbacks("Test Mod", "测试模组"),
    };

    expect(getBestModLink(base)).toEqual({
      label: "Modrinth",
      url: base.searchFallbacks.modrinth,
      direct: false,
    });

    expect(
      getBestModLink({
        ...base,
        links: {
          modrinth: null,
          curseforge: "https://www.curseforge.com/minecraft/mc-mods/test",
          mcmod: "https://www.mcmod.cn/class/1.html",
        },
      }),
    ).toEqual({
      label: "CurseForge",
      url: "https://www.curseforge.com/minecraft/mc-mods/test",
      direct: true,
    });

    expect(
      getBestModLink({
        ...base,
        links: {
          modrinth: "https://modrinth.com/mod/test",
          curseforge: "https://www.curseforge.com/minecraft/mc-mods/test",
          mcmod: null,
        },
      }),
    ).toEqual({
      label: "Modrinth",
      url: "https://modrinth.com/mod/test",
      direct: true,
    });
  });

  it("evaluates, filters, groups, and exports cross-server Filter View entries", () => {
    const serverA: ServerCatalog = {
      id: "isg",
      name: "ISG 1.3",
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
      mcVersion: "1.16.5",
      port: 25565,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [
        {
          id: "isg:mod:jei:1",
          modId: "jei",
          filename: "jei.jar",
          source: "server",
          kind: "mod",
          loader: "Forge",
          nameZh: "JEI物品管理器",
          nameEn: "Just Enough Items",
          version: "7.8.0",
          side: "client_optional",
          sideDetail: "Modrinth",
          iconUrl: null,
          description: "Recipes",
          categories: ["实用工具"],
          links: { modrinth: "https://modrinth.com/mod/jei", curseforge: null, mcmod: null },
          searchFallbacks: buildSearchFallbacks("Just Enough Items", "JEI物品管理器"),
        },
        {
          id: "isg:plugin:ess:1",
          modId: "essentialsx",
          filename: "EssentialsX.jar",
          source: "server",
          kind: "plugin",
          loader: "Paper",
          nameZh: "基础插件",
          nameEn: "EssentialsX",
          version: "2.19.7",
          side: "server_only",
          sideDetail: "Paper plugin: server-only",
          iconUrl: null,
          description: null,
          categories: ["管理"],
          links: { modrinth: null, curseforge: null, mcmod: null },
          searchFallbacks: buildSearchFallbacks("EssentialsX", "基础插件", "plugin"),
        },
      ],
    };

    const serverB: ServerCatalog = {
      id: "nff",
      name: "NFF机械服",
      loader: "NeoForge",
      mcVersion: "1.21.1",
      port: null,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: [
        {
          id: "nff:mod:jei:2",
          modId: "jei",
          filename: "jei-neo.jar",
          source: "server",
          kind: "mod",
          loader: "NeoForge",
          nameZh: "JEI物品管理器",
          nameEn: "Just Enough Items",
          version: "19.0.0",
          side: "client_optional",
          sideDetail: "Modrinth",
          iconUrl: null,
          description: "Recipes",
          categories: ["实用工具"],
          links: { modrinth: null, curseforge: null, mcmod: null },
          searchFallbacks: buildSearchFallbacks("Just Enough Items", "JEI物品管理器"),
        },
      ],
    };

    const pool = evaluateCrossServerQuery(
      [serverA, serverB],
      'Filters:(Server:"ISG 1.3" OR Server:NFF机械服)',
    );
    expect(pool).toHaveLength(3);

    // Plain-text viewSearch does not interpret structured Filters: syntax
    const structuredText = filterCrossServerEntries(pool, {
      viewSearch: "Filters:(Side:Server)",
      sideFilters: [],
      categoryFilters: [],
    });
    expect(structuredText).toHaveLength(0);

    const filtered = filterCrossServerEntries(pool, {
      viewSearch: "jei",
      sideFilters: [],
      categoryFilters: [],
    });
    expect(filtered).toHaveLength(2);

    const groups = groupEntriesByServer(filtered, [serverA, serverB], "name", "asc", "en");
    expect(groups.map((g) => g.server.id)).toEqual(["isg", "nff"]);
    expect(groups.map((g) => g.entries.length)).toEqual([1, 1]);

    const txt = formatCrossServerExportText(pool, "Filters:(Side:Server)", "en");
    expect(txt).toContain("Filter View (3 items) [Filters:(Side:Server)]");
    expect(txt).toContain("[ISG 1.3] [Plugin]");
    expect(txt).toContain("— Recipes");

    const md = formatCrossServerExportMarkdown(pool, "Filters:(Side:Server)", "zh-CN");
    expect(md).toContain("# 筛选视图（共3项）");
    expect(md).toContain("| ISG 1.3 | 插件 |");
    expect(md).toContain("| 服务器 | 类型 | 名称 | 版本 | 端侧 | 描述 | 平台外链 |");
    expect(md).toContain("经典物品与合成配方查询工具，支持R/U快捷键查看合成与用途。");
  });
});
