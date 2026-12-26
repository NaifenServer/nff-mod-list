import { describe, expect, it, vi } from "vitest";
import type { ModItem } from "../../src/domain/catalogSchema.js";
import { getBestModLink } from "../../src/domain/links.js";
import type { Locale } from "../../src/domain/locale.js";
import {
  getModDescriptionDisplay,
  getModLocalizedDescription,
} from "../../src/domain/localize/descriptions.js";
import {
  getModDisplayNames,
  getModLocalizedName,
  getServerDisplayName,
  hasModLocalizedZhName,
} from "../../src/domain/localize/names.js";
import { buildSearchFallbacks, getModSearchFallbacks } from "../../src/domain/searchFallbacks.js";
import type * as I18nModule from "../../src/i18n/dynamic.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_ZH_CN_MODS,
  FIXTURE_ZH_CN_SERVERS,
} from "../fixtures/i18nCatalogs.js";

vi.mock("../../src/i18n/dynamic.js", async (importOriginal) => {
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
      if (modId === "zh-only-name") {
        return locale === "zh-CN" ? "仅中文名" : null;
      }
      return actual.translateModName(modId, locale);
    },
    translateModDescription: (modId: string, locale?: Locale) => {
      if (modId === "desc-both-crowdin") {
        return locale === "zh-CN" ? "Crowdin 中文简介" : "Crowdin EN description";
      }
      if (modId === "desc-en-crowdin") {
        return locale === "zh-CN" ? null : "Crowdin EN description";
      }
      if (modId === "desc-zh-crowdin") {
        return locale === "zh-CN" ? "Crowdin 中文简介" : null;
      }
      return actual.translateModDescription(modId, locale);
    },
  };
});

describe("getServerDisplayName", () => {
  it("uses exact locale catalog entry before raw server name", () => {
    expect(getServerDisplayName({ id: "RLC", name: "Raw RLC" }, "en")).toBe(
      FIXTURE_EN_SERVERS.servers.RLC,
    );
    expect(getServerDisplayName({ id: "RLC", name: "Raw RLC" }, "zh-CN")).toBe(
      FIXTURE_ZH_CN_SERVERS.servers.RLC,
    );
  });

  it("falls back to raw server name when no catalog entry exists", () => {
    expect(getServerDisplayName({ id: "unknown", name: "Raw Server" }, "zh-CN")).toBe("Raw Server");
    expect(getServerDisplayName({ id: "unknown", name: "Raw Server" })).toBe("Raw Server");
  });
});

describe("getModLocalizedName (4-step precedence)", () => {
  it("prefers Step 1 Crowdin locale catalog over Step 2 direct source and Step 4 fallback", () => {
    const mod = { modId: "jei", nameEn: "JEI", nameZh: "旧版JEI" };
    expect(getModLocalizedName(mod, "zh-CN")).toBe(FIXTURE_ZH_CN_MODS.modNames.jei);
  });

  it("prefers Step 2 direct source nameZh over Step 4 en catalog entry for zh-CN", () => {
    expect(
      getModLocalizedName(
        { modId: "precedence-test", nameEn: "Raw EN", nameZh: "原始中文" },
        "zh-CN",
      ),
    ).toBe("原始中文");
  });

  it("uses Step 4 en catalog entry before raw nameEn when zh-CN Steps 1-2 are missing", () => {
    expect(
      getModLocalizedName({ modId: "precedence-test", nameEn: "Raw EN", nameZh: null }, "zh-CN"),
    ).toBe("Catalog EN");
    expect(getModLocalizedName({ modId: "sodium", nameEn: "Sodium", nameZh: null }, "zh-CN")).toBe(
      "Sodium",
    );
    expect(getModLocalizedName({ modId: "lithium", nameEn: "Lithium", nameZh: "锂" }, "en")).toBe(
      "Lithium",
    );
  });

  it("falls back to another language when requested en locale is unavailable", () => {
    expect(
      getModLocalizedName({ modId: "zh-only-name", nameEn: "   ", nameZh: "旧中文名" }, "en"),
    ).toBe("仅中文名");
    expect(
      getModLocalizedName({ modId: "direct-zh-only", nameEn: "", nameZh: "直接中文名" }, "en"),
    ).toBe("直接中文名");
  });

  it("falls back to modId when every locale is empty", () => {
    expect(getModLocalizedName({ modId: "empty-mod", nameEn: "  ", nameZh: null }, "en")).toBe(
      "empty-mod",
    );
  });
});

describe("getModDisplayNames", () => {
  it("returns localized primary and distinct secondary names", () => {
    const mod = { modId: "jei", nameEn: "JEI", nameZh: "旧版JEI" };
    expect(getModDisplayNames(mod, "zh-CN")).toEqual({
      primary: FIXTURE_ZH_CN_MODS.modNames.jei,
      secondary: "JEI",
    });
    expect(getModDisplayNames(mod, "en")).toEqual({
      primary: "JEI",
      secondary: FIXTURE_ZH_CN_MODS.modNames.jei,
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

describe("getModLocalizedDescription (4-step precedence)", () => {
  it("prefers Step 1 Crowdin over Step 3 MCIM and Step 4 fallback", () => {
    expect(
      getModLocalizedDescription(
        {
          modId: "desc-both-crowdin",
          description: "Direct EN description",
          translatedDescription: "MCIM 中文简介",
        },
        "zh-CN",
      ),
    ).toBe("Crowdin 中文简介");
    expect(
      getModLocalizedDescription(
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
    expect(getModLocalizedDescription(mod, "zh-CN")).toBe("MCIM 中文简介");
    expect(getModLocalizedDescription(mod, "zh-CN", { includeMachineTranslation: false })).toBe(
      "Crowdin EN description",
    );
  });

  it("prefers Step 2 direct EN description over Step 4 zh-CN Crowdin and MCIM", () => {
    expect(
      getModLocalizedDescription(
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
      getModLocalizedDescription(
        {
          modId: "desc-zh-crowdin",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
      ),
    ).toBe("Crowdin 中文简介");
    expect(
      getModLocalizedDescription(
        {
          modId: "untranslated-mod",
          description: null,
          translatedDescription: "MCIM 中文简介",
        },
        "en",
      ),
    ).toBe("MCIM 中文简介");
    expect(
      getModLocalizedDescription(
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
    expect(getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "Crowdin 中文简介",
      translated: null,
      defaultToTranslated: false,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "always")).toEqual({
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
    expect(getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "Crowdin EN description",
      translated: "MCIM 中文简介",
      defaultToTranslated: false,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "always")).toEqual({
      original: "Crowdin EN description",
      translated: "MCIM 中文简介",
      defaultToTranslated: true,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "off")).toEqual({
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
    expect(getModDescriptionDisplay(mod, "zh-CN", "hover")).toEqual({
      original: "MCIM 中文简介",
      translated: "MCIM 中文简介",
      defaultToTranslated: true,
    });
    expect(getModDescriptionDisplay(mod, "zh-CN", "off")).toBeNull();
  });

  it("resolves en descriptions through Steps 1 -> 2 -> 4 (Crowdin zh-CN, then MCIM)", () => {
    expect(
      getModDescriptionDisplay(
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
      getModDescriptionDisplay(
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
      getModDescriptionDisplay(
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
      getModDescriptionDisplay(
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
      getModDescriptionDisplay(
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
      getModDescriptionDisplay(
        { modId: "lithium", description: null, translatedDescription: null },
        "zh-CN",
        "hover",
      ),
    ).toBeNull();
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
