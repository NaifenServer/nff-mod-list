import { resolveQueryField } from "../../domain/query/aliases.js";
import { findFirstColonIndex, findQuerySections } from "../../domain/query/sections.js";
import { FACET_VALUE_PATTERN, QUERY_KEY_PATTERN } from "./grammar.js";
import { findSectionByKind } from "./text.js";

const SINGLE_SERVER_GROUP_RE = new RegExp(
  `\\(\\s*(${QUERY_KEY_PATTERN}[:：]${FACET_VALUE_PATTERN})\\s*\\)`,
  "g",
);

export function ensureSpaceAroundOperators(text: string): string {
  let out = "";
  let inQuote = false;
  let i = 0;
  while (i < text.length) {
    const ch = text[i];
    if (inQuote) {
      out += ch;
      if (ch === "\\" && i + 1 < text.length) {
        out += text[i + 1];
        i += 2;
        continue;
      }
      if (ch === '"') inQuote = false;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inQuote = true;
      out += ch;
      i += 1;
      continue;
    }
    const rest = text.slice(i);
    const gluedOp = /^(AND|OR|NOT)(?=$|[\s():："'*])/i.exec(rest);
    if (gluedOp && out.length > 0 && /["*)]$/.test(out)) {
      out += ` ${gluedOp[1].toUpperCase()}`;
      i += gluedOp[1].length;
      continue;
    }
    out += ch;
    i += 1;
  }
  return out;
}

export function cleanupEmptyWrappers(
  input: string,
  caret: number,
): { nextInput: string; caret: number } {
  let out = input;
  let c = caret;

  const trimDanglingInsideFilter = (): void => {
    const fSec = findSectionByKind(out, "filters");
    if (!fSec) return;
    let inner = out.slice(fSec.contentStart, fSec.contentEnd);
    const cleanedInner = inner
      .replace(/\(\s*\)/g, "")
      .replace(/\(\s*(?:AND|OR)\s+/gi, "(")
      .replace(/\s+(?:AND|OR)\s*\)/gi, ")")
      .replace(/^\s*(?:AND|OR)\s+/i, "")
      .replace(/\s+(?:AND|OR)\s*$/i, "");
    if (cleanedInner !== inner) {
      const diff = inner.length - cleanedInner.length;
      out = `${out.slice(0, fSec.contentStart)}${cleanedInner}${out.slice(fSec.contentEnd)}`;
      if (c > fSec.contentEnd) c -= diff;
      else if (c > fSec.contentStart + cleanedInner.length) {
        c = fSec.contentStart + cleanedInner.length;
      }
      inner = cleanedInner;
    }

    // Unwrap redundant single-clause Server parentheses: `((Server:"A"))` -> `(Server:"A")`.
    SINGLE_SERVER_GROUP_RE.lastIndex = 0;
    let match = SINGLE_SERVER_GROUP_RE.exec(inner);
    while (match !== null) {
      const keyPart = match[1].slice(0, findFirstColonIndex(match[1]));
      if (resolveQueryField(keyPart) === "server") {
        const absStart = fSec.contentStart + match.index;
        const absEnd = absStart + match[0].length;
        const unwrapped = match[1];
        out = `${out.slice(0, absStart)}${unwrapped}${out.slice(absEnd)}`;
        const removed = match[0].length - unwrapped.length;
        if (c >= absEnd) c -= removed;
        else if (c > absStart) c = Math.min(c - 1, absStart + unwrapped.length);
        break;
      }
      match = SINGLE_SERVER_GROUP_RE.exec(inner);
    }
  };

  trimDanglingInsideFilter();

  // Collapse empty section wrappers (`Filters:()`, `Sorts:()`, `筛选:()`, `排序:()`).
  const sections = findQuerySections(out);
  for (let i = sections.length - 1; i >= 0; i -= 1) {
    const span = sections[i];
    if (!span.closed) continue;
    const inner = out.slice(span.contentStart, span.contentEnd).trim();
    if (inner !== "") continue;

    const other = findQuerySections(out).find((s) => s.start !== span.start);
    if (other) {
      let cutStart = span.start;
      let cutEnd = span.end;
      const afterJoin = /^\s+AND\s+/i.exec(out.slice(cutEnd));
      const beforeJoin = /\s+AND\s+$/i.exec(out.slice(0, cutStart));
      if (afterJoin) cutEnd += afterJoin[0].length;
      else if (beforeJoin) cutStart -= beforeJoin[0].length;
      out = (out.slice(0, cutStart) + out.slice(cutEnd)).trim();
      const remaining = findSectionByKind(out, other.kind);
      c = remaining ? remaining.contentEnd : out.length;
    } else {
      out = "";
      c = 0;
    }
  }

  return { nextInput: out, caret: Math.max(0, Math.min(c, out.length)) };
}
