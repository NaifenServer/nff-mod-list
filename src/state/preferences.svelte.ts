import {
  isDarkOnlyView,
  isPageView,
  type PageView,
  resolveEffectiveTheme,
  type ThemeMode,
} from "../domain/appearance.js";
import type { ServerCatalog } from "../domain/catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "../domain/locale.js";
import { getServerDisplayName } from "../domain/localize/catalog.js";
import {
  DEFAULT_USER_SETTINGS,
  type MotionMode,
  parseStoredUserSettings,
  type UserSettings,
} from "../domain/userSettings.js";
import { LOCALE_STORAGE_KEY, resolveInitialLocale } from "../i18n/locale.js";
import { t } from "../i18n/messages.js";

const THEME_STORAGE_KEY = "nff-theme";
const VIEW_STORAGE_KEY = "nff-view";
const LEGACY_VIEW_STORAGE_KEY = "nff-layout";
const SETTINGS_STORAGE_KEY = "nff-settings";
const LEGACY_PREFS_STORAGE_KEY = "nff-prefs";

type StorageAction<T> = (storage: Storage) => T;

function withStorage<T>(action: StorageAction<T>, fallback: T): T {
  if (typeof window === "undefined") return fallback;
  try {
    return action(window.localStorage);
  } catch {
    return fallback;
  }
}

function readStorage(key: string): string | null {
  return withStorage((storage) => storage.getItem(key), null);
}

function writeStorage(key: string, value: string): void {
  withStorage((storage) => {
    storage.setItem(key, value);
  }, undefined);
}

function removeStorage(...keys: string[]): void {
  withStorage((storage) => {
    for (const key of keys) {
      storage.removeItem(key);
    }
  }, undefined);
}

function readStoredTheme(): ThemeMode {
  const saved = readStorage(THEME_STORAGE_KEY);
  return saved === "light" || saved === "dark" ? saved : "auto";
}

function persistTheme(mode: ThemeMode): void {
  if (mode === "auto") {
    removeStorage(THEME_STORAGE_KEY);
  } else {
    writeStorage(THEME_STORAGE_KEY, mode);
  }
}

function readStoredView(): PageView | null {
  const saved = readStorage(VIEW_STORAGE_KEY);
  return saved !== null && isPageView(saved) ? saved : null;
}

function persistView(view: PageView): void {
  writeStorage(VIEW_STORAGE_KEY, view);
}

function readStoredSettings(): UserSettings {
  const saved = withStorage((storage) => {
    const current = storage.getItem(SETTINGS_STORAGE_KEY);
    if (current !== null) return current;
    const legacy = storage.getItem(LEGACY_PREFS_STORAGE_KEY);
    if (legacy === null) return null;
    try {
      storage.setItem(SETTINGS_STORAGE_KEY, legacy);
      storage.removeItem(LEGACY_PREFS_STORAGE_KEY);
    } catch {
      // Keep the migrated value even when storage writes are blocked.
    }
    return legacy;
  }, null);
  return parseStoredUserSettings(saved);
}

function persistSettings(settings: UserSettings): void {
  writeStorage(SETTINGS_STORAGE_KEY, JSON.stringify(settings));
}

function readStoredLocale(): string | null {
  return readStorage(LOCALE_STORAGE_KEY);
}

function persistLocale(locale: Locale): void {
  writeStorage(LOCALE_STORAGE_KEY, locale);
}

function clearPreferenceStorage(): void {
  removeStorage(
    SETTINGS_STORAGE_KEY,
    LEGACY_PREFS_STORAGE_KEY,
    VIEW_STORAGE_KEY,
    LEGACY_VIEW_STORAGE_KEY,
    THEME_STORAGE_KEY,
  );
}

function applyDocumentTitle(locale: Locale, server: ServerCatalog | null): void {
  if (typeof document === "undefined") return;
  const appTitle = t(locale, "app.title");
  document.title = server ? `${getServerDisplayName(server, locale)} | ${appTitle}` : appTitle;
}

function applyLocaleDocument(locale: Locale, server: ServerCatalog | null): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  applyDocumentTitle(locale, server);
}

function applyResolvedTheme(mode: ThemeMode, view: PageView = "list"): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const effective = resolveEffectiveTheme(mode, view);
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = effective === "dark" || (effective === "auto" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = effective === "auto" ? "light dark" : effective;
  }
}

function applyMotionPreference(mode: MotionMode): void {
  if (typeof document === "undefined") return;
  if (mode === "system") {
    document.documentElement.removeAttribute("data-motion");
  } else {
    document.documentElement.setAttribute("data-motion", mode);
  }
}

export function createPreferencesController() {
  let view = $state<PageView>("list");
  let theme = $state<ThemeMode>("auto");
  let settings = $state<UserSettings>({ ...DEFAULT_USER_SETTINGS });
  let locale = $state<Locale>(DEFAULT_LOCALE);

  function syncDocumentTheme(viewOverride: PageView = view): void {
    applyResolvedTheme(theme, viewOverride);
  }

  function initTheme(): () => void {
    if (typeof window === "undefined") return () => {};
    const initial = readStoredTheme();
    theme = initial;
    applyResolvedTheme(initial, view);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      if (theme === "auto") {
        applyResolvedTheme("auto", view);
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = readStoredTheme();
      theme = next;
      applyResolvedTheme(next, view);
    };
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }

  function initView(): void {
    const saved = readStoredView();
    if (saved) {
      view = saved;
    }
    removeStorage(LEGACY_VIEW_STORAGE_KEY);
    syncDocumentTheme();
  }

  function setView(next: PageView): void {
    view = next;
    persistView(next);
    syncDocumentTheme();
  }

  function setTheme(next: ThemeMode): void {
    if (isDarkOnlyView(view) && next !== "dark") return;
    theme = next;
    persistTheme(next);
    syncDocumentTheme();
  }

  function cycleTheme(): void {
    if (isDarkOnlyView(view)) return;
    const order: ThemeMode[] = ["auto", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  }

  function initSettings(): void {
    if (typeof window === "undefined") return;
    settings = readStoredSettings();
    applyMotionPreference(settings.motionMode);
  }

  function updateSettings(patch: Partial<UserSettings>): void {
    const next: UserSettings = { ...settings, ...patch };
    settings = next;
    applyMotionPreference(next.motionMode);
    persistSettings(next);
  }

  function initLocale(server: ServerCatalog | null): void {
    if (typeof window === "undefined") return;
    const initial = resolveInitialLocale({
      stored: readStoredLocale(),
      languages: navigator.languages,
      language: navigator.language,
    });
    locale = initial;
    applyLocaleDocument(initial, server);
  }

  function setLocale(next: Locale, server: ServerCatalog | null): void {
    locale = next;
    persistLocale(next);
    applyLocaleDocument(next, server);
  }

  function syncDocumentTitle(nextLocale: Locale, server: ServerCatalog | null): void {
    applyDocumentTitle(nextLocale, server);
  }

  function resetSettings(): void {
    view = "list";
    theme = "auto";
    settings = { ...DEFAULT_USER_SETTINGS };
    applyMotionPreference(settings.motionMode);
    applyResolvedTheme(theme, view);
    clearPreferenceStorage();
  }

  return {
    get view() {
      return view;
    },
    get theme() {
      return theme;
    },
    get settings() {
      return settings;
    },
    get locale() {
      return locale;
    },
    initTheme,
    initView,
    initSettings,
    initLocale,
    setLocale,
    setView,
    setTheme,
    cycleTheme,
    updateSettings,
    resetSettings,
    syncDocumentTitle,
  };
}
