import { DEFAULT_LOCALE, type Locale } from "../domain/locale.js";
import { MESSAGES } from "./messages.js";

type DynamicSection = "servers" | "modNames" | "modDescriptions";

function lookupDynamic(locale: Locale, section: DynamicSection, id: string): string | null {
  const map = MESSAGES[locale][section];
  const value = map[id];
  return typeof value === "string" && value.trim().length > 0 ? value : null;
}

export function translateServerName(
  serverId: string,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  return lookupDynamic(locale, "servers", serverId);
}

export function translateModName(modId: string, locale: Locale = DEFAULT_LOCALE): string | null {
  return lookupDynamic(locale, "modNames", modId);
}

export function translateModDescription(
  modId: string,
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  return lookupDynamic(locale, "modDescriptions", modId);
}
