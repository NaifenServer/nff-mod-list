import { isPageView, type PageView, type ThemeMode } from "../domain/appearance.js";
import type { Locale } from "../domain/locale.js";
import {
  DEFAULT_USER_SETTINGS,
  parseStoredUserSettings,
  type UserSettings,
} from "../domain/userSettings.js";
import { LOCALE_STORAGE_KEY } from "../i18n/locale.js";

export const THEME_STORAGE_KEY = "nff-theme";
export const VIEW_STORAGE_KEY = "nff-view";
export const LEGACY_VIEW_STORAGE_KEY = "nff-layout";
export const SETTINGS_STORAGE_KEY = "nff-settings";
export const LEGACY_PREFS_STORAGE_KEY = "nff-prefs";

export function readStoredTheme(): ThemeMode {
  if (typeof window === "undefined") return "auto";
  try {
    const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : "auto";
  } catch {
    return "auto";
  }
}

export function persistTheme(mode: ThemeMode): void {
  if (typeof window === "undefined") return;
  try {
    if (mode === "auto") {
      window.localStorage.removeItem(THEME_STORAGE_KEY);
    } else {
      window.localStorage.setItem(THEME_STORAGE_KEY, mode);
    }
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}

export function readStoredView(): PageView | null {
  if (typeof window === "undefined") return null;
  try {
    const saved = window.localStorage.getItem(VIEW_STORAGE_KEY);
    return saved && isPageView(saved) ? saved : null;
  } catch {
    return null;
  }
}

export function removeLegacyViewStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(LEGACY_VIEW_STORAGE_KEY);
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}

export function persistView(view: PageView): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(VIEW_STORAGE_KEY, view);
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}

export function readStoredSettings(): UserSettings {
  try {
    let saved = window.localStorage.getItem(SETTINGS_STORAGE_KEY);
    if (saved === null) {
      const legacy = window.localStorage.getItem(LEGACY_PREFS_STORAGE_KEY);
      if (legacy !== null) {
        saved = legacy;
        try {
          window.localStorage.setItem(SETTINGS_STORAGE_KEY, legacy);
          window.localStorage.removeItem(LEGACY_PREFS_STORAGE_KEY);
        } catch {
          // Keep the migrated value even when storage writes are blocked.
        }
      }
    }
    return parseStoredUserSettings(saved);
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export function persistSettings(settings: UserSettings): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}

export function clearPreferencesStorage(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(SETTINGS_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_PREFS_STORAGE_KEY);
    window.localStorage.removeItem(VIEW_STORAGE_KEY);
    window.localStorage.removeItem(LEGACY_VIEW_STORAGE_KEY);
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}

export function readStoredLocale(): string | null {
  if (typeof window === "undefined") return null;
  try {
    return window.localStorage.getItem(LOCALE_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function persistLocale(locale: Locale): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCALE_STORAGE_KEY, locale);
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}
