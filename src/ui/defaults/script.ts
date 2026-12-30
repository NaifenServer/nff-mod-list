import type { Locale } from "../../domain/locale.js";

const CJK_CHAR_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;
const LATIN_CHAR_RE = /\p{Script=Latin}/u;

export type ScriptKind = "latin" | "cjk" | "mixed";

export interface ScriptRun {
  script: "latin" | "cjk";
  start: number;
  end: number;
  text: string;
}

export function hasCjk(text: string): boolean {
  return CJK_CHAR_RE.test(text);
}

export function classifyScript(text: string): ScriptKind {
  const cjk = CJK_CHAR_RE.test(text);
  const latin = LATIN_CHAR_RE.test(text);
  if (cjk && latin) return "mixed";
  if (cjk) return "cjk";
  return "latin";
}

export function resolvePartLang(text: string, uiLocale: Locale): "en" | "zh-CN" | undefined {
  const script = classifyScript(text);
  if (script === "latin" && uiLocale !== "en") return "en";
  if (script === "cjk" && uiLocale === "en") return "zh-CN";
  return undefined;
}

/**
 * Splits a string into contiguous Latin and CJK runs so underline ink-carving
 * and layout logic can branch per script within mixed-language lines.
 */
export function splitScriptRuns(text: string): ScriptRun[] {
  if (!text) return [];
  const runs: ScriptRun[] = [];
  let currentScript: "latin" | "cjk" | null = null;
  let runStart = 0;
  let offset = 0;

  for (const ch of text) {
    const chScript: "latin" | "cjk" | null = CJK_CHAR_RE.test(ch)
      ? "cjk"
      : LATIN_CHAR_RE.test(ch)
        ? "latin"
        : null;

    if (chScript !== null) {
      if (currentScript === null) {
        currentScript = chScript;
      } else if (chScript !== currentScript) {
        runs.push({
          script: currentScript,
          start: runStart,
          end: offset,
          text: text.slice(runStart, offset),
        });
        runStart = offset;
        currentScript = chScript;
      }
    }

    offset += ch.length;
  }

  const finalScript = currentScript ?? "latin";
  runs.push({
    script: finalScript,
    start: runStart,
    end: text.length,
    text: text.slice(runStart),
  });

  return runs;
}
