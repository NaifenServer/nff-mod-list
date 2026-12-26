import { resolveQuerySectionKind } from "./aliases.js";
import type { QuerySection, QuerySectionKind } from "./types.js";

export function findFirstColonIndex(raw: string): number {
  const asciiIdx = raw.indexOf(":");
  const fullWidthIdx = raw.indexOf("：");
  if (asciiIdx !== -1 && fullWidthIdx !== -1) {
    return Math.min(asciiIdx, fullWidthIdx);
  }
  return Math.max(asciiIdx, fullWidthIdx);
}

function matchSectionHeader(
  input: string,
  index: number,
): { kind: QuerySectionKind; contentStart: number } | null {
  if (index > 0 && !/[\s()&|,;]/.test(input[index - 1])) return null;
  let cursor = index;
  while (cursor < input.length && !/[\s:：()"']/.test(input[cursor])) cursor += 1;
  if (cursor === index) return null;
  const kind = resolveQuerySectionKind(input.slice(index, cursor));
  if (!kind) return null;
  while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
  if (input[cursor] !== ":" && input[cursor] !== "：") return null;
  cursor += 1;
  while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
  if (input[cursor] !== "(") return null;
  return { kind, contentStart: cursor + 1 };
}

/** Finds top-level section wrappers (`Filters:(...)`, `Sorts:(...)`, `筛选:(...)`, `排序:(...)`). */
export function findQuerySections(input: string): QuerySection[] {
  const sections: QuerySection[] = [];
  let depth = 0;
  let inDoubleQuote = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (inDoubleQuote) {
      if (ch === "\\" && i + 1 < input.length) {
        i += 2;
        continue;
      }
      if (ch === '"') inDoubleQuote = false;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      i += 1;
      continue;
    }
    if (ch === "(") {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }

    const header = depth === 0 ? matchSectionHeader(input, i) : null;
    if (!header) {
      i += 1;
      continue;
    }

    let nested = 1;
    let innerQuote = false;
    let cursor = header.contentStart;
    let closed = false;
    while (cursor < input.length) {
      const cur = input[cursor];
      if (innerQuote) {
        if (cur === "\\" && cursor + 1 < input.length) {
          cursor += 2;
          continue;
        }
        if (cur === '"') innerQuote = false;
        cursor += 1;
        continue;
      }
      if (cur === '"') {
        innerQuote = true;
        cursor += 1;
        continue;
      }
      if (cur === "(") {
        nested += 1;
        cursor += 1;
        continue;
      }
      if (cur === ")") {
        nested -= 1;
        if (nested === 0) {
          closed = true;
          break;
        }
      }
      cursor += 1;
    }

    const contentEnd = closed ? cursor : input.length;
    sections.push({
      kind: header.kind,
      start: i,
      end: closed ? cursor + 1 : input.length,
      contentStart: header.contentStart,
      contentEnd,
      closed,
    });
    i = closed ? cursor + 1 : input.length;
  }

  return sections;
}
