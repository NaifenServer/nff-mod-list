import { describe, expect, it } from "vitest";
import type { ModItem } from "../../src/domain/shared/catalogSchema.js";
import type { Locale } from "../../src/i18n/locale.js";
import { type CatalogLookup, createCatalogLocalizer } from "../../src/i18n/catalog.js";
import { buildSearchFallbacks } from "../../src/domain/shared/searchFallbacks.js";

function createFixtureLookup(): CatalogLookup {
  const servers: Record<Locale, Record<string, string>> = {
    en: { RLC: "RLCraft", "ISG1.3": "ISG 1.3" },
    "zh-CN": { RLC: "你好，奶粉邦！", "ISG1.3": "异世界生存幻想" },
  };
  const modNames: Record<Locale, Record<string, string>> = {
    en: {
      "precedence-test": "Catalog EN",
      "locale-fallback-test": "Resolved EN Name",
    },
    "zh-CN": {
      jei: "JEI物品管理器",
      "locale-fallback-test": "解析中文名",
      "zh-only-name": "仅中文名",
    },
  };
  const modDescriptions: Record<Locale, Record<string, string>> = {
    en: {
      "desc-both-crowdin": "Crowdin EN description",
      "desc-en-crowdin": "Crowdin EN description",
    },
    "zh-CN": {
      "desc-both-crowdin": "Crowdin 中文简介",
      "desc-zh-crowdin": "Crowdin 中文简介",
    },
  };
  const read = (
    map: Record<Locale, Record<string, string>>,
    id: string,
    locale: Locale,
  ): string | null => {
    const value = map[locale]?.[id];
    return value !== undefined && value.trim().length > 0 ? value : null;
  };
  return {
    serverName: (id, locale) => read(servers, id, locale),
    modName: (id, locale) => read(modNames, id, locale),
    modDescription: (id, locale) => read(modDescriptions, id, locale),
  };
}

const localizer = createCatalogLocalizer(createFixtureLookup());

describe("getServerDisplayName", () => {
  it("uses exact locale catalog entry before raw server name", () => {
    expect(localizer.getServerDisplayName({ id: "RLC", name: "Raw RLC" }, "en")).toBe("RLCraft");
    expect(localizer.getServerDisplayName({ id: "RLC", name: "Raw RLC" }, "zh-CN")).toBe(
      "你好，奶粉邦！",
    );
  });

  it("falls back to raw server name when no catalog entry exists", () => {
    expect(localizer.getServerDisplayName({ id: "unknown", name: "Raw Server" }, "zh-CN")).toBe(
      "Raw Server",
    );
    expect(localizer.getServerDisplayName({ id: "unknown", name: "Raw Server" })).toBe(
      "Raw Server",
    );
  });
});

describe("getModLocalizedName (4-step precedence)", () => {
  it("prefers Step 1 Crowdin locale catalog over Step 2 direct source and Step 4 fallback", () => {
    const mod = { modId: "jei", nameEn: "JEI", nameZh: "旧版JEI" };
    expect(localizer.getModLocalizedName(mod, "zh-CN")).toBe("JEI物品管理器");
  });

  it("prefers Step 2 direct source nameZh over Step 4 en catalog entry for zh-CN", () => {
    expect(
      localizer.getModLocalizedName(
        { modId: "precedence-test", nameEn: "Raw EN", nameZh: "原始中文" },
        "zh-CN",
      ),
    ).toBe("原始中文");
  });

  it("uses Step 4 en catalog entry before raw nameEn when zh-CN Steps 1-2 are missing", () => {
    expect(
      localizer.getModLocalizedName(
        { modId: "precedence-test", nameEn: "Raw EN", nameZh: null },
        "zh-CN",
      ),
    ).toBe("Catalog EN");
    expect(
      localizer.getModLocalizedName({ modId: "sodium", nameEn: "Sodium", nameZh: null }, "zh-CN"),
    ).toBe("Sodium");
    expect(
      localizer.getModLocalizedName({ modId: "lithium", nameEn: "Lithium", nameZh: "锂" }, "en"),
    ).toBe("Lithium");
  });

  it("falls back to another language when requested en locale is unavailable", () => {
    expect(
      localizer.getModLocalizedName(
        { modId: "zh-only-name", nameEn: "   ", nameZh: "旧中文名" },
        "en",
      ),
    ).toBe("仅中文名");
    expect(
      localizer.getModLocalizedName(
        { modId: "direct-zh-only", nameEn: "", nameZh: "直接中文名" },
        "en",
      ),
    ).toBe("直接中文名");
  });

  it("falls back to modId when every locale is empty", () => {
    expect(
      localizer.getModLocalizedName({ modId: "empty-mod", nameEn: "  ", nameZh: null }, "en"),
    ).toBe("empty-mod");
  });
});

describe("getModDisplayNames", () => {
  it("returns localized primary and distinct secondary names", () => {
    const mod = { modId: "jei", nameEn: "JEI", nameZh: "旧版JEI" };
    expect(localizer.getModDisplayNames(mod, "zh-CN")).toEqual({
      primary: "JEI物品管理器",
      secondary: "JEI",
    });
    expect(localizer.getModDisplayNames(mod, "en")).toEqual({
      primary: "JEI",
      secondary: "JEI物品管理器",
    });
  });

  it("returns null secondary when both locales resolve to the same name", () => {
    expect(
      localizer.getModDisplayNames({ modId: "sodium", nameEn: "Sodium", nameZh: null }, "zh-CN"),
    ).toEqual({ primary: "Sodium", secondary: null });
    expect(
      localizer.getModDisplayNames({ modId: "same", nameEn: "Same", nameZh: "Same" }, "zh-CN"),
    ).toEqual({ primary: "Same", secondary: null });
  });
});

describe("getModLocalizedDescription (4-step precedence)", () => {
  it("prefers Step 1 Crowdin over Step 3 MCIM and Step 4 fallback", () => {
    expect(
      localizer.getModLocalizedDescription(
        {
          modId: "desc-both-crowdin",
          description: "Direct EN description",
          translatedDescription: "MCIM 中文简介",
        },
        "zh-CN",
      ),
    ).toBe("Crowdin 中文简介");
    expect(
      localizer.getModLocalizedDescription(
        {
          modId: "desc-both-crowdin",
          description: "Direct EN description",
          translatedDescription: "MCIM 中文简介",
        },
        "en",
      ),
    ).toBe("Crowdin EN description");
  });

  it("uses Step 3 MCIM in zh-CN when Crowdin is missing, unless disabled", () => {
    const mod = {
      modId: "desc-en-crowdin",
      description: "Direct EN description",
      translatedDescription: "MCIM 中文简介",
    };
    expect(localizer.getModLocalizedDescription(mod, "zh-CN")).toBe("MCIM 中文简介");
    expect(
      localizer.getModLocalizedDescription(mod, "zh-CN", { includeMachineTranslation: false }),
    ).toBe("Crowdin EN description");
  });

  it("prefers Step 2 direct EN description over Step 4 zh-CN Crowdin and MCIM", () => {
    expect(
      localizer.getModLocalizedDescription(
        {
          modId: "desc-zh-crowdin",
          description: "Direct EN description",
          translatedDescription: "MCIM 中文简介",
        },
        "en",
      ),
    ).toBe("Direct EN description");
  });

  it("falls back to zh-CN Crowdin then MCIM when EN has no description", () => {
    expect(
      localizer.getModLocalizedDescription(
        {
          modId: "desc-zh-crowdin",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
      ),
    ).toBe("Crowdin 中文简介");
    expect(
      localizer.getModLocalizedDescription(
        {
          modId: "untranslated-mod",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
      ),
    ).toBe("MCIM 中文简介");
    expect(
      localizer.getModLocalizedDescription(
        {
          modId: "untranslated-mod",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
        { includeMachineTranslation: false },
      ),
    ).toBeNull();
  });
});

describe("getModDescriptionDisplay (4-step precedence)", () => {
  it("suppresses MCIM toggle when Step 1 Crowdin exists in zh-CN", () => {
    const mod = {
      modId: "desc-both-crowdin",
      description: "Direct EN description",
      translatedDescription: "MCIM 中文简介",
    };
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "Crowdin 中文简介",
      translated: null,
      defaultToTranslated: false,
    });
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "always")).toEqual({
      original: "Crowdin 中文简介",
      translated: null,
      defaultToTranslated: false,
    });
  });

  it("pairs Step 3 MCIM with Step 4 fallback (en Crowdin ahead of direct description) in zh-CN", () => {
    const mod = {
      modId: "desc-en-crowdin",
      description: "Direct EN description",
      translatedDescription: "MCIM 中文简介",
    };
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "Crowdin EN description",
      translated: "MCIM 中文简介",
      defaultToTranslated: false,
    });
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "always")).toEqual({
      original: "Crowdin EN description",
      translated: "MCIM 中文简介",
      defaultToTranslated: true,
    });
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "off")).toEqual({
      original: "Crowdin EN description",
      translated: null,
      defaultToTranslated: false,
    });
  });

  it("renders static MCIM text when no non-MCIM fallback exists", () => {
    const mod = {
      modId: "mcim-only",
      description: null,
      translatedDescription: "MCIM 中文简介",
    };
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "MCIM 中文简介",
      translated: "MCIM 中文简介",
      defaultToTranslated: true,
    });
    expect(localizer.getModDescriptionDisplay(mod, "zh-CN", "off")).toBeNull();
  });

  it("resolves en descriptions through Steps 1 -> 2 -> 4 (Crowdin zh-CN, then MCIM)", () => {
    expect(
      localizer.getModDescriptionDisplay(
        {
          modId: "desc-en-crowdin",
          description: "Direct EN description",
          translatedDescription: "MCIM 中文简介",
        },
        "en",
        "always",
      ),
    ).toEqual({
      original: "Crowdin EN description",
      translated: null,
      defaultToTranslated: false,
    });
    expect(
      localizer.getModDescriptionDisplay(
        {
          modId: "desc-zh-crowdin",
          description: "Direct EN description",
          translatedDescription: "MCIM 中文简介",
        },
        "en",
        "always",
      ),
    ).toEqual({
      original: "Direct EN description",
      translated: null,
      defaultToTranslated: false,
    });
    expect(
      localizer.getModDescriptionDisplay(
        {
          modId: "desc-zh-crowdin",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
        "always",
      ),
    ).toEqual({
      original: "Crowdin 中文简介",
      translated: null,
      defaultToTranslated: false,
    });
    expect(
      localizer.getModDescriptionDisplay(
        {
          modId: "mcim-only",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
        "hover",
      ),
    ).toEqual({
      original: "MCIM 中文简介",
      translated: "MCIM 中文简介",
      defaultToTranslated: true,
    });
    expect(
      localizer.getModDescriptionDisplay(
        {
          modId: "mcim-only",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
        "off",
      ),
    ).toBeNull();
  });

  it("returns null when no description exists anywhere", () => {
    expect(
      localizer.getModDescriptionDisplay(
        { modId: "lithium", description: null, translatedDescription: null },
        "zh-CN",
        "hover",
      ),
    ).toBeNull();
  });
});

describe("hasModLocalizedZhName", () => {
  it("detects catalog and nameZh availability", () => {
    expect(localizer.hasModLocalizedZhName({ modId: "jei", nameZh: null })).toBe(true);
    expect(localizer.hasModLocalizedZhName({ modId: "jei", nameZh: "旧版JEI" })).toBe(true);
    expect(localizer.hasModLocalizedZhName({ modId: "lithium", nameZh: "锂" })).toBe(true);
    expect(localizer.hasModLocalizedZhName({ modId: "sodium", nameZh: null })).toBe(false);
    expect(localizer.hasModLocalizedZhName({ modId: "sodium", nameZh: "" })).toBe(false);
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

    const fallbacks = localizer.getModSearchFallbacks(mod);
    const enQuery = encodeURIComponent("Resolved EN Name");
    const zhQuery = encodeURIComponent("解析中文名");
    expect(fallbacks.modrinth).toBe(`https://modrinth.com/mods?q=${enQuery}`);
    expect(fallbacks.curseforge).toBe(
      `https://www.curseforge.com/minecraft/search?search=${enQuery}`,
    );
    expect(fallbacks.mcmod).toBe(`https://search.mcmod.cn/s?key=${zhQuery}`);
  });
});
