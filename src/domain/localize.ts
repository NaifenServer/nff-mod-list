import {
  DEFAULT_LOCALE,
  translateModDescription,
  translateModName,
  translateServerName,
} from "../i18n/index.js";
import type { Locale, ModItem, ServerCatalog } from "./schema.js";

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
  const localized = translateModName(mod.modId, locale);
  if (localized) return localized;
  const en = translateModName(mod.modId, DEFAULT_LOCALE);
  if (en) return en;
  if (locale === "zh-CN") {
    return mod.nameZh ?? mod.nameEn;
  }
  return mod.nameEn;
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
  mod: Pick<ModItem, "modId" | "description">,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  return (
    translateModDescription(mod.modId, locale) ??
    (locale !== "en" ? translateModDescription(mod.modId, DEFAULT_LOCALE) : null) ??
    mod.description
  );
}

export function hasModLocalizedZhName(mod: Pick<ModItem, "modId" | "nameZh">): boolean {
  return Boolean(translateModName(mod.modId, "zh-CN") ?? mod.nameZh);
}
