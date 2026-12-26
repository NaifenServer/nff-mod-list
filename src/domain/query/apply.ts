import { findQuerySections } from "./sections.js";

/** Auto-closes safe trailing double quotes and parentheses at end-of-input. */
export function autoCloseTrailingQuery(input: string): string {
  let out = input;
  let inQuote = false;
  let parenDepth = 0;
  for (let i = 0; i < out.length; i += 1) {
    const ch = out[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < out.length) {
        i += 1;
        continue;
      }
      if (ch === '"') inQuote = false;
      continue;
    }
    if (ch === '"') {
      inQuote = true;
    } else if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
    }
  }
  if (inQuote) {
    out += '"';
  }
  if (parenDepth > 0) {
    out += ")".repeat(parenDepth);
  }
  return out;
}

/** Normalizes a query for Apply: auto-closes safe trailing omissions and clears empty wrappers. */
export function canonicalizeQueryForApply(input: string): string {
  const closed = autoCloseTrailingQuery(input.trim());
  if (!closed) return "";
  const sections = findQuerySections(closed);
  if (sections.length > 0) {
    const allEmpty = sections.every(
      (s) => closed.slice(s.contentStart, s.contentEnd).trim() === "",
    );
    let outside = "";
    let cursor = 0;
    for (const section of sections) {
      outside += closed.slice(cursor, section.start);
      cursor = section.end;
    }
    outside += closed.slice(cursor);
    const outsideStripped = outside.replace(/\bAND\b/gi, "").trim();
    if (allEmpty && outsideStripped === "") {
      return "";
    }
  }
  return closed;
}
