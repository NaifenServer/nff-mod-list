export const FONTS_READY_CLASS = "fonts-ready";
export const CJK_FONTS_READY_CLASS = "cjk-fonts-ready";

const LATIN_FONT_SPECS = ['400 12px "Noto Sans SC Latin"', '400 12px "JetBrains Mono"'] as const;
const LATIN_SAMPLE = "Aa0";

const CJK_FONT_SPECS = ['400 12px "Noto Sans SC"'] as const;
const CJK_SAMPLE = "中";

export interface FontFaceLike {
  readonly status: string;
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
}

const latinInFlight = new WeakMap<FontDocumentLike, Promise<boolean>>();
const cjkInFlight = new WeakMap<FontDocumentLike, Promise<boolean>>();

function defaultFontDocument(): FontDocumentLike | null {
  return typeof document === "undefined" ? null : (document as unknown as FontDocumentLike);
}

function preloadFontTier(
  doc: FontDocumentLike | null,
  readyClass: string,
  specs: readonly string[],
  sample: string,
  inFlight: WeakMap<FontDocumentLike, Promise<boolean>>,
): Promise<boolean> {
  if (!doc?.fonts || typeof doc.fonts.load !== "function") {
    return Promise.resolve(false);
  }
  if (doc.documentElement.classList.contains(readyClass)) {
    return Promise.resolve(true);
  }
  const existing = inFlight.get(doc);
  if (existing) {
    return existing;
  }

  let settled = false;
  let promise!: Promise<boolean>;
  promise = (async () => {
    try {
      const loadedGroups = await Promise.all(
        specs.map((spec) => doc.fonts?.load(spec, sample) ?? Promise.resolve([])),
      );
      const allLoaded = loadedGroups.every(
        (faces) => faces.length > 0 && faces.every((face) => face.status === "loaded"),
      );
      if (!allLoaded) {
        return false;
      }
      doc.documentElement.classList.add(readyClass);
      return true;
    } catch {
      return false;
    } finally {
      settled = true;
      if (inFlight.get(doc) === promise) {
        inFlight.delete(doc);
      }
    }
  })();

  if (!settled) {
    inFlight.set(doc, promise);
  }
  return promise;
}

/**
 * Preloads Tier-1 Latin and monospace variable fonts before adding `.fonts-ready`
 * on `<html>`, preventing mid-scroll subset fetches and Firefox FOIT flicker.
 */
export function preloadLatinFonts(
  doc: FontDocumentLike | null = defaultFontDocument(),
): Promise<boolean> {
  return preloadFontTier(doc, FONTS_READY_CLASS, LATIN_FONT_SPECS, LATIN_SAMPLE, latinInFlight);
}

/**
 * Preloads the Tier-2 CJK variable font subset before adding `.cjk-fonts-ready`
 * on `<html>`, isolated from Tier-1 readiness so either tier can fail cleanly.
 */
export function preloadCjkFonts(
  doc: FontDocumentLike | null = defaultFontDocument(),
): Promise<boolean> {
  return preloadFontTier(doc, CJK_FONTS_READY_CLASS, CJK_FONT_SPECS, CJK_SAMPLE, cjkInFlight);
}
