import { translateModName, translateServerName } from "../../i18n/dynamic.js";
import type { ModItem, ServerCatalog } from "../catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "../locale.js";
import { fallbackLocalesFor, nonEmpty } from "./support.js";

function resolveModNameInLocale(
  mod: Pick<ModItem, "modId" | "nameEn" | "nameZh">,
  locale: Locale,
): string | null {
  // 1. Crowdin Locale Catalog
  const localeName = translateModName(mod.modId, locale);
  if (localeName) return localeName;

  // 2. Directly fetched sources (CurseForge / Modrinth / MCMOD / JAR)
  if (locale === "en") return nonEmpty(mod.nameEn);
  if (locale === "zh-CN") return nonEmpty(mod.nameZh);

  // 3. MCIM source (does not provide mod names)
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

export function hasModLocalizedZhName(mod: Pick<ModItem, "modId" | "nameZh">): boolean {
  return Boolean(translateModName(mod.modId, "zh-CN") ?? nonEmpty(mod.nameZh));
}
