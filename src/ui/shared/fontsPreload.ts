import type { PublishedCatalog } from "../../domain/catalogSchema.js";
import { collectLatinFontSample } from "./fontsSample.js";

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
