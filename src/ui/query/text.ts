import { findQuerySections } from "../../domain/query/sections.js";
import { formatQuotedQueryValue } from "../../domain/query/serverScope.js";
import type { QuerySection, QuerySectionKind } from "../../domain/query/types.js";

export function clampCaret(input: string, caret: number | undefined): number {
  return Math.min(Math.max(caret ?? input.length, 0), input.length);
}

export function formatQuotedValue(value: string): string {
  return formatQuotedQueryValue(value);
}

export function unescapeQuoted(raw: string): string {
  let out = "";
  for (let i = 0; i < raw.length; i += 1) {
    if (raw[i] === "\\" && i + 1 < raw.length) {
      i += 1;
      out += raw[i];
      continue;
    }
    out += raw[i];
  }
  return out;
}

export function isInsideDoubleQuotes(input: string, caret: number): boolean {
  let inQ = false;
  const limit = Math.min(Math.max(caret, 0), input.length);
  for (let i = 0; i < limit; i += 1) {
    if (inQ && input[i] === "\\" && i + 1 < limit) {
      i += 1;
      continue;
    }
    if (input[i] === '"') inQ = !inQ;
  }
  return inQ;
}

export function findSectionByKind(input: string, kind: QuerySectionKind): QuerySection | null {
  return findQuerySections(input).find((s) => s.kind === kind) ?? null;
}

export function findActiveSection(input: string, caret: number): QuerySection | null {
  const sections = findQuerySections(input);
  return (
    [...sections].reverse().find((s) => caret >= s.contentStart && caret <= s.contentEnd) ?? null
  );
}

export function findEnclosingClosingQuote(input: string, caret: number): number {
  let i = caret;
  while (i < input.length) {
    if (input[i] === "\\" && i + 1 < input.length) {
      i += 2;
      continue;
    }
    if (input[i] === '"') return i + 1;
    i += 1;
  }
  return input.length;
}
