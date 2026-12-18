import { describe, expect, it } from "vitest";
import {
  DEFAULT_USER_PREFERENCES,
  parseStoredUserPreferences,
  UserPreferencesSchema,
} from "../../src/domain/schema.js";

describe("UserPreferencesSchema and parseStoredUserPreferences", () => {
  it("returns default preferences for null, empty, or corrupt JSON", () => {
    expect(parseStoredUserPreferences(null)).toEqual(DEFAULT_USER_PREFERENCES);
    expect(parseStoredUserPreferences("")).toEqual(DEFAULT_USER_PREFERENCES);
    expect(parseStoredUserPreferences("{broken json")).toEqual(DEFAULT_USER_PREFERENCES);
    expect(parseStoredUserPreferences("[]")).toEqual(DEFAULT_USER_PREFERENCES);
  });

  it("fills missing fields with defaults for partial stored objects", () => {
    const parsed = parseStoredUserPreferences(
      JSON.stringify({
        listDensity: "compact",
        showModIcons: false,
        platformLinksVisibility: "always",
      }),
    );
    expect(parsed).toEqual({
      ...DEFAULT_USER_PREFERENCES,
      listDensity: "compact",
      showModIcons: false,
      platformLinksVisibility: "always",
    });
  });

  it("falls back to defaults when an enum field has an invalid value", () => {
    expect(parseStoredUserPreferences(JSON.stringify({ listDensity: "ultra-tiny" }))).toEqual(
      DEFAULT_USER_PREFERENCES,
    );
    expect(UserPreferencesSchema.safeParse({ motionMode: "turbo" }).success).toBe(false);
  });
});
