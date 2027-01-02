import { describe, expect, it } from "vitest";
import type { ThemeMode } from "../../src/domain/appearance.js";
import { SideRequirementSchema } from "../../src/domain/shared/catalogSchema.js";
import { CANONICAL_CATEGORY_KEYS } from "../../src/domain/shared/categories.js";
import { DEFAULT_LOCALE, SUPPORTED_LOCALES } from "../../src/i18n/locale.js";
import {
  getModLocalizedDescription,
  getModLocalizedName,
  getServerDisplayName,
} from "../../src/i18n/catalog.js";
import { SIDE_FACET_ORDER } from "../../src/domain/shared/side.js";
import { detectBrowserLocale, resolveInitialLocale, resolveLocale } from "../../src/i18n/locale.js";
import {
  t,
  tp,
  translateCategory,
  translateSideRequirement,
  translateSideTag,
  translateTheme,
} from "../../src/i18n/messages.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_EN_UI,
  FIXTURE_ZH_CN_MODS,
  FIXTURE_ZH_CN_SERVERS,
  FIXTURE_ZH_CN_UI,
} from "../fixtures/i18nCatalogs.js";

const UI_CATALOGS = {
  en: FIXTURE_EN_UI,
  "zh-CN": FIXTURE_ZH_CN_UI,
} as const;

describe("locale detection and resolution", () => {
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
});

describe("i18n catalog lookups and formatting", () => {
  it("interpolates placeholders from each locale fixture", () => {
    expect(t("en", "app.loadFailed", { error: "HTTP 500" })).toBe(
      FIXTURE_EN_UI.app.loadFailed.replace("{error}", "HTTP 500"),
    );
    expect(t("zh-CN", "app.loadFailed", { error: "HTTP 500" })).toBe(
      FIXTURE_ZH_CN_UI.app.loadFailed.replace("{error}", "HTTP 500"),
    );
    expect(t("en", "app.title")).toBe(FIXTURE_EN_UI.app.title);
    expect(t("zh-CN", "app.title")).toBe(FIXTURE_ZH_CN_UI.app.title);
  });

  it("selects plural forms and interpolates count", () => {
    expect(tp("en", "header.singleSummary", 1)).toBe(
      FIXTURE_EN_UI.header.singleSummary_one.replace("{count}", "1"),
    );
    expect(tp("en", "header.singleSummary", 2)).toBe(
      FIXTURE_EN_UI.header.singleSummary_other.replace("{count}", "2"),
    );
    expect(tp("en", "header.singleSummary", 0)).toBe(
      FIXTURE_EN_UI.header.singleSummary_other.replace("{count}", "0"),
    );
    expect(tp("zh-CN", "header.singleSummary", 1)).toBe(
      FIXTURE_ZH_CN_UI.header.singleSummary_other.replace("{count}", "1"),
    );
    expect(tp("zh-CN", "header.singleSummary", 2)).toBe(
      FIXTURE_ZH_CN_UI.header.singleSummary_other.replace("{count}", "2"),
    );
  });

  it("covers canonical categories, side facets, requirements, and themes in every locale", () => {
    const themes: ThemeMode[] = ["auto", "light", "dark"];

    for (const locale of SUPPORTED_LOCALES) {
      const ui = UI_CATALOGS[locale];
      for (const category of CANONICAL_CATEGORY_KEYS) {
        expect(translateCategory(category, locale)).toBe(ui.category[category]);
      }
      for (const tag of SIDE_FACET_ORDER) {
        expect(translateSideTag(tag, locale)).toBe(ui.side[tag]);
      }
      for (const side of SideRequirementSchema.options) {
        expect(translateSideRequirement(side, locale)).toBe(ui.sideRequirement[side]);
      }
      for (const theme of themes) {
        expect(translateTheme(theme, locale)).toBe(ui.theme[theme]);
      }
    }
  });

  it("translates category slugs and passes through custom categories", () => {
    expect(translateCategory("technology", "en")).toBe(FIXTURE_EN_UI.category.technology);
    expect(translateCategory("technology", "zh-CN")).toBe(FIXTURE_ZH_CN_UI.category.technology);
    expect(translateCategory("technology-energy", "en")).toBe(FIXTURE_EN_UI.category.technology);
    expect(translateCategory("technology-energy", "zh-CN")).toBe(
      FIXTURE_ZH_CN_UI.category.technology,
    );
    expect(translateCategory("Custom Override", "en")).toBe("Custom Override");
  });

  it("looks up server names by exact id per locale", () => {
    for (const id of ["RLC", "ISG1.3"] as const) {
      expect(getServerDisplayName({ id, name: "Fallback" }, "en")).toBe(
        FIXTURE_EN_SERVERS.servers[id],
      );
      expect(getServerDisplayName({ id, name: "Fallback" }, "zh-CN")).toBe(
        FIXTURE_ZH_CN_SERVERS.servers[id],
      );
    }
  });

  it("looks up zh-CN mod names and descriptions and leaves en empty", () => {
    for (const [id, name] of Object.entries(FIXTURE_ZH_CN_MODS.modNames)) {
      expect(getModLocalizedName({ modId: id, nameEn: "En Name", nameZh: null }, "zh-CN")).toBe(
        name,
      );
      expect(getModLocalizedName({ modId: id, nameEn: "En Name", nameZh: null }, "en")).toBe(
        "En Name",
      );
    }
    for (const [id, description] of Object.entries(FIXTURE_ZH_CN_MODS.modDescriptions)) {
      expect(
        getModLocalizedDescription(
          { modId: id, description: null, translatedDescription: null },
          "zh-CN",
        ),
      ).toBe(description);
      expect(
        getModLocalizedDescription(
          { modId: id, description: "En description", translatedDescription: null },
          "en",
        ),
      ).toBe("En description");
    }
  });

  it("falls back cleanly for missing and prototype-key lookup entries", () => {
    expect(getServerDisplayName({ id: "missing", name: "Fallback" }, "en")).toBe("Fallback");
    expect(getServerDisplayName({ id: "missing", name: "Fallback" }, "zh-CN")).toBe("Fallback");
    expect(getServerDisplayName({ id: "toString", name: "Fallback" }, "en")).toBe("Fallback");
    expect(getModLocalizedName({ modId: "missing", nameEn: "En", nameZh: null }, "en")).toBe("En");
    expect(getModLocalizedName({ modId: "missing", nameEn: "En", nameZh: null }, "zh-CN")).toBe(
      "En",
    );
    expect(
      getModLocalizedDescription(
        { modId: "missing", description: null, translatedDescription: null },
        "en",
      ),
    ).toBeNull();
    expect(
      getModLocalizedDescription(
        { modId: "missing", description: null, translatedDescription: null },
        "zh-CN",
      ),
    ).toBeNull();
  });
});
