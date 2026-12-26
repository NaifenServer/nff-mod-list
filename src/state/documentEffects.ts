import type { ThemeMode } from "../domain/appearance.js";
import type { ServerCatalog } from "../domain/catalogSchema.js";
import type { Locale } from "../domain/locale.js";
import { getServerDisplayName } from "../domain/localize/names.js";
import type { MotionMode } from "../domain/userSettings.js";
import { t } from "../i18n/messages.js";

export function syncDocumentTitle(locale: Locale, server: ServerCatalog | null): void {
  if (typeof document === "undefined") return;
  const appTitle = t(locale, "app.title");
  document.title = server ? `${getServerDisplayName(server, locale)} | ${appTitle}` : appTitle;
}

export function applyLocaleDocument(locale: Locale, server: ServerCatalog | null): void {
  if (typeof document === "undefined") return;
  document.documentElement.lang = locale;
  syncDocumentTitle(locale, server);
}

export function applyResolvedTheme(mode: ThemeMode): void {
  if (typeof document === "undefined" || typeof window === "undefined") return;
  const prefersDark = window.matchMedia("(prefers-color-scheme: dark)").matches;
  const isDark = mode === "dark" || (mode === "auto" && prefersDark);
  document.documentElement.classList.toggle("dark", isDark);
  const meta = document.querySelector<HTMLMetaElement>('meta[name="color-scheme"]');
  if (meta) {
    meta.content = mode === "auto" ? "light dark" : mode;
  }
}

export function applyMotionPreference(mode: MotionMode): void {
  if (typeof document === "undefined") return;
  if (mode === "system") {
    document.documentElement.removeAttribute("data-motion");
  } else {
    document.documentElement.setAttribute("data-motion", mode);
  }
}
