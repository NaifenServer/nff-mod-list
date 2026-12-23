import { describe, expect, it, vi } from "vitest";
import {
  buildSearchFallbacks,
  getBestModLink,
  getModSearchFallbacks,
} from "../../src/domain/catalog.js";
import {
  getModDisplayNames,
  getModLocalizedDescription,
  getModLocalizedName,
  getServerDisplayName,
  hasModLocalizedZhName,
} from "../../src/domain/localize.js";
import type { Locale, ModItem } from "../../src/domain/schema.js";
import type * as I18nModule from "../../src/i18n/index.js";

vi.mock("../../src/i18n/index.js", async (importOriginal) => {
  const actual = await importOriginal<typeof I18nModule>();
  return {
    ...actual,
    translateModName: (modId: string, locale?: Locale) => {
      if (modId === "precedence-test") {
        return locale === "zh-CN" ? null : "Catalog EN";
      }
      if (modId === "locale-fallback-test") {
        return locale === "zh-CN" ? "解析中文名" : "Resolved EN Name";
      }
      return actual.translateModName(modId, locale);
    },
  };
});

describe("getServerDisplayName", () => {
  it("uses exact locale catalog entry before raw server name", () => {
    expect(getServerDisplayName({ id: "RLC", name: "Raw RLC" }, "en")).toBe("RLCraft");
    expect(getServerDisplayName({ id: "RLC", name: "Raw RLC" }, "zh-CN")).toBe("RLCraft");
  });

  it("falls back to raw server name when no catalog entry exists", () => {
    expect(getServerDisplayName({ id: "unknown", name: "Raw Server" }, "zh-CN")).toBe("Raw Server");
    expect(getServerDisplayName({ id: "unknown", name: "Raw Server" })).toBe("Raw Server");
  });
});

describe("getModLocalizedName", () => {
  it("prefers exact locale catalog entry over mod fields", () => {
    const mod = { modId: "jei", nameEn: "JEI", nameZh: "旧版JEI" };
    expect(getModLocalizedName(mod, "zh-CN")).toBe("JEI物品管理器");
  });

  it("falls back to nameEn when locale catalog and nameZh are missing", () => {
    expect(getModLocalizedName({ modId: "sodium", nameEn: "Sodium", nameZh: null }, "zh-CN")).toBe(
      "Sodium",
    );
    expect(getModLocalizedName({ modId: "lithium", nameEn: "Lithium", nameZh: "锂" }, "en")).toBe(
      "Lithium",
    );
  });

  it("falls back to nameZh for zh-CN when no catalog entry exists", () => {
    expect(
      getModLocalizedName({ modId: "lithium", nameEn: "Lithium", nameZh: "锂" }, "zh-CN"),
    ).toBe("锂");
  });

  it("prefers an en catalog entry over a differing nameZh for zh-CN", () => {
    expect(
      getModLocalizedName(
        { modId: "precedence-test", nameEn: "Raw EN", nameZh: "原始中文" },
        "zh-CN",
      ),
    ).toBe("Catalog EN");
  });
});

describe("getModDisplayNames", () => {
  it("returns localized primary and distinct secondary names", () => {
    const mod = { modId: "jei", nameEn: "JEI", nameZh: "旧版JEI" };
    expect(getModDisplayNames(mod, "zh-CN")).toEqual({
      primary: "JEI物品管理器",
      secondary: "JEI",
    });
    expect(getModDisplayNames(mod, "en")).toEqual({
      primary: "JEI",
      secondary: "JEI物品管理器",
    });
  });

  it("returns null secondary when both locales resolve to the same name", () => {
    expect(
      getModDisplayNames({ modId: "sodium", nameEn: "Sodium", nameZh: null }, "zh-CN"),
    ).toEqual({ primary: "Sodium", secondary: null });
    expect(getModDisplayNames({ modId: "same", nameEn: "Same", nameZh: "Same" }, "zh-CN")).toEqual({
      primary: "Same",
      secondary: null,
    });
  });
});

describe("getModLocalizedDescription", () => {
  it("uses exact locale catalog description before raw description", () => {
    expect(
      getModLocalizedDescription({ modId: "jei", description: "Raw description" }, "zh-CN"),
    ).toBe("经典物品与合成配方查询工具，支持R/U快捷键查看合成与用途。");
  });

  it("falls back to raw description when catalog entries are missing", () => {
    expect(
      getModLocalizedDescription({ modId: "lithium", description: "Raw description" }, "zh-CN"),
    ).toBe("Raw description");
    expect(getModLocalizedDescription({ modId: "jei", description: "Raw description" }, "en")).toBe(
      "Raw description",
    );
    expect(getModLocalizedDescription({ modId: "lithium", description: null }, "en")).toBeNull();
  });
});

describe("hasModLocalizedZhName", () => {
  it("detects catalog and nameZh availability", () => {
    expect(hasModLocalizedZhName({ modId: "jei", nameZh: null })).toBe(true);
    expect(hasModLocalizedZhName({ modId: "jei", nameZh: "旧版JEI" })).toBe(true);
    expect(hasModLocalizedZhName({ modId: "lithium", nameZh: "锂" })).toBe(true);
    expect(hasModLocalizedZhName({ modId: "sodium", nameZh: null })).toBe(false);
    expect(hasModLocalizedZhName({ modId: "sodium", nameZh: "" })).toBe(false);
  });
});

describe("getModSearchFallbacks", () => {
  it("builds fallback URLs from locale-catalog resolved names", () => {
    const mod: ModItem = {
      id: "s1:mod:locale-fallback-test:1",
      modId: "locale-fallback-test",
      filename: "fallback.jar",
      source: "server",
      kind: "mod",
      nameZh: "原始中文",
      nameEn: "Raw EN",
      version: "1.0.0",
      side: "server_only",
      sideDetail: "Modrinth",
      iconUrl: null,
      description: null,
      categories: [],
      links: { modrinth: null, curseforge: null, mcmod: null },
      searchFallbacks: buildSearchFallbacks("Raw EN", "原始中文"),
    };

    const fallbacks = getModSearchFallbacks(mod);
    const enQuery = encodeURIComponent("Resolved EN Name");
    const zhQuery = encodeURIComponent("解析中文名");
    expect(fallbacks.modrinth).toBe(`https://modrinth.com/mods?q=${enQuery}`);
    expect(fallbacks.curseforge).toBe(
      `https://www.curseforge.com/minecraft/search?search=${enQuery}`,
    );
    expect(fallbacks.mcmod).toBe(`https://search.mcmod.cn/s?key=${zhQuery}`);
    expect(getBestModLink(mod, "en")).toEqual({
      label: "Modrinth",
      url: fallbacks.modrinth,
      direct: false,
    });
  });
});
