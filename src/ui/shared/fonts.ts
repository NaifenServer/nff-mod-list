import {
  getModLocalizedDescription,
  getModLocalizedName,
  getServerDisplayName,
} from "../../domain/localize.js";
import { type PublishedCatalog, SUPPORTED_LOCALES } from "../../domain/schema.js";

export const FONTS_READY_CLASS = "fonts-ready";

const REMOTE_FONT_SPECS = [
  '400 12px "Inter"',
  '500 12px "Inter"',
  '600 12px "Inter"',
  '400 12px "JetBrains Mono"',
  '500 12px "JetBrains Mono"',
  '600 12px "JetBrains Mono"',
] as const;

export interface FontFaceLike {
  readonly status: string;
}

export interface FontLinkLike {
  readonly sheet: unknown;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

export interface FontDocumentLike {
  readonly documentElement: {
    readonly classList: {
      add(token: string): void;
      contains(token: string): boolean;
    };
  };
  readonly fonts?: {
    load(font: string, text?: string): Promise<readonly FontFaceLike[]>;
  };
  querySelector(selectors: string): FontLinkLike | null;
}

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

function waitForRemoteFontStylesheet(doc: FontDocumentLike): Promise<boolean> {
  const link = doc.querySelector("link[data-remote-fonts]");
  if (!link || link.sheet != null) {
    return Promise.resolve(true);
  }
  return new Promise<boolean>((resolve) => {
    const cleanup = () => {
      link.removeEventListener("load", onLoad);
      link.removeEventListener("error", onError);
    };
    const onLoad = () => {
      cleanup();
      resolve(true);
    };
    const onError = () => {
      cleanup();
      resolve(false);
    };
    link.addEventListener("load", onLoad);
    link.addEventListener("error", onError);
  });
}

/**
 * Preloads remote Inter and JetBrains Mono subsets before adding `.fonts-ready`
 * on `<html>`, preventing mid-scroll subset fetches and Firefox FOIT flicker.
 */
export async function preloadRemoteFonts(
  catalog: PublishedCatalog | null,
  doc: FontDocumentLike | null = typeof document === "undefined"
    ? null
    : (document as unknown as FontDocumentLike),
): Promise<boolean> {
  if (!doc?.fonts || typeof doc.fonts.load !== "function") {
    return false;
  }
  if (doc.documentElement.classList.contains(FONTS_READY_CLASS)) {
    return true;
  }

  try {
    const stylesheetReady = await waitForRemoteFontStylesheet(doc);
    if (!stylesheetReady) {
      return false;
    }

    const sample = collectLatinFontSample(catalog);
    const loadedGroups = await Promise.all(
      REMOTE_FONT_SPECS.map((spec) => doc.fonts?.load(spec, sample) ?? Promise.resolve([])),
    );
    const allLoaded = loadedGroups.every(
      (faces) => faces.length > 0 && faces.every((face) => face.status === "loaded"),
    );
    if (!allLoaded) {
      return false;
    }

    doc.documentElement.classList.add(FONTS_READY_CLASS);
    return true;
  } catch {
    return false;
  }
}
