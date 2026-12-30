import type { PublishedCatalog } from "../../domain/catalogSchema.js";
import type { Locale } from "../../domain/locale.js";
import { getModLocalizedDescription } from "../../domain/localize/descriptions.js";
import { getModLocalizedName, getServerDisplayName } from "../../domain/localize/names.js";
import { translateCategory } from "../../i18n/messages.js";
import { hasCjk } from "../defaults/script.js";

/**
 * Checks whether any active-locale rendered catalog field contains CJK text so
 * non-`zh-CN` sessions only fetch the Tier-2 CJK webfont when actually needed.
 */
export function catalogNeedsCjkFont(catalog: PublishedCatalog | null, locale: Locale): boolean {
  for (const server of catalog?.servers ?? []) {
    if (hasCjk(getServerDisplayName(server, locale))) {
      return true;
    }
    for (const mod of server.mods) {
      if (hasCjk(getModLocalizedName(mod, locale))) {
        return true;
      }
      const description = getModLocalizedDescription(mod, locale);
      if (description && hasCjk(description)) {
        return true;
      }
      for (const category of mod.categories) {
        if (hasCjk(translateCategory(category, locale))) {
          return true;
        }
      }
    }
  }
  return false;
}
