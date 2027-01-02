import { describe, expect, it } from "vitest";
import type { ModItem, ServerCatalog } from "../../../src/domain/shared/catalogSchema.js";
import { buildSearchFallbacks } from "../../../src/domain/shared/searchFallbacks.js";
import { t, tp } from "../../../src/i18n/messages.js";
import {
  countServerModKinds,
  formatServerStatusSummary,
  formatServerSummary,
  getBestModLink,
  resolveLoaderNames,
  resolveModPlatformLinks,
  shouldShowMissingZhBadge,
} from "../../../src/ui/shared/catalogPresentation.js";

function makeMod(overrides: Partial<ModItem> & { id: string; nameEn: string }): ModItem {
  const { id, nameEn, ...rest } = overrides;
  return {
    id,
    modId: id,
    filename: `${id}.jar`,
    source: "server",
    kind: "mod",
    nameZh: null,
    nameEn,
    version: "1.0.0",
    side: "both_required",
    sideDetail: "Modrinth",
    iconUrl: null,
    description: null,
    categories: [],
    links: { modrinth: null, curseforge: null, mcmod: null },
    searchFallbacks: buildSearchFallbacks(nameEn, rest.nameZh ?? null, rest.kind ?? "mod"),
    ...rest,
  };
}

describe("missing Chinese badge predicate", () => {
  it("shows only in zh-CN when enabled and no localized Chinese name is available", () => {
    const missingZh = { modId: "sodium", nameZh: null };
    expect(shouldShowMissingZhBadge(missingZh, "zh-CN", true)).toBe(true);
    expect(shouldShowMissingZhBadge(missingZh, "zh-CN", false)).toBe(false);
    expect(shouldShowMissingZhBadge(missingZh, "en", true)).toBe(false);
    expect(shouldShowMissingZhBadge({ modId: "sodium", nameZh: "钠" }, "zh-CN", true)).toBe(false);
    expect(shouldShowMissingZhBadge({ modId: "jei", nameZh: null }, "zh-CN", true)).toBe(false);
  });
});

describe("resolveModPlatformLinks", () => {
  const base = makeMod({ id: "test", nameEn: "Test Mod", nameZh: "测试模组" });
  const fallbacks = buildSearchFallbacks("Test Mod", "测试模组");

  it("returns localized search fallbacks for all platforms when no direct link exists", () => {
    const enItems = resolveModPlatformLinks(base, "en", true);
    expect(enItems.map((item) => item.key)).toEqual(["modrinth", "curseforge", "mcmod"]);
    expect(enItems.map((item) => item.label)).toEqual([
      "Modrinth",
      "CurseForge",
      "en:platform.mcmod",
    ]);
    expect(enItems.every((item) => !item.direct)).toBe(true);
    expect(enItems.map((item) => item.url)).toEqual([
      fallbacks.modrinth,
      fallbacks.curseforge,
      fallbacks.mcmod,
    ]);
    expect(enItems.map((item) => item.tooltip)).toEqual([
      t("en", "platform.searchTooltip", { platform: "Modrinth" }),
      t("en", "platform.searchTooltip", { platform: "CurseForge" }),
      t("en", "platform.searchTooltip", { platform: "en:platform.mcmod" }),
    ]);

    const zhItems = resolveModPlatformLinks(base, "zh-CN", true);
    expect(zhItems[2]?.label).toBe("zh-CN:platform.mcmod");
    expect(zhItems[2]?.tooltip).toBe(
      t("zh-CN", "platform.searchTooltip", { platform: "zh-CN:platform.mcmod" }),
    );
  });

  it("filters search fallbacks on request", () => {
    expect(resolveModPlatformLinks(base, "en", false)).toEqual([]);
  });

  it("keeps direct links regardless of fallback filtering and localizes tooltips", () => {
    const directMod = makeMod({
      id: "test",
      nameEn: "Test Mod",
      nameZh: "测试模组",
      links: {
        modrinth: "https://modrinth.com/mod/test",
        curseforge: null,
        mcmod: "https://www.mcmod.cn/class/1.html",
      },
    });

    const allEn = resolveModPlatformLinks(directMod, "en", true);
    expect(allEn.map((item) => [item.key, item.direct])).toEqual([
      ["modrinth", true],
      ["curseforge", false],
      ["mcmod", true],
    ]);
    expect(allEn[0]?.tooltip).toBe(t("en", "platform.openTooltip", { platform: "Modrinth" }));
    expect(allEn[1]?.url).toBe(fallbacks.curseforge);
    expect(allEn[2]?.label).toBe("en:platform.mcmod");

    const directOnlyZh = resolveModPlatformLinks(directMod, "zh-CN", false);
    expect(directOnlyZh.map((item) => [item.key, item.direct])).toEqual([
      ["modrinth", true],
      ["mcmod", true],
    ]);
    expect(directOnlyZh[1]?.label).toBe("zh-CN:platform.mcmod");
    expect(directOnlyZh[1]?.tooltip).toBe(
      t("zh-CN", "platform.openTooltip", { platform: "zh-CN:platform.mcmod" }),
    );
  });
});

describe("getBestModLink", () => {
  const base = makeMod({ id: "test", nameEn: "Test Mod", nameZh: "测试模组" });
  const fallbacks = buildSearchFallbacks("Test Mod", "测试模组");

  it("preserves Modrinth, CurseForge, mcmod direct priority then Modrinth search fallback", () => {
    expect(
      getBestModLink({
        ...base,
        links: {
          modrinth: "https://modrinth.com/mod/test",
          curseforge: "https://www.curseforge.com/minecraft/mc-mods/test",
          mcmod: "https://www.mcmod.cn/class/1.html",
        },
      }),
    ).toEqual({
      label: "Modrinth",
      url: "https://modrinth.com/mod/test",
      direct: true,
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
      getBestModLink(
        {
          ...base,
          links: {
            modrinth: null,
            curseforge: null,
            mcmod: "https://www.mcmod.cn/class/1.html",
          },
        },
        "zh-CN",
      ),
    ).toEqual({
      label: "zh-CN:platform.mcmod",
      url: "https://www.mcmod.cn/class/1.html",
      direct: true,
    });

    expect(getBestModLink(base, "en")).toEqual({
      label: "Modrinth",
      url: fallbacks.modrinth,
      direct: false,
    });
  });
});

describe("hybrid loader names and server summaries", () => {
  const modA = makeMod({ id: "a", nameEn: "Mod A", kind: "mod" });
  const modB = makeMod({ id: "b", nameEn: "Mod B", kind: "mod" });
  const pluginC = makeMod({ id: "c", nameEn: "Plugin C", kind: "plugin" });

  it("localizes missing loader names in English and Chinese", () => {
    expect(resolveLoaderNames([], "en")).toEqual({ mod: "Mod", plugin: "Plugin" });
    expect(resolveLoaderNames([], "zh-CN")).toEqual({ mod: "模组", plugin: "插件" });
    expect(resolveLoaderNames([{ kind: "mod", name: "Forge" }], "zh-CN")).toEqual({
      mod: "Forge",
      plugin: "插件",
    });
    expect(resolveLoaderNames([{ kind: "plugin", name: "Paper" }], "zh-CN")).toEqual({
      mod: "模组",
      plugin: "Paper",
    });
  });

  it("counts and formats hybrid and single server summaries", () => {
    const hybrid: Pick<ServerCatalog, "loader" | "loaders" | "mods"> = {
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
      mods: [modA, modB, pluginC],
    };
    const single: Pick<ServerCatalog, "loader" | "loaders" | "mods"> = {
      loader: "Fabric",
      mods: [modA, modB],
    };

    expect(countServerModKinds(hybrid)).toEqual({ total: 3, modCount: 2, pluginCount: 1 });

    expect(formatServerSummary(hybrid, "en")).toBe(
      t("en", "header.hybridSummary", {
        total: 3,
        modsText: tp("en", "header.modsCount", 2),
        pluginsText: tp("en", "header.pluginsCount", 1),
      }),
    );
    expect(formatServerSummary(hybrid, "zh-CN")).toBe(
      t("zh-CN", "header.hybridSummary", {
        total: 3,
        modsText: tp("zh-CN", "header.modsCount", 2),
        pluginsText: tp("zh-CN", "header.pluginsCount", 1),
      }),
    );
    expect(formatServerSummary(hybrid, "en")).not.toBe(formatServerSummary(hybrid, "zh-CN"));
    expect(formatServerSummary(single, "en")).toBe(tp("en", "header.singleSummary", 2));
  });

  it("formats table status summaries for hybrid and single servers", () => {
    const hybrid: Pick<ServerCatalog, "loader" | "loaders" | "mods"> = {
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
      mods: [modA, modB, pluginC],
    };
    const single: Pick<ServerCatalog, "loader" | "loaders" | "mods"> = {
      loader: "Fabric",
      mods: [modA, modB],
    };

    expect(
      formatServerStatusSummary({
        server: hybrid,
        filteredCount: 2,
        filteredModCount: 2,
        filteredPluginCount: 0,
        locale: "en",
      }),
    ).toBe(
      t("en", "table.shownHybrid", {
        shown: 2,
        total: 3,
        modsText: tp("en", "table.hybridModsCount", 2),
        pluginsText: tp("en", "table.hybridPluginsCount", 0),
      }),
    );

    expect(
      formatServerStatusSummary({
        server: single,
        filteredCount: 2,
        filteredModCount: 2,
        filteredPluginCount: 0,
        locale: "zh-CN",
      }),
    ).toBe(tp("zh-CN", "table.shownMods", 2, { shown: 2, total: 2 }));
  });
});
