import { classifyScript } from "./script.js";

const CLOSING_PUNCT_RE = /^[。、，！？；：」』）］】》〉.,!?;:)\]]+$/u;
const OPENING_PUNCT_RE = /^[「『（［【《〈([]+$/u;
const ASCII_WORD_RE = /^[A-Za-z0-9._+-]+$/;

interface SegmenterLike {
  segment(input: string): Iterable<{ segment: string }>;
}

let cachedSegmenter: SegmenterLike | null | undefined;

function getZhSegmenter(): SegmenterLike | null {
  if (cachedSegmenter !== undefined) return cachedSegmenter;
  const intlAny = Intl as typeof Intl & {
    Segmenter?: new (locale: string, options: { granularity: "word" }) => SegmenterLike;
  };
  if (typeof intlAny.Segmenter === "function") {
    cachedSegmenter = new intlAny.Segmenter("zh-CN", { granularity: "word" });
  } else {
    cachedSegmenter = null;
  }
  return cachedSegmenter;
}

function preventLatinOrphan(text: string): string {
  const match = /^(.*\S)\s+(\S+)\s+(\S+)$/s.exec(text);
  if (!match) return text;
  const [, head, prev, last] = match;
  if (!head || !prev || !last) return text;
  if (prev.length + last.length <= 24) {
    return `${head} ${prev}\u00A0${last}`;
  }
  return text;
}

function mergeKinsokuSegments(rawSegments: readonly string[]): string[] {
  const merged: string[] = [];
  let pendingPrefix = "";

  for (const seg of rawSegments) {
    if (!seg) continue;

    if (OPENING_PUNCT_RE.test(seg)) {
      pendingPrefix += seg;
      continue;
    }

    const token = pendingPrefix + seg;
    pendingPrefix = "";

    const prev = merged[merged.length - 1];
    if (prev !== undefined) {
      if (CLOSING_PUNCT_RE.test(seg)) {
        merged[merged.length - 1] = prev + token;
        continue;
      }
      if (/^\s+$/.test(seg)) {
        merged[merged.length - 1] = prev + token;
        continue;
      }
      if (ASCII_WORD_RE.test(prev.trimEnd()) && ASCII_WORD_RE.test(token) && !/\s$/.test(prev)) {
        merged[merged.length - 1] = prev + token;
        continue;
      }
    }

    merged.push(token);
  }

  if (pendingPrefix) {
    if (merged.length > 0) {
      merged[merged.length - 1] = `${merged[merged.length - 1]}${pendingPrefix}`;
    } else {
      merged.push(pendingPrefix);
    }
  }

  return merged;
}

/**
 * Segments CJK and mixed text at natural phrase boundaries suitable for `<wbr>`
 * joining with kinsoku punctuation attachment, and applies orphan prevention
 * to pure Latin body paragraphs.
 */
export function segmentBilingualParts(text: string, mode: "heading" | "body"): string[] {
  if (!text) return [];
  const script = classifyScript(text);

  if (script === "latin") {
    return [mode === "body" ? preventLatinOrphan(text) : text];
  }

  const segmenter = getZhSegmenter();
  if (!segmenter) {
    return [text];
  }

  const raw: string[] = [];
  for (const part of segmenter.segment(text)) {
    raw.push(part.segment);
  }

  const merged = mergeKinsokuSegments(raw);
  return merged.length > 0 ? merged : [text];
}
