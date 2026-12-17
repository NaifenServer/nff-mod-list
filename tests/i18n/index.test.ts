import { describe, expect, it } from "vitest";
import {
  CANONICAL_CATEGORY_KEYS,
  SIDE_FACET_ORDER,
  SideRequirementSchema,
  SUPPORTED_LOCALES,
  type ThemeMode,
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
  translateSideDetail,
  translateSideRequirement,
  translateSideTag,
  translateTheme,
} from "../../src/i18n/index.js";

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
  it("keeps identical keys and {placeholders} between en.json and zh-CN.json", () => {
    const enMap = flattenLocaleMessages(MESSAGES.en);

    for (const locale of SUPPORTED_LOCALES) {
      const targetMap = flattenLocaleMessages(MESSAGES[locale]);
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
    expect(translateSideDetail("Manual override", "zh-CN")).toBe("人工覆写");
    expect(translateSideDetail("人工覆写", "en")).toBe("Manual override");
    expect(translateSideDetail("Inferred from JAR metadata", "zh-CN")).toBe("JAR元数据推断");
    expect(translateSideDetail("JAR元数据推断", "en")).toBe("Inferred from JAR metadata");
    expect(translateSideDetail("Side unverified", "en")).toBe("Unknown");
    expect(translateSideDetail("Side unverified", "zh-CN")).toBe("未知端侧");
    expect(translateSideDetail("待确认端侧", "en")).toBe("Unknown");
    expect(translateSideDetail("Unknown", "zh-CN")).toBe("未知端侧");
    expect(translateSideDetail("Paper plugin: server-only", "zh-CN")).toBe(
      "Paper 插件：仅服务端运行",
    );
    expect(translateSideDetail("Paper 插件：仅服务端运行", "en")).toBe("Paper plugin: server-only");
    expect(translateSideDetail("Modrinth: client=required, server=required", "zh-CN")).toBe(
      "Modrinth: client=required, server=required",
    );
  });
});
