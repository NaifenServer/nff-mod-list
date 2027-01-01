import { t } from "../i18n/messages.js";
import type { ModItem } from "./catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "./locale.js";
import { getModSearchFallbacks } from "./localize/catalog.js";

export function getBestModLink(
  mod: ModItem,
  locale: Locale = DEFAULT_LOCALE,
): {
  label: string;
  url: string;
  direct: boolean;
} {
  if (mod.links.modrinth) {
    return { label: "Modrinth", url: mod.links.modrinth, direct: true };
  }
  if (mod.links.curseforge) {
    return { label: "CurseForge", url: mod.links.curseforge, direct: true };
  }
  if (mod.links.mcmod) {
    return { label: t(locale, "platform.mcmod"), url: mod.links.mcmod, direct: true };
  }
  return { label: "Modrinth", url: getModSearchFallbacks(mod).modrinth, direct: false };
}
