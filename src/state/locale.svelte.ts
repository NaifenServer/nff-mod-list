import type { ServerCatalog } from "../domain/catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "../domain/locale.js";
import { resolveInitialLocale } from "../i18n/locale.js";
import { applyLocaleDocument } from "./documentEffects.js";
import { persistLocale, readStoredLocale } from "./storage.js";

export function createLocaleController() {
  let locale = $state<Locale>(DEFAULT_LOCALE);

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

  return {
    get locale() {
      return locale;
    },
    initLocale,
    setLocale,
  };
}
