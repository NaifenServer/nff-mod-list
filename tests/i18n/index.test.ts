import { describe, expect, it } from "vitest";
import {
  CANONICAL_CATEGORY_KEYS,
  ModLocaleCatalogSchema,
  ServerLocaleCatalogSchema,
  SIDE_FACET_ORDER,
  SideRequirementSchema,
  SUPPORTED_LOCALES,
  type ThemeMode,
  UiLocaleCatalogSchema,
} from "../../src/domain/schema.js";
import {
  DEFAULT_LOCALE,
  detectBrowserLocale,
  MESSAGES,
  resolveInitialLocale,
  resolveLocale,
  t,
  tp,
  translateCategory,
  translateModDescription,
  translateModName,
  translateServerName,
  translateSideDetail,
  translateSideRequirement,
  translateSideTag,
  translateTheme,
} from "../../src/i18n/index.js";
import enMods from "../../src/i18n/locales/en/mods.json" with { type: "json" };
import enServers from "../../src/i18n/locales/en/servers.json" with { type: "json" };
import enUi from "../../src/i18n/locales/en/ui.json" with { type: "json" };
import zhCNMods from "../../src/i18n/locales/zh-CN/mods.json" with { type: "json" };
import zhCNServers from "../../src/i18n/locales/zh-CN/servers.json" with { type: "json" };
import zhCNUi from "../../src/i18n/locales/zh-CN/ui.json" with { type: "json" };

function extractPlaceholders(template: string): string[] {
  const matches = template.match(/\{([a-zA-Z0-9_]+)\}/g) ?? [];
  return [...new Set(matches)].sort();
}

function flattenLocaleMessages(obj: Record<string, Record<string, string>>): Map<string, string> {
  const entries = new Map<string, string>();
  for (const [section, group] of Object.entries(obj)) {
    for (const [key, value] of Object.entries(group)) {
      entries.set(`${section}.${key}`, value);
    }
  }
  return entries;
}

describe("i18n locale catalogs", () => {
  it("keeps identical keys and {placeholders} between en and zh-CN UI catalogs", () => {
    const enMap = flattenLocaleMessages(enUi);

    for (const locale of SUPPORTED_LOCALES) {
      const targetMap = flattenLocaleMessages(locale === "en" ? enUi : zhCNUi);
      expect([...targetMap.keys()].sort()).toEqual([...enMap.keys()].sort());

      for (const [key, enValue] of enMap.entries()) {
        const targetValue = targetMap.get(key);
        expect(targetValue, `missing ${locale}:${key}`).toBeDefined();
        expect(
          extractPlaceholders(targetValue ?? ""),
          `placeholder mismatch on ${locale}:${key}`,
        ).toEqual(extractPlaceholders(enValue));
      }
    }
  });

  it("covers all canonical categories, sides, and theme modes in every locale", () => {
    const themes: ThemeMode[] = ["auto", "light", "dark"];

    for (const locale of SUPPORTED_LOCALES) {
      for (const category of CANONICAL_CATEGORY_KEYS) {
        expect(MESSAGES[locale].category[category]).toBeTruthy();
      }
      for (const tag of SIDE_FACET_ORDER) {
        expect(translateSideTag(tag, locale)).toBeTruthy();
      }
      for (const side of SideRequirementSchema.options) {
        expect(translateSideRequirement(side, locale)).toBeTruthy();
      }
      for (const theme of themes) {
        expect(translateTheme(theme, locale)).toBeTruthy();
      }
    }
    expect(translateTheme("auto", "en")).toBe("Follow system");
    expect(translateTheme("auto", "zh-CN")).toBe("跟随系统");
  });
});

describe("localized server and mod catalogs", () => {
  it("validates UI locale catalog shapes", () => {
    expect(UiLocaleCatalogSchema.parse(enUi)).toBeDefined();
    expect(UiLocaleCatalogSchema.parse(zhCNUi)).toBeDefined();
    expect(UiLocaleCatalogSchema.safeParse({ app: { title: 1 } }).success).toBe(false);
  });

  it("validates dynamic server and mod locale catalog shapes", () => {
    expect(ServerLocaleCatalogSchema.parse(enServers)).toBeDefined();
    expect(ServerLocaleCatalogSchema.parse(zhCNServers)).toBeDefined();
    expect(ModLocaleCatalogSchema.parse(enMods)).toBeDefined();
    expect(ModLocaleCatalogSchema.parse(zhCNMods)).toBeDefined();

    expect(
      ModLocaleCatalogSchema.safeParse({ modNames: { bad: 1 }, modDescriptions: {} }).success,
    ).toBe(false);
    expect(ServerLocaleCatalogSchema.safeParse({ servers: [] }).success).toBe(false);
  });

  it("ships seeded server names for both locales", () => {
    const serverNames: Record<string, string> = {
      "HI_NeoJournarutics_1.8_Modify": "HI NeoJournarutics 1.8",
      NCraft: "NCraft",
      RLC: "RLCraft",
      "ISG1.3": "ISG 1.3",
      Thaumaturge: "Thaumaturge",
    };

    for (const [id, name] of Object.entries(serverNames)) {
      expect(translateServerName(id, "en")).toBe(name);
      expect(translateServerName(id, "zh-CN")).toBe(name);
    }
  });

  it("ships seeded zh-CN mod names and descriptions", () => {
    const modNames: Record<string, string> = {
      jei: "JEI物品管理器",
      torchmaster: "火炬大师",
      createcobblestone: "机械动力：圆石生成器",
      extremesoundmuffler: "极简音效消音器",
      webdisplays: "网页显示屏（REMASTER）",
    };
    const modDescriptions: Record<string, string> = {
      jei: "经典物品与合成配方查询工具，支持R/U快捷键查看合成与用途。",
      torchmaster: "添加超级火把与恐惧灯，在指定半径内阻止自然刷怪以保护建筑安全。",
      createcobblestone: "通过机械动力应力高效产出圆石与石材的专用方块，减少传统刷石机卡顿。",
      extremesoundmuffler: "可按音效类型或区域锚点选择性静音或降低游戏内吵闹的机器与生物声音。",
      webdisplays: "在游戏内建造可交互的网页浏览器大屏幕，支持多人同步浏览视频与网页。",
    };

    for (const [id, name] of Object.entries(modNames)) {
      expect(translateModName(id, "zh-CN")).toBe(name);
      expect(translateModName(id, "en")).toBeNull();
    }
    for (const [id, description] of Object.entries(modDescriptions)) {
      expect(translateModDescription(id, "zh-CN")).toBe(description);
      expect(translateModDescription(id, "en")).toBeNull();
    }
  });

  it("returns null for missing exact lookup entries without fallback", () => {
    expect(translateServerName("missing", "en")).toBeNull();
    expect(translateServerName("missing", "zh-CN")).toBeNull();
    expect(translateServerName("toString", "en")).toBeNull();
    expect(translateModName("missing", "en")).toBeNull();
    expect(translateModName("missing", "zh-CN")).toBeNull();
    expect(translateModDescription("missing", "en")).toBeNull();
    expect(translateModDescription("missing", "zh-CN")).toBeNull();
  });
});

describe("locale detection and formatting", () => {
  it("resolves browser languages with zh-CN match and en fallback", () => {
    expect(DEFAULT_LOCALE).toBe("en");
    expect(resolveLocale("zh-CN")).toBe("zh-CN");
    expect(resolveLocale("zh-Hans-CN")).toBe("zh-CN");
    expect(resolveLocale("zh")).toBe("zh-CN");
    expect(resolveLocale("en-US")).toBe("en");
    expect(resolveLocale("fr-FR")).toBeNull();

    expect(detectBrowserLocale(["fr-FR", "zh-Hans"], "fr-FR")).toBe("zh-CN");
    expect(detectBrowserLocale(["fr-FR", "ja-JP"], "ja-JP")).toBe("en");
    expect(detectBrowserLocale(undefined, undefined)).toBe("en");

    expect(resolveInitialLocale({ stored: "en", languages: ["zh-CN"], language: "zh-CN" })).toBe(
      "en",
    );
    expect(
      resolveInitialLocale({ stored: null, languages: ["zh-CN", "en"], language: "zh-CN" }),
    ).toBe("zh-CN");
    expect(resolveInitialLocale({ stored: "invalid", languages: ["de-DE"], language: "de" })).toBe(
      "en",
    );
  });

  it("interpolates placeholders and pluralizes counts", () => {
    expect(t("en", "app.loadFailed", { error: "HTTP 500" })).toBe("Failed to load: HTTP 500");
    expect(t("zh-CN", "app.loadFailed", { error: "HTTP 500" })).toBe("加载失败：HTTP 500");

    expect(tp("en", "header.singleSummary", 1)).toBe("1 mod");
    expect(tp("en", "header.singleSummary", 2)).toBe("2 mods");
    expect(tp("en", "header.singleSummary", 0)).toBe("0 mods");
    expect(tp("zh-CN", "header.singleSummary", 2)).toBe("共2个模组");
  });

  it("translates canonical keys, platform slugs, legacy Chinese categories, and custom values", () => {
    expect(translateCategory("technology", "en")).toBe("Technology");
    expect(translateCategory("technology", "zh-CN")).toBe("科技");
    expect(translateCategory("technology-energy", "en")).toBe("Technology");
    expect(translateCategory("科技", "en")).toBe("Technology");
    expect(translateCategory("科技", "zh-CN")).toBe("科技");
    expect(translateCategory("Custom Override", "en")).toBe("Custom Override");
  });

  it("translates both English base and legacy Chinese sideDetail strings", () => {
    expect(translateSideDetail("Manual override", "zh-CN")).toBe("手动覆写");
    expect(translateSideDetail("人工覆写", "en")).toBe("Manual override");
    expect(translateSideDetail("Inferred from JAR metadata", "zh-CN")).toBe("JAR元数据推断");
    expect(translateSideDetail("JAR元数据推断", "en")).toBe("Inferred from JAR metadata");
    expect(translateSideDetail("Side unverified", "en")).toBe("Unknown");
    expect(translateSideDetail("Side unverified", "zh-CN")).toBe("未知端侧");
    expect(translateSideDetail("待确认端侧", "en")).toBe("Unknown");
    expect(translateSideDetail("Unknown", "zh-CN")).toBe("未知端侧");
    expect(translateSideDetail("Paper plugin: server-only", "zh-CN")).toBe("Paper插件：仅服务端");
    expect(translateSideDetail("Paper 插件：仅服务端运行", "en")).toBe("Paper plugin: server-only");
    expect(translateSideDetail("Modrinth: client=required, server=required", "zh-CN")).toBe(
      "Modrinth: client=required, server=required",
    );
  });
});
