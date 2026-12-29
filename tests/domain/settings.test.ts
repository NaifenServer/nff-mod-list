import { describe, expect, it } from "vitest";
import {
  isDarkOnlyView,
  isPageView,
  PAGE_VIEW_IDS,
  resolveEffectiveTheme,
} from "../../src/domain/appearance.js";
import {
  DEFAULT_USER_SETTINGS,
  parseStoredUserSettings,
  UserSettingsSchema,
} from "../../src/domain/userSettings.js";

describe("UserSettingsSchema and parseStoredUserSettings", () => {
  it("returns default settings for null, empty, or corrupt JSON", () => {
    expect(parseStoredUserSettings(null)).toEqual(DEFAULT_USER_SETTINGS);
    expect(parseStoredUserSettings("")).toEqual(DEFAULT_USER_SETTINGS);
    expect(parseStoredUserSettings("{broken json")).toEqual(DEFAULT_USER_SETTINGS);
    expect(parseStoredUserSettings("[]")).toEqual(DEFAULT_USER_SETTINGS);
  });

  it("fills missing fields with defaults for partial stored objects", () => {
    const parsed = parseStoredUserSettings(
      JSON.stringify({
        listDensity: "compact",
        showModIcons: false,
        platformLinksVisibility: "always",
      }),
    );
    expect(parsed).toEqual({
      ...DEFAULT_USER_SETTINGS,
      listDensity: "compact",
      showModIcons: false,
      platformLinksVisibility: "always",
    });
  });

  it("defaults the missing zh-CN badge to off and preserves explicit values", () => {
    expect(DEFAULT_USER_SETTINGS.showMissingZhBadge).toBe(false);
    expect(parseStoredUserSettings("{}").showMissingZhBadge).toBe(false);
    expect(
      parseStoredUserSettings(JSON.stringify({ showMissingZhBadge: true })).showMissingZhBadge,
    ).toBe(true);
  });

  it("defaults translated description always mode on and preserves explicit off or always", () => {
    expect(DEFAULT_USER_SETTINGS.translatedDesc).toBe("always");
    expect(parseStoredUserSettings("{}").translatedDesc).toBe("always");
    expect(parseStoredUserSettings(JSON.stringify({ translatedDesc: "off" })).translatedDesc).toBe(
      "off",
    );
    expect(
      parseStoredUserSettings(JSON.stringify({ translatedDesc: "always" })).translatedDesc,
    ).toBe("always");
    expect(UserSettingsSchema.safeParse({ translatedDesc: "always" }).success).toBe(true);
    expect(UserSettingsSchema.safeParse({ translatedDesc: "sometimes" }).success).toBe(false);
  });

  it("falls back to defaults when an enum field has an invalid value", () => {
    expect(parseStoredUserSettings(JSON.stringify({ listDensity: "ultra-tiny" }))).toEqual(
      DEFAULT_USER_SETTINGS,
    );
    expect(UserSettingsSchema.safeParse({ motionMode: "turbo" }).success).toBe(false);
  });

  it("recognizes list, table, and minecraft page views and rejects unregistered views", () => {
    expect(PAGE_VIEW_IDS).toEqual(["list", "table", "minecraft"]);
    expect(isPageView("list")).toBe(true);
    expect(isPageView("table")).toBe(true);
    expect(isPageView("minecraft")).toBe(true);
    expect(isPageView("pixel")).toBe(false);
  });

  it("treats minecraft view as dark-mode-only and preserves mode on other views", () => {
    expect(isDarkOnlyView("list")).toBe(false);
    expect(isDarkOnlyView("table")).toBe(false);
    expect(isDarkOnlyView("minecraft")).toBe(true);

    expect(resolveEffectiveTheme("light", "list")).toBe("light");
    expect(resolveEffectiveTheme("auto", "table")).toBe("auto");
    expect(resolveEffectiveTheme("dark", "list")).toBe("dark");
    expect(resolveEffectiveTheme("light", "minecraft")).toBe("dark");
    expect(resolveEffectiveTheme("auto", "minecraft")).toBe("dark");
    expect(resolveEffectiveTheme("dark", "minecraft")).toBe("dark");
  });

  it("defaults companion settings and falls back on invalid enums", () => {
    expect(DEFAULT_USER_SETTINGS.companionEnabled).toBe(true);
    expect(DEFAULT_USER_SETTINGS.companionSkinPreset).toBe("naifen");
    expect(DEFAULT_USER_SETTINGS.companionArmModel).toBe("auto");
    expect(DEFAULT_USER_SETTINGS.companionSize).toBe("medium");
    expect(DEFAULT_USER_SETTINGS.companionBehavior).toBe("active");
    expect(DEFAULT_USER_SETTINGS.companionDraggable).toBe(true);
    expect(DEFAULT_USER_SETTINGS.companionLookAtCursor).toBe(true);
    expect(DEFAULT_USER_SETTINGS.companionScrollReact).toBe(true);
    expect(DEFAULT_USER_SETTINGS.companionShowEmotes).toBe(true);
    expect(DEFAULT_USER_SETTINGS.companionShowShadow).toBe(true);

    const parsed = parseStoredUserSettings(
      JSON.stringify({
        companionEnabled: false,
        companionSkinPreset: "alex",
        companionArmModel: "slim",
        companionSize: "large",
        companionBehavior: "calm",
        companionDraggable: false,
        companionLookAtCursor: false,
        companionScrollReact: false,
        companionShowEmotes: false,
        companionShowShadow: false,
      }),
    );
    expect(parsed.companionEnabled).toBe(false);
    expect(parsed.companionSkinPreset).toBe("alex");
    expect(parsed.companionArmModel).toBe("slim");
    expect(parsed.companionSize).toBe("large");
    expect(parsed.companionBehavior).toBe("calm");
    expect(parsed.companionDraggable).toBe(false);
    expect(parsed.companionLookAtCursor).toBe(false);
    expect(parsed.companionScrollReact).toBe(false);
    expect(parsed.companionShowEmotes).toBe(false);
    expect(parsed.companionShowShadow).toBe(false);

    expect(parseStoredUserSettings(JSON.stringify({ companionSkinPreset: "creeper" }))).toEqual(
      DEFAULT_USER_SETTINGS,
    );
    expect(parseStoredUserSettings(JSON.stringify({ companionSkinPreset: "explorer" }))).toEqual(
      DEFAULT_USER_SETTINGS,
    );
    expect(parseStoredUserSettings(JSON.stringify({ companionArmModel: "wide" }))).toEqual(
      DEFAULT_USER_SETTINGS,
    );
    expect(parseStoredUserSettings(JSON.stringify({ companionSize: "huge" }))).toEqual(
      DEFAULT_USER_SETTINGS,
    );
    expect(parseStoredUserSettings(JSON.stringify({ companionBehavior: "hyper" }))).toEqual(
      DEFAULT_USER_SETTINGS,
    );
  });
});
