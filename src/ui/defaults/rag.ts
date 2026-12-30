import type { Locale } from "../../domain/locale.js";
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
export function segmentBilingualParts(
  text: string,
  _locale: Locale,
  mode: "heading" | "body",
): string[] {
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

/**
 * Knuth-Plass style dynamic programming breaker for whitespace-separated Latin
 * words. Minimizes sum of squared slack on non-final lines and heavily penalizes
 * a single-word orphan final line.
 */
export function balanceLatinWords(
  words: readonly string[],
  widths: readonly number[],
  spaceWidth: number,
  maxWidth: number,
): number[][] {
  const n = words.length;
  if (n === 0) return [];
  if (n === 1) return [[0]];

  const dp = new Array<number>(n + 1).fill(Infinity);
  const nextBreak = new Array<number>(n).fill(n);
  dp[n] = 0;

  const ORPHAN_PENALTY = maxWidth * maxWidth * 4;

  for (let i = n - 1; i >= 0; i -= 1) {
    let lineWidth = 0;
    for (let j = i; j < n; j += 1) {
      const wordWidth = widths[j] ?? 0;
      lineWidth = j === i ? wordWidth : lineWidth + spaceWidth + wordWidth;
      if (j > i && lineWidth > maxWidth) break;

      const isLast = j === n - 1;
      const slack = Math.max(0, maxWidth - lineWidth);
      let cost = isLast ? 0 : slack * slack;
      if (isLast && i === j && i > 0) {
        cost += ORPHAN_PENALTY;
      }

      const total = cost + (dp[j + 1] ?? 0);
      if (total < (dp[i] ?? Infinity)) {
        dp[i] = total;
        nextBreak[i] = j + 1;
      }
    }
  }

  const lines: number[][] = [];
  let cursor = 0;
  while (cursor < n) {
    const end = nextBreak[cursor] ?? cursor + 1;
    const indices: number[] = [];
    for (let k = cursor; k < end; k += 1) {
      indices.push(k);
    }
    lines.push(indices);
    cursor = end;
  }

  return lines;
}
