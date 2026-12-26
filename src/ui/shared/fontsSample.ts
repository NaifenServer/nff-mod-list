import type { PublishedCatalog } from "../../domain/catalogSchema.js";
import { SUPPORTED_LOCALES } from "../../domain/locale.js";
import { getModLocalizedDescription } from "../../domain/localize/descriptions.js";
import { getModLocalizedName, getServerDisplayName } from "../../domain/localize/names.js";

function isCjkOrIgnoredCodePoint(cp: number): boolean {
  if (cp <= 0x20) return true;
  if (cp >= 0x3000 && cp <= 0x9fff) return true;
  if (cp >= 0xf900 && cp <= 0xfaff) return true;
  if (cp >= 0xff00 && cp <= 0xffef) return true;
  return cp >= 0x20000;
}

function addNonCjkChars(target: Set<string>, text: string | null | undefined): void {
  if (!text) return;
  for (const ch of text) {
    const cp = ch.codePointAt(0);
    if (cp !== undefined && !isCjkOrIgnoredCodePoint(cp)) {
      target.add(ch);
    }
  }
}

/**
 * Collects unique non-CJK characters across the catalog so remote Latin/mono
 * font subsets can be preloaded in one pass before activating those families.
 */
export function collectLatinFontSample(catalog: PublishedCatalog | null): string {
  const chars = new Set<string>(["A", "a", "0"]);
  for (const server of catalog?.servers ?? []) {
    addNonCjkChars(chars, server.name);
    for (const locale of SUPPORTED_LOCALES) {
      addNonCjkChars(chars, getServerDisplayName(server, locale));
    }
    addNonCjkChars(chars, server.loader);
    addNonCjkChars(chars, server.mcVersion);
    for (const loader of server.loaders ?? []) {
      addNonCjkChars(chars, loader.name);
    }
    for (const mod of server.mods) {
      addNonCjkChars(chars, mod.nameZh);
      addNonCjkChars(chars, mod.nameEn);
      for (const locale of SUPPORTED_LOCALES) {
        addNonCjkChars(chars, getModLocalizedName(mod, locale));
        addNonCjkChars(chars, getModLocalizedDescription(mod, locale));
      }
      addNonCjkChars(chars, mod.version);
      addNonCjkChars(chars, mod.description);
      addNonCjkChars(chars, mod.translatedDescription);
      addNonCjkChars(chars, mod.filename);
      for (const category of mod.categories) {
        addNonCjkChars(chars, category);
      }
    }
  }
  return Array.from(chars).join("");
}
