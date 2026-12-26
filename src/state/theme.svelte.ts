import type { ThemeMode } from "../domain/appearance.js";
import { applyResolvedTheme } from "./documentEffects.js";
import { persistTheme, readStoredTheme, THEME_STORAGE_KEY } from "./storage.js";

export function createThemeController() {
  let theme = $state<ThemeMode>("auto");

  function initTheme(): () => void {
    if (typeof window === "undefined") return () => {};
    const initial = readStoredTheme();
    theme = initial;
    applyResolvedTheme(initial);

    const media = window.matchMedia("(prefers-color-scheme: dark)");
    const onMediaChange = () => {
      if (theme === "auto") {
        applyResolvedTheme("auto");
      }
    };
    const onStorage = (event: StorageEvent) => {
      if (event.key !== THEME_STORAGE_KEY) return;
      const next = readStoredTheme();
      theme = next;
      applyResolvedTheme(next);
    };
    media.addEventListener("change", onMediaChange);
    window.addEventListener("storage", onStorage);
    return () => {
      media.removeEventListener("change", onMediaChange);
      window.removeEventListener("storage", onStorage);
    };
  }

  function setTheme(next: ThemeMode): void {
    theme = next;
    persistTheme(next);
    applyResolvedTheme(next);
  }

  function cycleTheme(): void {
    const order: ThemeMode[] = ["auto", "light", "dark"];
    const next = order[(order.indexOf(theme) + 1) % order.length];
    setTheme(next);
  }

  return {
    get theme() {
      return theme;
    },
    initTheme,
    setTheme,
    cycleTheme,
  };
}
