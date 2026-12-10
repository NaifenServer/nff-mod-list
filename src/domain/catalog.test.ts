import { describe, expect, it } from "vitest";
import {
  buildShardedIndex,
  getIndexBucketKey as getScriptBucketKey,
  parseHmclModCsv,
} from "../../scripts/sync-zh-mcmod-index.js";
import {
  buildSearchFallbacks,
  computeSideCounts,
  filterAndSortMods,
  formatExportMarkdown,
  formatExportText,
  getIndexBucketKey,
  mergeServerCatalog,
  parseBracketChinesePrefix,
  stripJsoncComments,
} from "./catalog.js";
import type { ModItem, ServerCatalog } from "./schema.js";
import { getSideTags, resolveSideRequirement } from "./side.js";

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

  it("falls back to JAR hint and finally unknown", () => {
    expect(resolveSideRequirement({ jarSideHint: "server_only" }).side).toBe("server_only");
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

    const multiCat = filterAndSortMods(sampleMods, {
      query: "",
      sideFilters: [],
      categoryFilters: ["实用工具", "性能优化"],
      sortBy: "name",
      sortDir: "asc",
    });
    expect(multiCat.map((m) => m.modId)).toEqual(["lithium", "jei"]);
  });

  it("extracts bracket Chinese filename prefixes", () => {
    expect(parseBracketChinesePrefix("[JEI物品管理器] jei.jar")).toBe("JEI物品管理器");
    expect(parseBracketChinesePrefix("[1.21.1] jei.jar")).toBeNull();
  });

  it("formats text and markdown exports cleanly without 双端", () => {
    const server: ServerCatalog = {
      id: "s1",
      name: "测试服",
      loader: "NeoForge",
      mcVersion: "1.21.1",
      port: 25565,
      lastSyncedAt: "2026-12-10T00:00:00Z",
      mods: sampleMods,
    };
    const txt = formatExportText(server, sampleMods);
    expect(txt).toContain("1. JEI物品管理器(Just Enough Items)");
    expect(txt).toContain("[服务端/客户端]");
    expect(txt).not.toContain("双端");
    const md = formatExportMarkdown(server, sampleMods);
    expect(md).toContain("[Modrinth](https://modrinth.com/mod/jei)");
    expect(md).toContain("| 服务端/客户端 |");
    expect(md).not.toContain("双端");
  });
});

describe("mergeServerCatalog", () => {
  it("applies override fields over cache and community index", () => {
    const merged = mergeServerCatalog({
      serverConfig: {
        id: "srv1",
        name: "测试服",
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
            incomplete: false,
            cachedAt: "2026-12-10T00:00:00Z",
          },
        ],
      ]),
      communityIndex: new Map([["jei", { nameZh: "旧译名", mcmodId: 459 }]]),
      overrides: {
        jei: {
          nameZh: "JEI物品管理器",
          side: "both_required",
        },
      },
    });

    expect(merged.mods[0]?.nameZh).toBe("JEI物品管理器");
    expect(merged.mods[0]?.side).toBe("both_required");
    expect(merged.mods[0]?.links.mcmod).toBe("https://www.mcmod.cn/class/459.html");
  });

  it("maps and deduplicates CurseForge categories and resolves community index via cfSlug", () => {
    const sha = "b".repeat(128);
    const merged = mergeServerCatalog({
      serverConfig: {
        id: "srv1",
        name: "测试服",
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
    expect(mod?.categories).toEqual(["科技", "前置库"]);
    expect(mod?.nameZh).toBe("自定义科技");
    expect(mod?.links).toEqual({
      modrinth: "https://modrinth.com/mod/custom-tech-mr",
      curseforge: "https://www.curseforge.com/minecraft/mc-mods/custom-tech-slug",
      mcmod: "https://www.mcmod.cn/class/12345.html",
    });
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
});
