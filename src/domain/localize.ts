import {
  DEFAULT_LOCALE,
  translateModDescription,
  translateModName,
  translateServerName,
} from "../i18n/index.js";
import {
  type Locale,
  type ModItem,
  type ServerCatalog,
  SUPPORTED_LOCALES,
  type TranslatedDescMode,
} from "./schema.js";

export interface ModDescriptionDisplay {
  original: string;
  translated: string | null;
  defaultToTranslated: boolean;
}

type ModDescriptionTarget = Pick<ModItem, "modId" | "description" | "translatedDescription">;

interface DescriptionCandidate {
  text: string;
  isMachineTranslated: boolean;
}

function nonempty(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value : null;
}

function fallbackLocalesFor(requested: Locale): Locale[] {
  const ordered =
    requested === DEFAULT_LOCALE
      ? SUPPORTED_LOCALES.filter((locale) => locale !== requested)
      : [
          DEFAULT_LOCALE,
          ...SUPPORTED_LOCALES.filter(
            (locale) => locale !== requested && locale !== DEFAULT_LOCALE,
          ),
        ];
  return [...ordered];
}

function resolveModNameInLocale(
  mod: Pick<ModItem, "modId" | "nameEn" | "nameZh">,
  locale: Locale,
): string | null {
  // 1. Crowdin Locale Catalog
  const localeName = translateModName(mod.modId, locale);
  if (localeName) return localeName;

  // 2. Directly fetched sources (CurseForge / Modrinth / MCMOD / JAR)
  if (locale === "en") return nonempty(mod.nameEn);
  if (locale === "zh-CN") return nonempty(mod.nameZh);

  // 3. MCIM source (does not provide mod names)
  return null;
}

function resolveModDescriptionInLocale(
  mod: ModDescriptionTarget,
  locale: Locale,
  allowMcim: boolean,
): DescriptionCandidate | null {
  // 1. Crowdin Locale Catalog
  const localeDesc = translateModDescription(mod.modId, locale);
  if (localeDesc) return { text: localeDesc, isMachineTranslated: false };

  // 2. Directly fetched sources (CurseForge / Modrinth / MCMOD / JAR)
  if (locale === "en") {
    const direct = nonempty(mod.description);
    if (direct) return { text: direct, isMachineTranslated: false };
  }

  // 3. MCIM source (zh-CN machine-translated description)
  if (allowMcim && locale === "zh-CN") {
    const mcim = nonempty(mod.translatedDescription);
    if (mcim) return { text: mcim, isMachineTranslated: true };
  }

  return null;
}

export function getServerDisplayName(
  server: Pick<ServerCatalog, "id" | "name">,
  locale: Locale = DEFAULT_LOCALE,
): string {
  return (
    translateServerName(server.id, locale) ??
    translateServerName(server.id, DEFAULT_LOCALE) ??
    server.name ??
    server.id
  );
}

export function getModLocalizedName(
  mod: Pick<ModItem, "modId" | "nameEn" | "nameZh">,
  locale: Locale = DEFAULT_LOCALE,
): string {
  const direct = resolveModNameInLocale(mod, locale);
  if (direct) return direct;

  // 4. Fallback locale (en first, then any other supported locale)
  for (const fallbackLocale of fallbackLocalesFor(locale)) {
    const fallback = resolveModNameInLocale(mod, fallbackLocale);
    if (fallback) return fallback;
  }

  return mod.modId;
}

export function getModDisplayNames(
  mod: Pick<ModItem, "modId" | "nameEn" | "nameZh">,
  locale: Locale = DEFAULT_LOCALE,
): { primary: string; secondary: string | null } {
  const primary = getModLocalizedName(mod, locale);
  const otherLocale: Locale = locale === "zh-CN" ? "en" : "zh-CN";
  const secondary = getModLocalizedName(mod, otherLocale);
  return { primary, secondary: secondary !== primary ? secondary : null };
}

export function getModLocalizedDescription(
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

export function getModDescriptionDisplay(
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

export function hasModLocalizedZhName(mod: Pick<ModItem, "modId" | "nameZh">): boolean {
  return Boolean(translateModName(mod.modId, "zh-CN") ?? nonempty(mod.nameZh));
}
