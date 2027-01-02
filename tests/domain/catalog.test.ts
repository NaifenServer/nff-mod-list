import { describe, expect, it } from "vitest";
import {
  buildShardedIndex,
  getIndexBucketKey as getScriptBucketKey,
  parseHmclModCsv,
} from "../../scripts/ci/sync-zh-mcmod-index.js";
import { mergeServerCatalog } from "../../src/domain/shared/catalogBuild.js";
import type { ModItem, ServerCatalog } from "../../src/domain/shared/catalogSchema.js";
import {
  evaluateCrossServerQuery,
  filterCrossServerEntries,
  formatCrossServerExportMarkdown,
  formatCrossServerExportText,
  groupEntriesByServer,
} from "../../src/domain/crossServer.js";
import { formatExportMarkdown, formatExportText } from "../../src/domain/exportFormat.js";
import { getIndexBucketKey } from "../../src/domain/shared/indexBucket.js";
import { stripJsoncComments } from "../../src/domain/shared/jsonc.js";
import { getModSearchFallbacks } from "../../src/i18n/catalog.js";
import { computeSideCounts, filterAndSortMods } from "../../src/domain/modFilter.js";
import {
  isValidatedTranslation,
  normalizeDescription,
  parseBracketChinesePrefix,
} from "../../src/domain/shared/modText.js";
import { buildSearchFallbacks } from "../../src/domain/shared/searchFallbacks.js";
import {
  applyServerConfigOverrides,
  discoverServerConfigs,
  getServerLoaders,
  isHybridServer,
  resolveServerSources,
} from "../../src/domain/shared/serverConfig.js";
import { getSideTags, resolveSideRequirement } from "../../src/domain/shared/side.js";
import {
  type RawInventoryRequest,
  type RawJarMeta,
  ServerConfigEntrySchema,
} from "../../src/domain/shared/workerSchema.js";
import { getBestModLink } from "../../src/ui/shared/catalogPresentation.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_EN_UI,
  FIXTURE_ZH_CN_MODS,
  FIXTURE_ZH_CN_SERVERS,
  FIXTURE_ZH_CN_UI,
} from "../fixtures/i18nCatalogs.js";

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
      filename: "[旧JEI名] jei.jar",
      source: "server",
      kind: "mod",
      nameZh: "旧JEI名",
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
      searchFallbacks: buildSearchFallbacks("Just Enough Items", "旧JEI名"),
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

  it("extracts bracket Chinese filename prefixes", () => {
    expect(parseBracketChinesePrefix("[测试模组] jei.jar")).toBe("测试模组");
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
    const enTextHeader = FIXTURE_EN_UI.export.textHeaderMods_other
      .replace("{serverName}", "测试服")
      .replace("{loader}", "NeoForge")
      .replace("{mcVersion}", "1.21.1")
      .replace("{count}", "4");
    expect(txtEn).toContain(enTextHeader);
    expect(txtEn).toContain(
      `1. Just Enough Items (${FIXTURE_ZH_CN_MODS.modNames.jei}) — v19.64.0 [${FIXTURE_EN_UI.sideRequirement.client_optional}]`,
    );
    expect(txtEn).toContain("— 查看配方");
    const mdEn = formatExportMarkdown(server, sampleMods);
    expect(mdEn).toContain(
      `| ${FIXTURE_EN_UI.export.mdColModName} | ${FIXTURE_EN_UI.export.mdColVersion} | ${FIXTURE_EN_UI.export.mdColSide} | ${FIXTURE_EN_UI.export.mdColDescription} | ${FIXTURE_EN_UI.export.mdColLinks} |`,
    );
    expect(mdEn).toContain("[Modrinth](https://modrinth.com/mod/jei)");
    expect(mdEn).toContain("| 查看配方 |");

    const txtZh = formatExportText(server, sampleMods, "zh-CN");
    expect(txtZh).toContain(`1. ${FIXTURE_ZH_CN_MODS.modNames.jei}(Just Enough Items)`);
    expect(txtZh).toContain(`[${FIXTURE_ZH_CN_UI.sideRequirement.both_required}]`);
    expect(txtZh).toContain(`— ${FIXTURE_ZH_CN_MODS.modDescriptions.jei}`);
    expect(txtZh).not.toContain("查看配方");
    expect(txtZh).not.toContain(FIXTURE_EN_UI.sideRequirement.both_required);
    const mdZh = formatExportMarkdown(server, sampleMods, "zh-CN");
    expect(mdZh).toContain("[Modrinth](https://modrinth.com/mod/jei)");
    expect(mdZh).toContain(
      `| ${FIXTURE_ZH_CN_UI.export.mdColModName} | ${FIXTURE_ZH_CN_UI.export.mdColVersion} | ${FIXTURE_ZH_CN_UI.export.mdColSide} | ${FIXTURE_ZH_CN_UI.export.mdColDescription} | ${FIXTURE_ZH_CN_UI.export.mdColLinks} |`,
    );
    expect(mdZh).toContain(`| ${FIXTURE_ZH_CN_MODS.modDescriptions.jei} |`);
    expect(mdZh).toContain(`| ${FIXTURE_ZH_CN_UI.export.mdColLinks} |`);
    expect(mdZh).toContain(`| ${FIXTURE_ZH_CN_UI.sideRequirement.both_required} |`);
    expect(mdZh).not.toContain(FIXTURE_EN_UI.sideRequirement.both_required);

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

    const backslashMod: ModItem = {
      ...sampleMods[2],
      id: "s1:raw-backslash-desc:1",
      modId: "raw-backslash-desc-mod",
      filename: "raw-backslash-desc.jar",
      nameEn: "Raw Backslash Desc",
      description: String.raw`back\slash | pipe\|tail`,
    };
    expect(formatExportMarkdown(server, [backslashMod])).toContain(
      String.raw`| back\\slash \| pipe\\\|tail |`,
    );
    expect(formatExportText(server, [backslashMod])).toContain(
      String.raw`— back\slash | pipe\|tail`,
    );

    const mcimMod: ModItem = {
      ...sampleMods[2],
      id: "s1:mcim-export:1",
      modId: "mcim-export-mod",
      filename: "mcim-export.jar",
      nameEn: "MCIM Export",
      description: "English summary",
      translatedDescription: "机翻中文摘要",
    };
    expect(formatExportText(server, [mcimMod], "zh-CN")).toContain("— 机翻中文摘要");
    expect(formatExportMarkdown(server, [mcimMod], "zh-CN")).toContain("| 机翻中文摘要 |");
    expect(
      formatExportText(server, [mcimMod], "zh-CN", { includeMachineTranslation: false }),
    ).toContain("— English summary");
    expect(
      formatExportMarkdown(server, [mcimMod], "zh-CN", { includeMachineTranslation: false }),
    ).toContain("| English summary |");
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
      buildSearchFallbacks("Just Enough Items", FIXTURE_ZH_CN_MODS.modNames.jei).mcmod,
    );
    expect(merged.name).toBe("srv1");
  });

  it("publishes MCIM translation only when original matches", () => {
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
    const enHybridHeader = FIXTURE_EN_UI.export.textHeaderHybrid_other
      .replace("{serverName}", FIXTURE_EN_SERVERS.servers["ISG1.3"])
      .replace("{loader}", merged.loader)
      .replace("{mcVersion}", merged.mcVersion)
      .replace("{count}", "2");
    expect(txtEn).toContain(enHybridHeader);
    expect(txtEn).toContain(`[${FIXTURE_EN_UI.export.kindMod}]`);
    expect(txtEn).toContain(`[${FIXTURE_EN_UI.export.kindPlugin}]`);
    expect(txtEn).toContain("— Essential commands");
    const mdEn = formatExportMarkdown(merged, merged.mods);
    expect(mdEn).toContain(
      `| ${FIXTURE_EN_UI.export.mdColKind} | ${FIXTURE_EN_UI.export.mdColName} | ${FIXTURE_EN_UI.export.mdColVersion} | ${FIXTURE_EN_UI.export.mdColSide} | ${FIXTURE_EN_UI.export.mdColDescription} | ${FIXTURE_EN_UI.export.mdColLinks} |`,
    );
    expect(mdEn).toContain(`| ${FIXTURE_EN_UI.export.kindPlugin} |`);
    expect(mdEn).toContain("| Essential commands |");

    const txtZh = formatExportText(merged, merged.mods, "zh-CN");
    const zhHybridHeader = FIXTURE_ZH_CN_UI.export.textHeaderHybrid_other
      .replace("{serverName}", FIXTURE_ZH_CN_SERVERS.servers["ISG1.3"])
      .replace("{loader}", merged.loader)
      .replace("{mcVersion}", merged.mcVersion)
      .replace("{count}", "2");
    expect(txtZh).toContain(zhHybridHeader);
    expect(txtZh).toContain(`[${FIXTURE_ZH_CN_UI.export.kindMod}]`);
    expect(txtZh).toContain(`[${FIXTURE_ZH_CN_UI.export.kindPlugin}]`);
    const mdZh = formatExportMarkdown(merged, merged.mods, "zh-CN");
    expect(mdZh).toContain(
      `| ${FIXTURE_ZH_CN_UI.export.mdColKind} | ${FIXTURE_ZH_CN_UI.export.mdColName} | ${FIXTURE_ZH_CN_UI.export.mdColVersion} | ${FIXTURE_ZH_CN_UI.export.mdColSide} | ${FIXTURE_ZH_CN_UI.export.mdColDescription} | ${FIXTURE_ZH_CN_UI.export.mdColLinks} |`,
    );
    expect(mdZh).toContain(`| ${FIXTURE_ZH_CN_UI.export.kindPlugin} |`);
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
      "459,jei,jei,测试JEI名,Just Enough Items,JEI,jei;JEI",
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
      nameZh: "测试JEI名",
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
      id: "ISG1.3",
      name: "Fallback ISG",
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
          nameZh: "旧JEI名",
          nameEn: "Just Enough Items",
          version: "7.8.0",
          side: "client_optional",
          sideDetail: "Modrinth",
          iconUrl: null,
          description: "Recipes",
          categories: ["实用工具"],
          links: { modrinth: "https://modrinth.com/mod/jei", curseforge: null, mcmod: null },
          searchFallbacks: buildSearchFallbacks("Just Enough Items", "旧JEI名"),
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
          nameZh: "旧JEI名",
          nameEn: "Just Enough Items",
          version: "19.0.0",
          side: "client_optional",
          sideDetail: "Modrinth",
          iconUrl: null,
          description: "Recipes",
          categories: ["实用工具"],
          links: { modrinth: null, curseforge: null, mcmod: null },
          searchFallbacks: buildSearchFallbacks("Just Enough Items", "旧JEI名"),
        },
      ],
    };

    const pool = evaluateCrossServerQuery(
      [serverA, serverB],
      `Filters:(Server:"${FIXTURE_EN_SERVERS.servers["ISG1.3"]}" OR Server:"NFF机械服")`,
    );
    expect(pool).toHaveLength(3);

    // Plain-text viewSearch does not interpret structured Filters: syntax
    const structuredText = filterCrossServerEntries(pool, {
      viewSearch: 'Filters:(Side:"Server")',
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
    expect(groups.map((g) => g.server.id)).toEqual(["ISG1.3", "nff"]);
    expect(groups.map((g) => g.entries.length)).toEqual([1, 1]);

    const txt = formatCrossServerExportText(pool, "Filters:(Side:Server)", "en");
    expect(txt).toContain(
      `${FIXTURE_EN_UI.filterView.exportHeader_other.replace("{count}", "3")} [Filters:(Side:Server)]`,
    );
    expect(txt).toContain(
      `[${FIXTURE_EN_SERVERS.servers["ISG1.3"]}] [${FIXTURE_EN_UI.export.kindPlugin}]`,
    );
    expect(txt).toContain("— Recipes");

    const md = formatCrossServerExportMarkdown(pool, "Filters:(Side:Server)", "zh-CN");
    expect(md).toContain(
      `# ${FIXTURE_ZH_CN_UI.filterView.exportHeader_other.replace("{count}", "3")}`,
    );
    expect(md).toContain(
      `| ${FIXTURE_ZH_CN_SERVERS.servers["ISG1.3"]} | ${FIXTURE_ZH_CN_UI.export.kindPlugin} |`,
    );
    expect(md).toContain(
      `| ${FIXTURE_ZH_CN_UI.filterView.exportColServer} | ${FIXTURE_ZH_CN_UI.export.mdColKind} | ${FIXTURE_ZH_CN_UI.export.mdColName} | ${FIXTURE_ZH_CN_UI.export.mdColVersion} | ${FIXTURE_ZH_CN_UI.export.mdColSide} | ${FIXTURE_ZH_CN_UI.export.mdColDescription} | ${FIXTURE_ZH_CN_UI.export.mdColLinks} |`,
    );
    expect(md).toContain(`| ${FIXTURE_ZH_CN_MODS.modDescriptions.jei} |`);
  });
});
