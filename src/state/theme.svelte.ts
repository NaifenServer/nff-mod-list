import { isDarkOnlyView, type PageView, type ThemeMode } from "../domain/appearance.js";
import { applyResolvedTheme } from "./documentEffects.js";
import { persistTheme, readStoredTheme, THEME_STORAGE_KEY } from "./storage.js";

export function createThemeController(options: { getView?: () => PageView } = {}) {
  const getView = options.getView ?? (() => "list" as PageView);
  let theme = $state<ThemeMode>("auto");

  function syncDocumentTheme(view: PageView = getView()): void {
    applyResolvedTheme(theme, view);
  }

  function initTheme(): () => void {
    if (typeof window === "undefined") return () => {};
    const initial = readStoredTheme();
    theme = initial;
    applyResolvedTheme(initial, getView());

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      if (theme === "auto") {
        applyResolvedTheme("auto", getView());
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = readStoredTheme();
      theme = next;
      applyResolvedTheme(next, getView());
    };
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }

  function setTheme(next: ThemeMode): void {
    if (isDarkOnlyView(getView()) && next !== "dark") return;
    theme = next;
    persistTheme(next);
    applyResolvedTheme(next, getView());
  }

  function cycleTheme(): void {
    if (isDarkOnlyView(getView())) return;
    const order: ThemeMode[] = ["auto", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  }

  return {
    get theme() {
      return theme;
    },
    initTheme,
    syncDocumentTheme,
    setTheme,
    cycleTheme,
  };
}
