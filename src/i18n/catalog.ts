import { MESSAGES } from "./messages.js";
import type { ModItem, SearchFallbacks, ServerCatalog } from "../domain/shared/catalogSchema.js";
import { DEFAULT_LOCALE, type Locale, SUPPORTED_LOCALES } from "./locale.js";
import { buildSearchFallbacks } from "../domain/shared/searchFallbacks.js";
import type { TranslatedDescMode } from "../domain/userSettings.js";

export interface CatalogLookup {
  serverName(serverId: string, locale: Locale): string | null;
  modName(modId: string, locale: Locale): string | null;
  modDescription(modId: string, locale: Locale): string | null;
}

export interface ModDescriptionDisplay {
  original: string;
  translated: string | null;
  defaultToTranslated: boolean;
}

type ServerNameTarget = Pick<ServerCatalog, "id" | "name">;
type ModNameTarget = Pick<ModItem, "modId" | "nameEn" | "nameZh">;
type ModDescriptionTarget = Pick<ModItem, "modId" | "description" | "translatedDescription">;
type ModSearchFallbackTarget = Pick<ModItem, "modId" | "nameEn" | "nameZh" | "kind">;

interface DescriptionCandidate {
  text: string;
  isMachineTranslated: boolean;
}

export interface CatalogLocalizer {
  getServerDisplayName(server: ServerNameTarget, locale?: Locale): string;
  getModLocalizedName(mod: ModNameTarget, locale?: Locale): string;
  getModDisplayNames(
    mod: ModNameTarget,
    locale?: Locale,
  ): { primary: string; secondary: string | null };
  hasModLocalizedZhName(mod: Pick<ModItem, "modId" | "nameZh">): boolean;
  getModLocalizedDescription(
    mod: ModDescriptionTarget,
    locale?: Locale,
    options?: { includeMachineTranslation?: boolean },
  ): string | null;
  getModDescriptionDisplay(
    mod: ModDescriptionTarget,
    locale?: Locale,
    mode?: TranslatedDescMode,
  ): ModDescriptionDisplay | null;
  getModSearchFallbacks(mod: ModSearchFallbackTarget): SearchFallbacks;
}

function nonEmpty(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value : null;
}

function fallbackLocalesFor(requested: Locale): Locale[] {
  return requested === DEFAULT_LOCALE
    ? SUPPORTED_LOCALES.filter((locale) => locale !== requested)
    : [
        DEFAULT_LOCALE,
        ...SUPPORTED_LOCALES.filter((locale) => locale !== requested && locale !== DEFAULT_LOCALE),
      ];
}

export function createCatalogLocalizer(lookup: CatalogLookup): CatalogLocalizer {
  function resolveModNameInLocale(mod: ModNameTarget, locale: Locale): string | null {
    // 1. Crowdin Locale Catalog
    const localeName = nonEmpty(lookup.modName(mod.modId, locale));
    if (localeName) return localeName;

    // 2. Directly fetched sources (CurseForge / Modrinth / MCMOD / JAR)
    if (locale === "en") return nonEmpty(mod.nameEn);
    if (locale === "zh-CN") return nonEmpty(mod.nameZh);

    // 3. MCIM source (does not provide mod names)
    return null;
  }

  function getServerDisplayName(server: ServerNameTarget, locale: Locale = DEFAULT_LOCALE): string {
    return (
      nonEmpty(lookup.serverName(server.id, locale)) ??
      nonEmpty(lookup.serverName(server.id, DEFAULT_LOCALE)) ??
      server.name ??
      server.id
    );
  }

  function getModLocalizedName(mod: ModNameTarget, locale: Locale = DEFAULT_LOCALE): string {
    const direct = resolveModNameInLocale(mod, locale);
    if (direct) return direct;

    // 4. Fallback locale (en first, then any other supported locale)
    for (const fallbackLocale of fallbackLocalesFor(locale)) {
      const fallback = resolveModNameInLocale(mod, fallbackLocale);
      if (fallback) return fallback;
    }

    return mod.modId;
  }

  function getModDisplayNames(
    mod: ModNameTarget,
    locale: Locale = DEFAULT_LOCALE,
  ): { primary: string; secondary: string | null } {
    const primary = getModLocalizedName(mod, locale);
    const otherLocale: Locale = locale === "zh-CN" ? "en" : "zh-CN";
    const secondary = getModLocalizedName(mod, otherLocale);
    return { primary, secondary: secondary !== primary ? secondary : null };
  }

  function hasModLocalizedZhName(mod: Pick<ModItem, "modId" | "nameZh">): boolean {
    return Boolean(nonEmpty(lookup.modName(mod.modId, "zh-CN")) ?? nonEmpty(mod.nameZh));
  }

  function resolveModDescriptionInLocale(
    mod: ModDescriptionTarget,
    locale: Locale,
    allowMcim: boolean,
  ): DescriptionCandidate | null {
    // 1. Crowdin Locale Catalog
    const localeDesc = nonEmpty(lookup.modDescription(mod.modId, locale));
    if (localeDesc) return { text: localeDesc, isMachineTranslated: false };

    // 2. Directly fetched sources (CurseForge / Modrinth / MCMOD / JAR)
    if (locale === "en") {
      const direct = nonEmpty(mod.description);
      if (direct) return { text: direct, isMachineTranslated: false };
    }

    // 3. MCIM source (zh-CN machine-translated description)
    if (allowMcim && locale === "zh-CN") {
      const mcim = nonEmpty(mod.translatedDescription);
      if (mcim) return { text: mcim, isMachineTranslated: true };
    }

    return null;
  }

  function getModLocalizedDescription(
    mod: ModDescriptionTarget,
    locale: Locale = DEFAULT_LOCALE,
    options?: { includeMachineTranslation?: boolean },
  ): string | null {
    const allowMcim = options?.includeMachineTranslation ?? true;
    const direct = resolveModDescriptionInLocale(mod, locale, allowMcim);
    if (direct) return direct.text;

    // 4. Fallback locale (en first, then any other supported locale)
    for (const fallbackLocale of fallbackLocalesFor(locale)) {
      const fallback = resolveModDescriptionInLocale(mod, fallbackLocale, allowMcim);
      if (fallback) return fallback.text;
    }

    return null;
  }

  function getModDescriptionDisplay(
    mod: ModDescriptionTarget,
    locale: Locale = DEFAULT_LOCALE,
    mode: TranslatedDescMode = "always",
  ): ModDescriptionDisplay | null {
    // Steps 1 & 2 in requested locale: Crowdin or direct source wins (no MCIM / hover toggle).
    const direct = resolveModDescriptionInLocale(mod, locale, false);
    if (direct) {
      return {
        original: direct.text,
        translated: null,
        defaultToTranslated: false,
      };
    }

    const fallbacks = fallbackLocalesFor(locale);

    // Step 3 in requested locale: MCIM translation (only when enabled).
    const mcim = mode !== "off" ? resolveModDescriptionInLocale(mod, locale, true) : null;
    if (mcim?.isMachineTranslated) {
      for (const fallbackLocale of fallbacks) {
        const fallback = resolveModDescriptionInLocale(mod, fallbackLocale, false);
        if (fallback) {
          return {
            original: fallback.text,
            translated: mcim.text,
            defaultToTranslated: mode === "always",
          };
        }
      }
      return {
        original: mcim.text,
        translated: mcim.text,
        defaultToTranslated: true,
      };
    }

    // Step 4: non-MCIM fallback in English first, then other supported locales.
    for (const fallbackLocale of fallbacks) {
      const fallback = resolveModDescriptionInLocale(mod, fallbackLocale, false);
      if (fallback) {
        return {
          original: fallback.text,
          translated: null,
          defaultToTranslated: false,
        };
      }
    }

    // Step 4 last resort: MCIM in another locale when enabled.
    if (mode !== "off") {
      for (const fallbackLocale of fallbacks) {
        const fallback = resolveModDescriptionInLocale(mod, fallbackLocale, true);
        if (fallback) {
          return {
            original: fallback.text,
            translated: fallback.text,
            defaultToTranslated: true,
          };
        }
      }
    }

    return null;
  }

  function getModSearchFallbacks(mod: ModSearchFallbackTarget): SearchFallbacks {
    return buildSearchFallbacks(
      getModLocalizedName(mod, "en"),
      getModLocalizedName(mod, "zh-CN"),
      mod.kind,
    );
  }

  return {
    getServerDisplayName,
    getModLocalizedName,
    getModDisplayNames,
    hasModLocalizedZhName,
    getModLocalizedDescription,
    getModDescriptionDisplay,
    getModSearchFallbacks,
  };
}

type DynamicSection = "servers" | "modNames" | "modDescriptions";

function lookupDynamic(locale: Locale, section: DynamicSection, id: string): string | null {
  const map = MESSAGES[locale][section];
  const value = map[id];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

const runtimeCatalogLookup: CatalogLookup = {
  serverName: (serverId, locale) => lookupDynamic(locale, "servers", serverId),
  modName: (modId, locale) => lookupDynamic(locale, "modNames", modId),
  modDescription: (modId, locale) => lookupDynamic(locale, "modDescriptions", modId),
};

export const catalogLocalizer = createCatalogLocalizer(runtimeCatalogLookup);

export const {
  getServerDisplayName,
  getModLocalizedName,
  getModDisplayNames,
  hasModLocalizedZhName,
  getModLocalizedDescription,
  getModDescriptionDisplay,
  getModSearchFallbacks,
} = catalogLocalizer;
