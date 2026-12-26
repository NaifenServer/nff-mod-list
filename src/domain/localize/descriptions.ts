import { translateModDescription } from "../../i18n/dynamic.js";
import type { ModItem } from "../catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "../locale.js";
import type { TranslatedDescMode } from "../userSettings.js";
import { fallbackLocalesFor, nonEmpty } from "./support.js";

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
