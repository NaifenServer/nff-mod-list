import { describe, expect, it } from "vitest";
import { PAGE_VIEW_IDS } from "../../../src/domain/appearance.js";
import { type Locale, SUPPORTED_LOCALES } from "../../../src/domain/locale.js";
import {
  DEFAULT_USER_SETTINGS,
  DescriptionLinesSchema,
  ListDensitySchema,
  MotionModeSchema,
  PlatformLinksVisibilitySchema,
  TranslatedDescModeSchema,
} from "../../../src/domain/userSettings.js";
import { t } from "../../../src/i18n/messages.js";
import {
  applyModDisplaySelectValue,
  DESCRIPTION_LINE_OPTIONS,
  getModDisplayControls,
  isModDisplayControlDisabled,
  isShowSearchFallbacksDisabled,
  isThemeModeDisabled,
  LANGUAGE_OPTIONS,
  LIST_DENSITY_OPTIONS,
  MOD_DISPLAY_CONTROLS,
  MOD_DISPLAY_GROUPS,
  MOTION_MODE_OPTIONS,
  type ModDisplayControl,
  nextModDisplaySelectValue,
  nextSettingsChoiceValue,
  nextViewId,
  PAGE_VIEWS,
  PLATFORM_LINKS_VISIBILITY_OPTIONS,
  resolveDescriptionLinesLabel,
  resolveKeyboardShortcutsLabel,
  resolveLanguageLabel,
  resolveListDensityLabel,
  resolveModDisplayControlDescription,
  resolveModDisplayControlLabel,
  resolveModDisplayGroupHeading,
  resolveModDisplaySelectValueLabel,
  resolveMotionModeLabel,
  resolveOnOffLabel,
  resolvePlatformLinksVisibilityLabel,
  resolveSettingsChoiceLabel,
  resolveSettingsNavItems,
  resolveSettingsSectionLabel,
  resolveSettingsShortcuts,
  resolveTranslatedDescHelpLabel,
  resolveTranslatedDescLabel,
  resolveViewDescription,
  resolveViewLabel,
  SETTINGS_SECTION_IDS,
  SETTINGS_SECTIONS,
  SETTINGS_SHORTCUT_SECTIONS,
  type SettingsChoice,
  type SettingsSectionId,
  TRANSLATED_DESC_OPTIONS,
  toggleModDisplayControl,
} from "../../../src/ui/shared/settingsCatalog.js";
import {
  deleteUnitShortcutLabel,
  paletteShortcutLabel,
  SHORTCUT_KEY_LABELS,
  undoRedoShortcutLabel,
} from "../../../src/ui/shared/shortcutLabels.js";

const LOCALES = SUPPORTED_LOCALES;

function controlById(id: string): ModDisplayControl {
  const control = MOD_DISPLAY_CONTROLS.find((entry) => entry.id === id);
  if (!control) throw new Error(`Missing Mod display control: ${id}`);
  return control;
}

function settingsWith(overrides: Partial<typeof DEFAULT_USER_SETTINGS>) {
  return { ...DEFAULT_USER_SETTINGS, ...overrides };
}

describe("Settings Catalog sections and Views", () => {
  it("owns section identifiers and resolves localized navigation metadata", () => {
    const expectedIds: SettingsSectionId[] = [
      "general",
      "appearance",
      "display",
      "companion",
      "shortcuts",
    ];
    expect(SETTINGS_SECTION_IDS).toEqual(expectedIds);
    expect(SETTINGS_SECTIONS.map((section) => section.id)).toEqual(expectedIds);

    for (const locale of LOCALES) {
      const navItems = resolveSettingsNavItems(locale);
      expect(navItems.map((item) => item.id)).toEqual(expectedIds);
      for (const section of SETTINGS_SECTIONS) {
        const navItem = navItems.find((item) => item.id === section.id);
        expect(navItem?.keywords).toBe(section.keywords);
        expect(resolveSettingsSectionLabel(locale, section.id)).toBe(t(locale, section.labelKey));
        expect(navItem?.label).toBe(t(locale, section.labelKey));
        expect(resolveSettingsSectionLabel(locale, section.id)).toBe(
          `${locale}:${section.labelKey}`,
        );
      }
    }
    expect(resolveSettingsSectionLabel("en", "display")).not.toBe(
      resolveSettingsSectionLabel("zh-CN", "display"),
    );
  });

  it("keeps View metadata aligned with PageView ids and localizes both labels and descriptions", () => {
    expect(PAGE_VIEWS.map((option) => option.id)).toEqual(PAGE_VIEW_IDS);
    expect(PAGE_VIEWS).toEqual([
      { id: "list", labelKey: "view.listLabel", descKey: "view.listDesc" },
      { id: "table", labelKey: "view.tableLabel", descKey: "view.tableDesc" },
      { id: "minecraft", labelKey: "view.minecraftLabel", descKey: "view.minecraftDesc" },
    ]);

    for (const locale of LOCALES) {
      for (const option of PAGE_VIEWS) {
        expect(resolveViewLabel(locale, option.id)).toBe(t(locale, option.labelKey));
        expect(resolveViewLabel(locale, option.id)).toBe(`${locale}:${option.labelKey}`);
        expect(resolveViewDescription(locale, option.id)).toBe(t(locale, option.descKey));
        expect(resolveViewDescription(locale, option.id)).toBe(`${locale}:${option.descKey}`);
      }
    }
    expect(resolveViewLabel("en", "table")).not.toBe(resolveViewLabel("zh-CN", "table"));

    expect(nextViewId("list")).toBe("table");
    expect(nextViewId("table")).toBe("minecraft");
    expect(nextViewId("minecraft")).toBe("list");
  });
});

describe("Settings Catalog option tables", () => {
  function expectOptionTableParity<T extends string>(table: {
    schema: readonly T[];
    options: readonly SettingsChoice<T>[];
    resolve: (locale: Locale, value: T) => string;
  }): void {
    expect(table.options.map((option) => option.value).sort()).toEqual([...table.schema].sort());
    expect(new Set(table.options.map((option) => option.value)).size).toBe(table.options.length);
    expect(new Set(table.options.map((option) => option.labelKey)).size).toBe(table.options.length);

    for (const locale of LOCALES) {
      for (const option of table.options) {
        expect(resolveSettingsChoiceLabel(locale, option)).toBe(t(locale, option.labelKey));
        expect(table.resolve(locale, option.value)).toBe(t(locale, option.labelKey));
        expect(table.resolve(locale, option.value)).toBe(`${locale}:${option.labelKey}`);
      }
    }
  }

  it("has option parity with UserSettings schemas and unique labels", () => {
    expectOptionTableParity({
      schema: MotionModeSchema.options,
      options: MOTION_MODE_OPTIONS,
      resolve: resolveMotionModeLabel,
    });
    expectOptionTableParity({
      schema: DescriptionLinesSchema.options,
      options: DESCRIPTION_LINE_OPTIONS,
      resolve: resolveDescriptionLinesLabel,
    });
    expectOptionTableParity({
      schema: TranslatedDescModeSchema.options,
      options: TRANSLATED_DESC_OPTIONS,
      resolve: resolveTranslatedDescLabel,
    });
    expectOptionTableParity({
      schema: PlatformLinksVisibilitySchema.options,
      options: PLATFORM_LINKS_VISIBILITY_OPTIONS,
      resolve: resolvePlatformLinksVisibilityLabel,
    });
    expectOptionTableParity({
      schema: ListDensitySchema.options,
      options: LIST_DENSITY_OPTIONS,
      resolve: resolveListDensityLabel,
    });
  });

  it("owns language options and localized language labels", () => {
    expect(LANGUAGE_OPTIONS.map((option) => option.value)).toEqual(["zh-CN", "en"]);
    expect(LANGUAGE_OPTIONS.map((option) => option.value).sort()).toEqual(
      [...SUPPORTED_LOCALES].sort(),
    );
    for (const locale of LOCALES) {
      for (const option of LANGUAGE_OPTIONS) {
        expect(resolveLanguageLabel(locale, option.value)).toBe(t(locale, option.labelKey));
        expect(resolveLanguageLabel(locale, option.value)).toBe(`${locale}:${option.labelKey}`);
      }
    }
    expect(nextSettingsChoiceValue(LANGUAGE_OPTIONS, "en")).toBe("zh-CN");
    expect(nextSettingsChoiceValue(LANGUAGE_OPTIONS, "zh-CN")).toBe("en");
    expect(resolveKeyboardShortcutsLabel("en")).toBe("en:settings.shortcuts");
    expect(resolveKeyboardShortcutsLabel("zh-CN")).toBe("zh-CN:settings.shortcuts");
    expect(resolveOnOffLabel("en", true)).toBe("en:minecraft.optOn");
    expect(resolveOnOffLabel("zh-CN", false)).toBe("zh-CN:minecraft.optOff");
    expect(resolveTranslatedDescHelpLabel("en", "hover")).toBe(
      "en:settings.translatedDescHoverHelp",
    );
    expect(resolveTranslatedDescHelpLabel("zh-CN", "always")).toBe(
      "zh-CN:settings.translatedDescHelp",
    );
  });

  it("advances each option table in its canonical order", () => {
    expect(nextSettingsChoiceValue(MOTION_MODE_OPTIONS, "system")).toBe("standard");
    expect(nextSettingsChoiceValue(MOTION_MODE_OPTIONS, "standard")).toBe("reduce");
    expect(nextSettingsChoiceValue(MOTION_MODE_OPTIONS, "reduce")).toBe("system");
    expect(nextSettingsChoiceValue(DESCRIPTION_LINE_OPTIONS, "2-lines")).toBe("1-line");
    expect(nextSettingsChoiceValue(DESCRIPTION_LINE_OPTIONS, "hidden")).toBe("2-lines");
    expect(nextSettingsChoiceValue(TRANSLATED_DESC_OPTIONS, "off")).toBe("always");
    expect(nextSettingsChoiceValue(PLATFORM_LINKS_VISIBILITY_OPTIONS, "hidden")).toBe("always");
    expect(nextSettingsChoiceValue(LIST_DENSITY_OPTIONS, "compact")).toBe("comfortable");
  });
});

describe("Settings Catalog Mod display controls", () => {
  const expectedIds = [
    "listDensity",
    "showModIcons",
    "showSecondaryName",
    "showMissingZhBadge",
    "descriptionLines",
    "translatedDesc",
    "showVersion",
    "showSideBadges",
    "showCategories",
    "showFilenames",
    "platformLinksVisibility",
    "showSearchFallbacks",
  ];

  it("covers every Mod display setting once with group parity", () => {
    expect(MOD_DISPLAY_CONTROLS.map((control) => control.id)).toEqual(expectedIds);
    expect(new Set(MOD_DISPLAY_CONTROLS.map((control) => control.id)).size).toBe(
      expectedIds.length,
    );
    for (const control of MOD_DISPLAY_CONTROLS) {
      expect(control.setting).toBe(control.id);
      expect(control.id in DEFAULT_USER_SETTINGS).toBe(true);
    }

    expect(MOD_DISPLAY_GROUPS.map((group) => group.id)).toEqual(["naming", "elements", "links"]);
    expect(getModDisplayControls()).toBe(MOD_DISPLAY_CONTROLS);
    for (const group of MOD_DISPLAY_GROUPS) {
      const controls = getModDisplayControls(group.id);
      expect(controls.length).toBeGreaterThan(0);
      expect(controls.map((control) => control.id)).toEqual(
        MOD_DISPLAY_CONTROLS.filter((control) => control.group === group.id).map(
          (control) => control.id,
        ),
      );
      for (const locale of LOCALES) {
        expect(resolveModDisplayGroupHeading(locale, group.id)).toBe(t(locale, group.headingKey));
        expect(resolveModDisplayGroupHeading(locale, group.id)).toBe(
          `${locale}:${group.headingKey}`,
        );
      }
    }

    expect(getModDisplayControls("naming").map((control) => control.id)).toEqual([
      "showSecondaryName",
      "showMissingZhBadge",
      "descriptionLines",
      "translatedDesc",
    ]);
    expect(getModDisplayControls("elements").map((control) => control.id)).toEqual([
      "listDensity",
      "showModIcons",
      "showVersion",
      "showSideBadges",
      "showCategories",
      "showFilenames",
    ]);
    expect(getModDisplayControls("links").map((control) => control.id)).toEqual([
      "platformLinksVisibility",
      "showSearchFallbacks",
    ]);
  });

  it("shares option tables between select descriptors and option exports", () => {
    const expectedOptions: Record<string, readonly unknown[]> = {
      listDensity: LIST_DENSITY_OPTIONS,
      descriptionLines: DESCRIPTION_LINE_OPTIONS,
      translatedDesc: TRANSLATED_DESC_OPTIONS,
      platformLinksVisibility: PLATFORM_LINKS_VISIBILITY_OPTIONS,
    };
    const selectControls = MOD_DISPLAY_CONTROLS.filter((control) => control.kind === "select");
    expect(selectControls.map((control) => control.id)).toEqual([
      "listDensity",
      "descriptionLines",
      "translatedDesc",
      "platformLinksVisibility",
    ]);
    for (const control of selectControls) {
      expect(control.options).toBe(expectedOptions[control.id]);
    }
  });

  it("resolves every control label and dependent description in both locales", () => {
    for (const locale of LOCALES) {
      for (const control of MOD_DISPLAY_CONTROLS) {
        expect(resolveModDisplayControlLabel(locale, control)).toBe(t(locale, control.labelKey));
        expect(resolveModDisplayControlLabel(locale, control)).toBe(
          `${locale}:${control.labelKey}`,
        );
        expect(resolveModDisplayControlDescription(locale, control, DEFAULT_USER_SETTINGS)).toBe(
          control.descriptionKey
            ? t(
                locale,
                typeof control.descriptionKey === "function"
                  ? control.descriptionKey(DEFAULT_USER_SETTINGS)
                  : control.descriptionKey,
              )
            : undefined,
        );
      }
    }

    const translatedDesc = controlById("translatedDesc");
    expect(
      resolveModDisplayControlDescription(
        "en",
        translatedDesc,
        settingsWith({ translatedDesc: "hover" }),
      ),
    ).toBe("en:settings.translatedDescHoverHelp");
    expect(
      resolveModDisplayControlDescription(
        "zh-CN",
        translatedDesc,
        settingsWith({ translatedDesc: "always" }),
      ),
    ).toBe("zh-CN:settings.translatedDescHelp");
    expect(
      resolveModDisplayControlDescription(
        "en",
        controlById("showSearchFallbacks"),
        DEFAULT_USER_SETTINGS,
      ),
    ).toBe("en:settings.showSearchFallbacksHelp");
    expect(
      resolveModDisplayControlDescription("en", controlById("showModIcons"), DEFAULT_USER_SETTINGS),
    ).toBeUndefined();
  });

  it("applies toggle and select updates through catalog helpers", () => {
    const settings = settingsWith({ showModIcons: true, descriptionLines: "2-lines" });
    const iconControl = controlById("showModIcons");
    if (iconControl.kind !== "toggle") throw new Error("Expected toggle control");
    expect(toggleModDisplayControl(iconControl, settings)).toEqual({ showModIcons: false });
    expect(toggleModDisplayControl(iconControl, settingsWith({ showModIcons: false }))).toEqual({
      showModIcons: true,
    });

    const descControl = controlById("descriptionLines");
    if (descControl.kind !== "select") throw new Error("Expected select control");
    expect(nextModDisplaySelectValue(descControl, settings)).toBe("1-line");
    expect(resolveModDisplaySelectValueLabel("en", descControl, settings)).toBe(
      "en:settings.descTwoLines",
    );
    expect(
      resolveModDisplaySelectValueLabel(
        "en",
        descControl,
        settingsWith({ descriptionLines: "1-line" }),
      ),
    ).toBe("en:settings.descOneLine");
    expect(applyModDisplaySelectValue(descControl, "hidden")).toEqual({
      descriptionLines: "hidden",
    });
    expect(resolveOnOffLabel("en", false)).toBe("en:minecraft.optOff");
  });

  it("disables search fallbacks only while platform links are hidden", () => {
    expect(isShowSearchFallbacksDisabled(settingsWith({ platformLinksVisibility: "hidden" }))).toBe(
      true,
    );
    expect(isShowSearchFallbacksDisabled(settingsWith({ platformLinksVisibility: "hover" }))).toBe(
      false,
    );
    expect(isShowSearchFallbacksDisabled(settingsWith({ platformLinksVisibility: "always" }))).toBe(
      false,
    );

    const fallbackControl = controlById("showSearchFallbacks");
    const otherControl = controlById("showModIcons");
    expect(
      isModDisplayControlDisabled(
        fallbackControl,
        settingsWith({ platformLinksVisibility: "hidden" }),
      ),
    ).toBe(true);
    expect(
      isModDisplayControlDisabled(
        fallbackControl,
        settingsWith({ platformLinksVisibility: "always" }),
      ),
    ).toBe(false);
    expect(
      isModDisplayControlDisabled(
        otherControl,
        settingsWith({ platformLinksVisibility: "hidden" }),
      ),
    ).toBe(false);
  });

  it("disables non-dark themes only in dark-only Views", () => {
    expect(isThemeModeDisabled("minecraft", "auto")).toBe(true);
    expect(isThemeModeDisabled("minecraft", "light")).toBe(true);
    expect(isThemeModeDisabled("minecraft", "dark")).toBe(false);
    for (const view of ["list", "table"] as const) {
      expect(isThemeModeDisabled(view, "auto")).toBe(false);
      expect(isThemeModeDisabled(view, "light")).toBe(false);
      expect(isThemeModeDisabled(view, "dark")).toBe(false);
    }
  });
});

describe("Settings Catalog shortcut reference", () => {
  it("owns the full global and Command Palette shortcut rows", () => {
    expect(SETTINGS_SHORTCUT_SECTIONS.map((section) => section.id)).toEqual(["global", "palette"]);
    expect(SETTINGS_SHORTCUT_SECTIONS.map((section) => section.titleKey)).toEqual([
      "settings.subKeybindingsGlobal",
      "settings.subKeybindingsPalette",
    ]);
    expect(SETTINGS_SHORTCUT_SECTIONS[0].rows.map((row) => row.id)).toEqual([
      "palette",
      "search",
      "escape",
    ]);
    expect(SETTINGS_SHORTCUT_SECTIONS[1].rows.map((row) => row.id)).toEqual([
      "hintColon",
      "tabFill",
      "arrows",
      "enter",
      "deleteUnit",
      "undoRedo",
    ]);
    expect(
      SETTINGS_SHORTCUT_SECTIONS.flatMap((section) => section.rows).map((row) => row.labelKey),
    ).toEqual([
      "settings.shortcutPalette",
      "settings.shortcutSearch",
      "settings.shortcutEsc",
      "settings.shortcutHintColon",
      "settings.shortcutTabFill",
      "settings.shortcutArrows",
      "settings.shortcutEnter",
      "settings.shortcutDeleteUnit",
      "settings.shortcutUndoRedo",
    ]);
  });

  it("resolves labels with t and key caps with shortcutLabels helpers for both locales and platforms", () => {
    for (const locale of LOCALES) {
      for (const isMac of [false, true]) {
        expect(resolveSettingsShortcuts(locale, isMac)).toEqual([
          {
            id: "global",
            title: `${locale}:settings.subKeybindingsGlobal`,
            rows: [
              {
                id: "palette",
                label: `${locale}:settings.shortcutPalette`,
                keyLabel: paletteShortcutLabel(isMac),
              },
              {
                id: "search",
                label: `${locale}:settings.shortcutSearch`,
                keyLabel: "/",
              },
              {
                id: "escape",
                label: `${locale}:settings.shortcutEsc`,
                keyLabel: SHORTCUT_KEY_LABELS.escape,
              },
            ],
          },
          {
            id: "palette",
            title: `${locale}:settings.subKeybindingsPalette`,
            rows: [
              {
                id: "hintColon",
                label: `${locale}:settings.shortcutHintColon`,
                keyLabel: ":",
              },
              {
                id: "tabFill",
                label: `${locale}:settings.shortcutTabFill`,
                keyLabel: SHORTCUT_KEY_LABELS.tab,
              },
              {
                id: "arrows",
                label: `${locale}:settings.shortcutArrows`,
                keyLabel: `${SHORTCUT_KEY_LABELS.navigate.join(" / ")}`,
              },
              {
                id: "enter",
                label: `${locale}:settings.shortcutEnter`,
                keyLabel: SHORTCUT_KEY_LABELS.enter,
              },
              {
                id: "deleteUnit",
                label: `${locale}:settings.shortcutDeleteUnit`,
                keyLabel: deleteUnitShortcutLabel(isMac),
              },
              {
                id: "undoRedo",
                label: `${locale}:settings.shortcutUndoRedo`,
                keyLabel: undoRedoShortcutLabel(isMac),
              },
            ],
          },
        ]);
      }
    }
    expect(resolveSettingsShortcuts("en", false)[0].rows[0].keyLabel).toBe("Ctrl K");
    expect(resolveSettingsShortcuts("en", true)[0].rows[0].keyLabel).toBe("⌘K");
    expect(resolveSettingsShortcuts("en", false)[0].rows[0].label).not.toBe(
      resolveSettingsShortcuts("zh-CN", false)[0].rows[0].label,
    );
  });
});
