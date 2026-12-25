import {
  findFirstColonIndex,
  findQuerySections,
  type QuerySection,
  resolveQueryField,
  resolveSortDirection,
  resolveSortField,
} from "../../domain/query.js";
import type { ActiveSortField, FilterFacet, Locale, SortDir } from "../../domain/schema.js";
import {
  clampCaret,
  facetLabel,
  findActiveSection,
  findEnclosingClosingQuote,
  findSectionByKind,
  formatQuotedValue,
  isInsideDoubleQuotes,
  type PaletteContextInput,
  sectionWrapperLabel,
  sortDirectionLabel,
  sortFieldLabel,
  unescapeQuoted,
} from "./commandPaletteTypes.js";

/** Overtypes closing `"` when typing `"` immediately before it inside double quotes. */
export function handleQuoteOvertype(
  input: string,
  caret: number,
  selectionEnd = caret,
): { nextInput: string; caret: number } | null {
  if (caret !== selectionEnd) return null;
  if (input[caret] !== '"') return null;
  if (!isInsideDoubleQuotes(input, caret)) return null;
  return { nextInput: input, caret: caret + 1 };
}

/** Auto-capitalizes and spaces `not`/`and`/`or` (and `NOT` -> `AND NOT`) before Space outside quotes. */
export function handleOperatorAutoCapOnSpace(
  input: string,
  caret: number,
): { nextInput: string; caret: number } | null {
  if (isInsideDoubleQuotes(input, caret)) return null;
  const before = input.slice(0, caret);
  const match = /(^|[\s("*)])(not|and|or)$/i.exec(before);
  if (!match) return null;
  const delim = match[1];
  const rawOp = match[2];
  const op = rawOp.toUpperCase();
  const opStart = caret - rawOp.length;
  const beforeOp = input.slice(0, opStart);
  const after = input.slice(caret);

  if (delim === '"' || delim === "*" || delim === ")") {
    const inserted = op === "NOT" ? " AND NOT " : ` ${op} `;
    return {
      nextInput: `${beforeOp}${inserted}${after}`,
      caret: beforeOp.length + inserted.length,
    };
  }

  if (/\s/.test(delim)) {
    if (op === "NOT") {
      const trimmedBefore = beforeOp.trimEnd();
      if (trimmedBefore.length > 0 && /["*)]$/.test(trimmedBefore)) {
        const inserted = " AND NOT ";
        return {
          nextInput: `${trimmedBefore}${inserted}${after}`,
          caret: trimmedBefore.length + inserted.length,
        };
      }
    }
    if (rawOp !== op) {
      return {
        nextInput: `${beforeOp}${op} ${after}`,
        caret: beforeOp.length + op.length + 1,
      };
    }
    return null;
  }

  if (rawOp !== op) {
    return {
      nextInput: `${beforeOp}${op} ${after}`,
      caret: beforeOp.length + op.length + 1,
    };
  }
  return null;
}

function ensureSpaceAroundOperators(text: string): string {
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

function cleanupEmptyWrappers(input: string, caret: number): { nextInput: string; caret: number } {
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
    const singleGroupRegex = /\(\s*([A-Za-z\u4e00-\u9fa5]+[:：](?:"(?:\\.|[^"\\])*"|\*))\s*\)/g;
    let match = singleGroupRegex.exec(inner);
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
      match = singleGroupRegex.exec(inner);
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

function wordDelete(input: string, caret: number): { nextInput: string; caret: number } {
  let i = caret;
  while (i > 0 && /\s/.test(input[i - 1])) i -= 1;
  while (i > 0 && !/[\s"():：]/.test(input[i - 1])) i -= 1;
  if (i === caret && i > 0) i = caret - 1;
  return { nextInput: `${input.slice(0, i)}${input.slice(caret)}`, caret: i };
}

/** Step-by-step structured unit delete bound to Ctrl+Backspace / Option+Backspace. */
export function structuredUnitDelete(
  input: string,
  selStart: number,
  selEnd: number,
): { nextInput: string; caret: number; isUnitDelete: boolean } {
  if (selStart !== selEnd) {
    return {
      nextInput: `${input.slice(0, selStart)}${input.slice(selEnd)}`,
      caret: selStart,
      isUnitDelete: false,
    };
  }
  const caret = clampCaret(input, selStart);
  if (caret === 0) return { nextInput: input, caret: 0, isUnitDelete: false };

  const before = input.slice(0, caret);
  const after = input.slice(caret);

  // 1. Empty quoted facet prefix: `Facet:"|"` -> delete `Facet:""` + preceding AND/OR (preserve NOT ).
  const emptyQuotedM = /((?:\s+(?:AND|OR)\s+)?)([A-Za-z\u4e00-\u9fa5]+)[:：]"$/i.exec(before);
  if (emptyQuotedM && after.startsWith('"') && resolveQueryField(emptyQuotedM[2]) !== null) {
    const cutFrom = caret - emptyQuotedM[0].length;
    const rawOut = `${input.slice(0, cutFrom)}${after.slice(1)}`;
    const cleaned = cleanupEmptyWrappers(rawOut, cutFrom);
    return { ...cleaned, isUnitDelete: true };
  }

  // 2. Inside non-empty double quotes -> normal word delete fallback.
  if (isInsideDoubleQuotes(input, caret)) {
    const wd = wordDelete(input, caret);
    return { ...wd, isUnitDelete: false };
  }

  // 3. Outside closed section boundary: `Filters:(...)|`, `Sorts:(...)|`, `筛选:(...)|`, `排序:(...)|`.
  for (const span of findQuerySections(input)) {
    if (span.closed && caret === span.end) {
      let cutStart = span.start;
      let cutEnd = span.end;
      const beforeJoin = /\s+AND\s+$/i.exec(input.slice(0, cutStart));
      const afterJoin = /^\s+AND\s+/i.exec(input.slice(cutEnd));
      if (beforeJoin) cutStart -= beforeJoin[0].length;
      else if (afterJoin) cutEnd += afterJoin[0].length;
      const out = `${input.slice(0, cutStart)}${input.slice(cutEnd)}`.trim();
      return {
        nextInput: out,
        caret: Math.min(cutStart, out.length),
        isUnitDelete: true,
      };
    }
  }

  // 4. Completed quoted value or wildcard: `Facet:"value"|` or `Facet:*|` -> `Facet:"|"`.
  const valEndM = /([A-Za-z\u4e00-\u9fa5]+)[:：]("(?:\\.|[^"\\])*"|\*)$/.exec(before);
  if (valEndM && resolveQueryField(valEndM[1]) !== null) {
    const cutFrom = caret - valEndM[2].length;
    return {
      nextInput: `${input.slice(0, cutFrom)}""${after}`,
      caret: cutFrom + 1,
      isUnitDelete: true,
    };
  }

  // 5. Completed sort direction: `Name:ASC|`, `名称:降序|`.
  const sortEndM = /([A-Za-z\u4e00-\u9fa5]+)[:：]([^\s():："]+)$/i.exec(before);
  if (
    sortEndM &&
    resolveSortField(sortEndM[1]) !== null &&
    resolveSortDirection(sortEndM[2]) !== null
  ) {
    const activeSec = findActiveSection(input, caret);
    if (!activeSec || activeSec.kind === "sorts") {
      const cutFrom = caret - sortEndM[2].length;
      return {
        nextInput: `${input.slice(0, cutFrom)}${after}`,
        caret: cutFrom,
        isUnitDelete: true,
      };
    }
  }

  // 6. Empty unquoted facet or sort-field prefix: `Server:|`, `Name:|`, `服务器:|`, `名称:|`.
  const prefixM = /((?:\s+(?:AND|OR)\s+)?)([A-Za-z\u4e00-\u9fa5]+)[:：]$/i.exec(before);
  if (
    prefixM &&
    (resolveQueryField(prefixM[2]) !== null || resolveSortField(prefixM[2]) !== null)
  ) {
    const cutFrom = caret - prefixM[0].length;
    const cleaned = cleanupEmptyWrappers(`${input.slice(0, cutFrom)}${after}`, cutFrom);
    return { ...cleaned, isUnitDelete: true };
  }

  // 7. Boolean operator boundary: `NOT |`, `AND |`, `OR |` (optional trailing space).
  const opM = /(\s*)(NOT|AND|OR)(\s*)$/i.exec(before);
  if (opM && (opM.index === 0 || /[\s(]/.test(input[opM.index - 1]) || opM[1].length > 0)) {
    const cutFrom = caret - opM[0].length;
    const cleaned = cleanupEmptyWrappers(`${input.slice(0, cutFrom)}${after}`, cutFrom);
    return { ...cleaned, isUnitDelete: true };
  }

  // 8. Mid-word fallback.
  const wd = wordDelete(input, caret);
  return { ...wd, isUnitDelete: false };
}

export function isAtDeletableUnitBoundary(
  input: string,
  selStart: number,
  selEnd: number,
): boolean {
  if (!input || selStart !== selEnd || selStart === 0) return false;
  return structuredUnitDelete(input, selStart, selEnd).isUnitDelete;
}

interface PreviousClauseInfo {
  start: number;
  end: number;
  negated: boolean;
  field: FilterFacet;
  isGroup: boolean;
  rawKey: string;
  rawClause: string;
  rawInner?: string;
  rawFull: string;
  rawValue: string;
}

function getPreviousClauseInfo(textBefore: string): PreviousClauseInfo | null {
  const m = textBefore.match(/^(.*?)(?:[\s"*)])?(AND|OR)\s*$/i);
  let base = textBefore.trimEnd();
  if (m) {
    const connMatch = /(\s+|(?<=["*)]))(AND|OR)\s*$/i.exec(textBefore);
    if (connMatch) {
      base = textBefore.slice(0, connMatch.index).trimEnd();
    }
  }
  if (!base || base.endsWith("(")) return null;

  // `NOT Facet:"val"` or `NOT Facet:*`
  const notClauseM =
    /(?:^|[\s(])(NOT)\s+([A-Za-z\u4e00-\u9fa5]+)[:：]("(?:\\.|[^"\\])*"|\*)$/i.exec(base);
  if (notClauseM) {
    const field = resolveQueryField(notClauseM[2]);
    if (field) {
      const fullStart = notClauseM.index + (notClauseM[0].startsWith(notClauseM[1]) ? 0 : 1);
      const rawFull = base.slice(fullStart);
      const colonIdx = findFirstColonIndex(rawFull.slice(notClauseM[1].length + 1));
      const rawClause = rawFull.slice(notClauseM[1].length + 1).trim();
      const rawValue = rawClause.slice(colonIdx + 1);
      return {
        start: fullStart,
        end: base.length,
        negated: true,
        field,
        isGroup: false,
        rawKey: notClauseM[2],
        rawClause,
        rawFull,
        rawValue,
      };
    }
  }

  // Adjacent positive Server group: `(Server:"A" OR Server:"B")` or `(服务器:"A" OR 服务器:"B")`
  if (base.endsWith(")")) {
    let depth = 0;
    let inQuote = false;
    let openIdx = -1;
    for (let i = base.length - 1; i >= 0; i -= 1) {
      const ch = base[i];
      if (ch === '"' && !(i > 0 && base[i - 1] === "\\")) {
        inQuote = !inQuote;
        continue;
      }
      if (inQuote) continue;
      if (ch === ")") depth += 1;
      else if (ch === "(") {
        depth -= 1;
        if (depth === 0) {
          openIdx = i;
          break;
        }
      }
    }
    if (openIdx >= 0) {
      const inner = base.slice(openIdx + 1, base.length - 1).trim();
      const parts = inner.split(/\s+OR\s+/i);
      const allServer =
        parts.length >= 2 &&
        parts.every((part) => {
          const match = /^([A-Za-z\u4e00-\u9fa5]+)[:：]"(?:\\.|[^"\\])*"$/.exec(part.trim());
          return match !== null && resolveQueryField(match[1]) === "server";
        });
      if (allServer) {
        return {
          start: openIdx,
          end: base.length,
          negated: false,
          field: "server",
          isGroup: true,
          rawKey: "Server",
          rawClause: inner,
          rawInner: inner,
          rawFull: base.slice(openIdx),
          rawValue: "",
        };
      }
    }
  }

  // Positive `Facet:"val"` or `Facet:*`
  const posClauseM = /([A-Za-z\u4e00-\u9fa5]+)[:：]("(?:\\.|[^"\\])*"|\*)$/.exec(base);
  if (posClauseM) {
    const field = resolveQueryField(posClauseM[1]);
    if (field) {
      return {
        start: posClauseM.index,
        end: base.length,
        negated: false,
        field,
        isGroup: false,
        rawKey: posClauseM[1],
        rawClause: posClauseM[0],
        rawFull: posClauseM[0],
        rawValue: posClauseM[2],
      };
    }
  }

  return null;
}

export interface EditContext {
  mode: "root" | "command" | "facet-value" | "sort-field" | "sort-value";
  section: QuerySection | null;
  explicitColon: boolean;
  negatedTrigger: boolean;
  operatorPrefix?: "AND" | "OR" | "NOT";
  inNestedParens: boolean;
  field?: FilterFacet;
  sortField?: ActiveSortField;
  rawKey?: string;
  token: string;
  quoted: boolean;
  quoteClosed: boolean;
  clauseStart: number;
  tokenStart: number;
  tokenEnd: number;
  hasTrailingCompletedClause: boolean;
}

function parenDepthAt(text: string): number {
  let depth = 0;
  let inQ = false;
  for (let i = 0; i < text.length; i += 1) {
    if (inQ && text[i] === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }
    if (text[i] === '"') inQ = !inQ;
    else if (!inQ && text[i] === "(") depth += 1;
    else if (!inQ && text[i] === ")") depth = Math.max(0, depth - 1);
  }
  return depth;
}

export function analyzeEditContext(input: string, caret: number): EditContext {
  const section = findActiveSection(input, caret);
  const after = input.slice(caret);
  const scopeStart = section ? section.contentStart : 0;
  const scopeBefore = input.slice(scopeStart, caret);
  const inNestedParens = parenDepthAt(scopeBefore) > 0;

  // 1. Inside `Sorts:(...)` / `排序:(...)`
  if (section && section.kind === "sorts") {
    const colonTriggerM = /(?:^|[\s("*])[:：]([^\s():："]*)$/.exec(scopeBefore);
    if (colonTriggerM) {
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens: false,
        token: colonTriggerM[1],
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - colonTriggerM[1].length - 1,
        tokenStart: caret - colonTriggerM[1].length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: false,
      };
    }

    const sortValM = /([A-Za-z\u4e00-\u9fa5]+)[:：]\s*([^\s():："]*)$/.exec(scopeBefore);
    if (sortValM) {
      const sortField = resolveSortField(sortValM[1]);
      if (sortField) {
        const val = sortValM[2];
        const exactDir = resolveSortDirection(val);
        if (!exactDir || (after.length > 0 && !/[\s)]/.test(after[0]))) {
          return {
            mode: "sort-value",
            section,
            explicitColon: false,
            negatedTrigger: false,
            inNestedParens: false,
            sortField,
            rawKey: sortValM[1],
            token: val,
            quoted: false,
            quoteClosed: true,
            clauseStart: caret - sortValM[0].length,
            tokenStart: caret - val.length,
            tokenEnd: caret,
            hasTrailingCompletedClause: false,
          };
        }
      }
    }

    // Completed sort clause with trailing `:` trigger (`Sorts:(Name:ASC:)`).
    const sortTrailingColonM =
      /([A-Za-z\u4e00-\u9fa5]+)[:：]([^\s():："]+)[:：]([^\s():："]*)$/.exec(scopeBefore);
    if (
      sortTrailingColonM &&
      resolveSortField(sortTrailingColonM[1]) !== null &&
      resolveSortDirection(sortTrailingColonM[2]) !== null
    ) {
      const filterTerm = sortTrailingColonM[3];
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens: false,
        token: filterTerm,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - filterTerm.length - 1,
        tokenStart: caret - filterTerm.length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: true,
      };
    }

    const wordM = /([^\s():："]*)$/.exec(scopeBefore);
    const word = wordM ? wordM[1] : "";
    return {
      mode: "sort-field",
      section,
      explicitColon: false,
      negatedTrigger: false,
      inNestedParens: false,
      token: word,
      quoted: false,
      quoteClosed: true,
      clauseStart: caret - word.length,
      tokenStart: caret - word.length,
      tokenEnd: caret,
      hasTrailingCompletedClause: false,
    };
  }

  // 2. Inside quotes of a filter facet (also re-entering existing completed quotes!)
  const quotedFacetM = /([A-Za-z\u4e00-\u9fa5]+)[:：]\s*"((?:\\.|[^"\\])*)$/.exec(scopeBefore);
  if (quotedFacetM) {
    const field = resolveQueryField(quotedFacetM[1]);
    if (field) {
      // Only treat as inside-quotes if quote parity says we are actually inside quotes.
      if (isInsideDoubleQuotes(scopeBefore, scopeBefore.length)) {
        const quoteEnd = findEnclosingClosingQuote(input, caret);
        const quoteClosed = quoteEnd <= input.length && input[quoteEnd - 1] === '"';
        const fullRawInside = input.slice(
          caret - quotedFacetM[2].length,
          quoteClosed ? quoteEnd - 1 : quoteEnd,
        );
        return {
          mode: "facet-value",
          section,
          explicitColon: false,
          negatedTrigger: false,
          inNestedParens,
          field,
          rawKey: quotedFacetM[1],
          token: unescapeQuoted(quotedFacetM[2]),
          quoted: true,
          quoteClosed,
          clauseStart: caret - quotedFacetM[0].length,
          tokenStart: caret - quotedFacetM[2].length - 1,
          tokenEnd: quoteEnd,
          hasTrailingCompletedClause: fullRawInside.length > 0,
        };
      }
    }
  }

  // 3. Explicit `:` or `：` trigger after completed quoted clause or wildcard (no space required).
  if (!isInsideDoubleQuotes(input, caret)) {
    const afterClosedClauseColonM = /(?:"|\*|\))[:：]([^\s():："]*)$/.exec(scopeBefore);
    if (afterClosedClauseColonM) {
      const term = afterClosedClauseColonM[1];
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - term.length - 1,
        tokenStart: caret - term.length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: true,
      };
    }

    // Explicit `not:` / `and:` / `or:` (with or without leading space after `"`, `*`, `)`).
    const opColonM = /(^|[\s("*)])(not|and|or)\s*[:：]([^\s():："]*)$/i.exec(scopeBefore);
    if (opColonM) {
      const opPrefix = opColonM[2].toUpperCase() as "AND" | "OR" | "NOT";
      const term = opColonM[3];
      const matchStart = scopeStart + opColonM.index + opColonM[1].length;
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: opPrefix === "NOT",
        operatorPrefix: opPrefix,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: matchStart,
        tokenStart: matchStart,
        tokenEnd: caret,
        hasTrailingCompletedClause: opPrefix !== "NOT",
      };
    }

    // Explicit leading `:` / `：` trigger (`:`, `:ser`, `Filters:(:)`, `Filters:(Server:"A"):`).
    const colonM = /(?:^|[\s("])[:：]([^\s():："]*)$/.exec(scopeBefore);
    if (colonM) {
      const term = colonM[1];
      const beforeColon = scopeBefore.slice(0, scopeBefore.length - term.length - 1);
      const hasNotBefore = /(?:^|[\s("*)])NOT\s+$/i.test(beforeColon);
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: hasNotBefore,
        operatorPrefix: hasNotBefore ? "NOT" : undefined,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - term.length - 1,
        tokenStart: caret - term.length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: Boolean(getPreviousClauseInfo(beforeColon)),
      };
    }
  }

  // 4. Manually typed unquoted `Facet:` or `Facet:text` (opens value picker bare, allows space after `:`).
  const unquotedFacetM = /(^|[\s("*)])([A-Za-z\u4e00-\u9fa5]+)[:：]\s*([^\s():："]*)$/.exec(
    scopeBefore,
  );
  if (unquotedFacetM) {
    const rawKey = unquotedFacetM[2];
    const val = unquotedFacetM[3];
    const field = resolveQueryField(rawKey);
    if (field && !(field === "mod" && val === "*") && !(field === "plugin" && val === "*")) {
      const clauseStart = scopeStart + unquotedFacetM.index + unquotedFacetM[1].length;
      return {
        mode: "facet-value",
        section,
        explicitColon: false,
        negatedTrigger: false,
        inNestedParens,
        field,
        rawKey,
        token: val,
        quoted: false,
        quoteClosed: true,
        clauseStart,
        tokenStart: caret - val.length,
        tokenEnd: caret,
        hasTrailingCompletedClause: false,
      };
    }
  }

  // 5. Trailing boolean operator chaining (`AND `, `OR `, `NOT `, `(` inside section).
  if (section && section.kind === "filters") {
    const wordM = /([^\s():："]*)$/.exec(scopeBefore);
    const word = wordM ? wordM[1] : "";
    const beforeWord = scopeBefore.slice(0, scopeBefore.length - word.length);
    const hasTrailingNot = /(?:^|[\s("*)])NOT\s+$/i.test(beforeWord);
    const hasTrailingBinary = /(?:[\s"*)])(?:AND|OR)\s+$/i.test(beforeWord);
    const hasTrailingOpen = /\(\s*$/.test(beforeWord);
    const hasCompleted = Boolean(getPreviousClauseInfo(beforeWord));
    if (
      hasTrailingNot ||
      hasTrailingBinary ||
      hasTrailingOpen ||
      word.length > 0 ||
      !scopeBefore.trim()
    ) {
      return {
        mode: "command",
        section,
        explicitColon: false,
        negatedTrigger: hasTrailingNot,
        operatorPrefix: hasTrailingNot ? "NOT" : undefined,
        inNestedParens,
        token: word,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - word.length,
        tokenStart: caret - word.length,
        tokenEnd: caret,
        hasTrailingCompletedClause: hasCompleted,
      };
    }
    return {
      mode: "command",
      section,
      explicitColon: false,
      negatedTrigger: false,
      inNestedParens,
      token: "",
      quoted: false,
      quoteClosed: true,
      clauseStart: caret,
      tokenStart: caret,
      tokenEnd: caret,
      hasTrailingCompletedClause: hasCompleted,
    };
  }

  // 6. Outside sections with trailing `AND`/`OR`/`NOT` or root `NOT ` / `NOT (`.
  const closedSections = findQuerySections(input);
  if (closedSections.length === 0) {
    const rootNotM = /^NOT\s+(\(\s*)?([^\s():："]*)$/i.exec(scopeBefore);
    if (rootNotM) {
      const term = rootNotM[2];
      return {
        mode: "command",
        section: null,
        explicitColon: false,
        negatedTrigger: true,
        operatorPrefix: "NOT",
        inNestedParens: Boolean(rootNotM[1]),
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - term.length,
        tokenStart: caret - term.length,
        tokenEnd: caret,
        hasTrailingCompletedClause: false,
      };
    }
  }

  const outsideTrailingNot = /(?:^|[\s("*)])NOT\s*(?:\(\s*)?$/i.test(scopeBefore);
  const outsideTrailingBinary = /(?:[\s"*)])(?:AND|OR)\s+$/i.test(scopeBefore);
  if (closedSections.length > 0 && (outsideTrailingNot || outsideTrailingBinary)) {
    return {
      mode: "command",
      section: null,
      explicitColon: false,
      negatedTrigger: outsideTrailingNot,
      operatorPrefix: outsideTrailingNot ? "NOT" : undefined,
      inNestedParens: /\(\s*$/.test(scopeBefore),
      token: "",
      quoted: false,
      quoteClosed: true,
      clauseStart: caret,
      tokenStart: caret,
      tokenEnd: caret,
      hasTrailingCompletedClause: true,
    };
  }

  const wordM = /([^\s():："]*)$/.exec(scopeBefore);
  const word = wordM ? wordM[1] : "";
  return {
    mode: "root",
    section: null,
    explicitColon: false,
    negatedTrigger: /(?:^|[\s("*)])NOT\s*(?:\(\s*)?$/i.test(
      scopeBefore.slice(0, scopeBefore.length - word.length),
    ),
    inNestedParens: false,
    token: word,
    quoted: false,
    quoteClosed: true,
    clauseStart: caret - word.length,
    tokenStart: caret - word.length,
    tokenEnd: caret,
    hasTrailingCompletedClause: false,
  };
}

export function buildFacetHeaderEdit(
  input: string,
  caret: number,
  locale: Locale,
  facet: FilterFacet,
): { nextInput: string; caret: number } {
  const ctx = analyzeEditContext(input, caret);
  const key = facetLabel(locale, facet);
  const inserted = `${key}:""`;
  const existingFilter = findSectionByKind(input, "filters");
  const filterWrap = sectionWrapperLabel(locale, "filters");

  // Case 1: Caret inside existing filter section -> strictly cursor-local edit preserving wrapper.
  if (ctx.section && ctx.section.kind === "filters") {
    const inner = input.slice(ctx.section.contentStart, ctx.section.contentEnd);
    const localStart = ctx.tokenStart - ctx.section.contentStart;
    const localEnd = ctx.tokenEnd - ctx.section.contentStart;
    let left = ensureSpaceAroundOperators(inner.slice(0, localStart));
    let right = inner.slice(localEnd);
    const leftTrim = left.trimEnd();
    const needsNot = ctx.negatedTrigger && !/(?:^|[\s(])NOT\s+$/i.test(left);
    const explicitBinary =
      ctx.operatorPrefix === "AND" || ctx.operatorPrefix === "OR" ? ctx.operatorPrefix : null;
    const prevInfo = getPreviousClauseInfo(leftTrim);

    let fullInsert = inserted;
    if (needsNot) {
      if (leftTrim && !leftTrim.endsWith("(") && !/\b(?:AND|OR)$/i.test(leftTrim)) {
        left = `${leftTrim} AND `;
      } else if (leftTrim.endsWith("(")) {
        left = leftTrim;
      } else if (leftTrim) {
        left = `${leftTrim} `;
      }
      fullInsert = `NOT ${inserted}`;
    } else if (explicitBinary) {
      if (leftTrim && !leftTrim.endsWith("(") && !/\b(?:AND|OR)$/i.test(leftTrim)) {
        left = `${leftTrim} ${explicitBinary} `;
      } else if (leftTrim && !leftTrim.endsWith("(")) {
        left = `${leftTrim} `;
      } else {
        left = leftTrim;
      }
    } else if (leftTrim && !leftTrim.endsWith("(") && !/\b(?:AND|OR|NOT)$/i.test(leftTrim)) {
      if (facet === "server" && prevInfo && prevInfo.field === "server" && !prevInfo.negated) {
        const base = prevInfo.isGroup ? (prevInfo.rawInner ?? prevInfo.rawFull) : prevInfo.rawFull;
        left = `${leftTrim.slice(0, prevInfo.start)}(${base} OR `;
        right = `)${right}`;
      } else {
        left = `${leftTrim} AND `;
      }
    } else if (/(?:^|[\s"*)])(?:AND|OR|NOT)$/i.test(leftTrim)) {
      left = `${leftTrim.replace(/(and|or|not)$/i, (m) => m.toUpperCase())} `;
    }

    const trailingGap = right.length > 0 && !/^\s/.test(right) && !right.startsWith(")") ? " " : "";
    const nextInner = `${left}${fullInsert}${trailingGap}${right}`;
    return {
      nextInput: `${input.slice(0, ctx.section.contentStart)}${nextInner}${input.slice(ctx.section.contentEnd)}`,
      caret: ctx.section.contentStart + left.length + fullInsert.length - 1,
    };
  }

  // Case 2: No filter section yet -> wrap immediately into localized `Filters:(...)` / `筛选:(...)`.
  const startsWithNot = ctx.negatedTrigger;
  const openParenWrap = startsWithNot && ctx.inNestedParens;
  const body = startsWithNot ? (openParenWrap ? `NOT (${inserted})` : `NOT ${inserted}`) : inserted;
  const bodyCaretOffset = openParenWrap ? 2 : 1;
  if (!existingFilter) {
    let cleaned = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
    if (ctx.section && ctx.section.kind === "sorts") {
      const collapsed = cleanupEmptyWrappers(cleaned, ctx.tokenStart);
      cleaned = collapsed.nextInput;
    } else {
      cleaned = cleaned
        .replace(/^NOT\s*(?:\(\s*)?$/i, "")
        .replace(/\bnot\s*$/i, "")
        .trim();
    }
    const existingSort = findSectionByKind(cleaned, "sorts");
    if (existingSort) {
      const nextInput = `${filterWrap}:(${body}) AND ${cleaned}`;
      return {
        nextInput,
        caret: `${filterWrap}:(${body}`.length - bodyCaretOffset,
      };
    }
    const nextInput = `${filterWrap}:(${body})`;
    return {
      nextInput,
      caret: `${filterWrap}:(${body}`.length - bodyCaretOffset,
    };
  }

  // Case 3: Existing filter section exists while caret is outside (e.g. after closed `Filters:(...)` or inside `Sorts:(...)`).
  let withoutTrigger = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
  if (ctx.section?.kind === "sorts") {
    withoutTrigger = cleanupEmptyWrappers(withoutTrigger, ctx.tokenStart).nextInput;
  }
  const cleaned = withoutTrigger
    .replace(/\s+AND\s+AND\s+(?=(?:Sorts|排序)\s*[:：]\()/gi, " AND ")
    .replace(/\s*(?:AND|OR|NOT)\s*$/i, "")
    .trimEnd();
  const fSec = findSectionByKind(cleaned, "filters");
  if (!fSec) {
    const nextInput = `${filterWrap}:(${body})`;
    return { nextInput, caret: `${filterWrap}:(${body}`.length - bodyCaretOffset };
  }
  const existingInner = ensureSpaceAroundOperators(
    cleaned.slice(fSec.contentStart, fSec.contentEnd).trimEnd(),
  );
  const prevInfo = getPreviousClauseInfo(existingInner);
  if (
    !startsWithNot &&
    ctx.operatorPrefix !== "OR" &&
    facet === "server" &&
    prevInfo &&
    prevInfo.field === "server" &&
    !prevInfo.negated
  ) {
    const base = prevInfo.isGroup ? (prevInfo.rawInner ?? prevInfo.rawFull) : prevInfo.rawFull;
    const nextInner = `${existingInner.slice(0, prevInfo.start)}(${base} OR ${inserted})`;
    return {
      nextInput: `${cleaned.slice(0, fSec.contentStart)}${nextInner}${cleaned.slice(fSec.contentEnd)}`,
      caret: fSec.contentStart + nextInner.length - 2,
    };
  }
  const joinOp = ctx.operatorPrefix === "OR" ? "OR" : "AND";
  const addition = startsWithNot
    ? existingInner
      ? ` AND NOT ${inserted}`
      : `NOT ${inserted}`
    : existingInner
      ? ` ${joinOp} ${inserted}`
      : inserted;
  const nextInner = `${existingInner}${addition}`;
  return {
    nextInput: `${cleaned.slice(0, fSec.contentStart)}${nextInner}${cleaned.slice(fSec.contentEnd)}`,
    caret: fSec.contentStart + nextInner.length - 1,
  };
}

export function buildSortFieldEdit(
  input: string,
  caret: number,
  locale: Locale,
  field: ActiveSortField,
): { nextInput: string; caret: number } {
  const ctx = analyzeEditContext(input, caret);
  const key = sortFieldLabel(locale, field);
  const sortWrap = sectionWrapperLabel(locale, "sorts");
  const token = `${key}:`;

  // Remove only the active trigger token at caret (collapsing emptied filter wrapper if cross-section).
  let cleaned = input;
  if (ctx.tokenStart < ctx.tokenEnd) {
    cleaned = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
    cleaned = cleanupEmptyWrappers(cleaned, ctx.tokenStart).nextInput;
  }

  const sSec = findSectionByKind(cleaned, "sorts");
  if (sSec) {
    const existingWrapper = cleaned.slice(sSec.start, sSec.contentStart);
    const before = cleaned.slice(0, sSec.start);
    const after = cleaned.slice(sSec.end);
    const nextInput = `${before}${existingWrapper}${token})${after}`;
    return {
      nextInput,
      caret: before.length + existingWrapper.length + token.length,
    };
  }

  const trimmed = cleaned.trim();
  if (!trimmed) {
    const nextInput = `${sortWrap}:(${token})`;
    return {
      nextInput,
      caret: `${sortWrap}:(${token}`.length,
    };
  }
  const nextInput = `${trimmed} AND ${sortWrap}:(${token})`;
  return {
    nextInput,
    caret: nextInput.length - 1,
  };
}

export function buildSortDirectionEdit(
  input: string,
  caret: number,
  locale: Locale,
  field: ActiveSortField,
  dir: SortDir,
  rawKey?: string,
): { nextInput: string; caret: number } {
  const key = rawKey ?? sortFieldLabel(locale, field);
  const dirText = sortDirectionLabel(locale, dir);
  const clause = `${key}:${dirText}`;
  const sortWrap = sectionWrapperLabel(locale, "sorts");
  const sSec = findSectionByKind(input, "sorts");

  if (sSec) {
    const existingWrapper = input.slice(sSec.start, sSec.contentStart);
    const before = input.slice(0, sSec.start);
    const after = input.slice(sSec.end);
    const nextInput = `${before}${existingWrapper}${clause})${after}`;
    return {
      nextInput,
      caret: before.length + existingWrapper.length + clause.length,
    };
  }

  // Standalone root `Name:as` replacement.
  const ctx = analyzeEditContext(input, caret);
  const cleaned =
    ctx.section === null
      ? cleanupEmptyWrappers(
          `${input.slice(0, ctx.clauseStart)}${input.slice(ctx.tokenEnd)}`,
          ctx.clauseStart,
        ).nextInput.trim()
      : input.trim();
  if (!cleaned) {
    const nextInput = `${sortWrap}:(${clause})`;
    return {
      nextInput,
      caret: nextInput.length - 1,
    };
  }
  const nextInput = `${cleaned} AND ${sortWrap}:(${clause})`;
  return {
    nextInput,
    caret: nextInput.length - 1,
  };
}

export function buildFacetValueEdit(
  ctx: PaletteContextInput,
  editCtx: EditContext,
  facet: FilterFacet,
  rawValue: string,
  isWildcard: boolean,
): { nextInput: string; caret: number } {
  const input = ctx.inputValue;
  const formattedVal = isWildcard ? "*" : formatQuotedValue(rawValue);
  const key = editCtx.rawKey ?? facetLabel(ctx.locale, facet);
  const clause = `${key}:${formattedVal}`;
  const filterWrap = sectionWrapperLabel(ctx.locale, "filters");

  // Root mod row completion wraps immediately into `Filters:(Mod:"...")` / `筛选:(模组:"...")`.
  if (editCtx.mode === "root") {
    const trimmedLeft = input.slice(0, editCtx.tokenStart).trimEnd();
    const hasNot = /(?:^|[\s(])not$/i.test(trimmedLeft);
    const finalClause = hasNot ? `NOT ${clause}` : clause;
    const sSec = findSectionByKind(input, "sorts");
    const nextInput = sSec
      ? `${filterWrap}:(${finalClause}) AND ${input.slice(sSec.start)}`
      : `${filterWrap}:(${finalClause})`;
    return {
      nextInput,
      caret: `${filterWrap}:(${finalClause}`.length,
    };
  }

  const sec = editCtx.section;
  const beforeStart = sec ? sec.contentStart : 0;
  const afterEnd = sec ? sec.contentEnd : input.length;
  const beforeClause = input.slice(beforeStart, editCtx.clauseStart);
  const afterClause = input.slice(editCtx.tokenEnd, afterEnd);

  // Re-entering existing completed quotes replaces ONLY that quoted value span.
  if (editCtx.quoted && editCtx.hasTrailingCompletedClause) {
    const nextInner = `${beforeClause}${clause}${afterClause}`;
    if (sec) {
      return {
        nextInput: `${input.slice(0, sec.contentStart)}${nextInner}${input.slice(sec.contentEnd)}`,
        caret: sec.contentStart + beforeClause.length + clause.length,
      };
    }
    const nextInput = `${filterWrap}:(${nextInner})`;
    return {
      nextInput,
      caret: filterWrap.length + 2 + beforeClause.length + clause.length,
    };
  }

  const prev = getPreviousClauseInfo(beforeClause);
  const explicitConnM = /(?:[\s"*)])(AND|OR)\s*$/i.exec(beforeClause);
  const hasExplicitOr = explicitConnM?.[1].toUpperCase() === "OR";
  const hasExplicitNot = /(?:^|[\s("*)])NOT\s*$/i.test(beforeClause);
  const trailingGap =
    afterClause.length > 0 && !/^\s/.test(afterClause) && !afterClause.startsWith(")") ? " " : "";

  let nextInner: string;
  let caretLocal: number;

  if (
    !hasExplicitNot &&
    !explicitConnM &&
    prev &&
    prev.field === "server" &&
    facet === "server" &&
    !prev.negated
  ) {
    const base = prev.isGroup ? (prev.rawInner ?? prev.rawFull) : prev.rawFull;
    const wrapped = `(${base} OR ${clause})`;
    nextInner = `${beforeClause.slice(0, prev.start)}${wrapped}${trailingGap}${afterClause}`;
    // Right after the closing quote of the new Server clause (inside the wrapping `)`).
    caretLocal = prev.start + wrapped.length - 1;
  } else if (!hasExplicitNot && !hasExplicitOr && prev?.negated) {
    const mid = `${prev.rawFull} AND ${clause}`;
    nextInner = `${beforeClause.slice(0, prev.start)}${mid}${trailingGap}${afterClause}`;
    caretLocal = prev.start + mid.length;
  } else if (
    !hasExplicitNot &&
    !hasExplicitOr &&
    prev &&
    prev.field === facet &&
    facet !== "server"
  ) {
    const mid = `${prev.rawFull} AND ${clause}`;
    nextInner = `${beforeClause.slice(0, prev.start)}${mid}${trailingGap}${afterClause}`;
    caretLocal = prev.start + mid.length;
  } else {
    let normBefore = ensureSpaceAroundOperators(beforeClause).replace(
      /(?:^|[\s"*)])(and|or|not)(\s*)$/i,
      (full, op: string, sp: string) =>
        full.replace(new RegExp(`${op}\\s*$`, "i"), `${op.toUpperCase()}${sp || " "}`),
    );
    if (normBefore.length > 0 && /["*)]$/.test(normBefore)) {
      normBefore = `${normBefore} AND `;
    }
    nextInner = `${normBefore}${clause}${trailingGap}${afterClause}`;
    caretLocal = normBefore.length + clause.length;
  }

  if (!sec) {
    const nextInput = `${filterWrap}:(${nextInner})`;
    return {
      nextInput,
      caret: filterWrap.length + 2 + caretLocal,
    };
  }

  const nextInput = `${input.slice(0, sec.contentStart)}${nextInner}${input.slice(sec.contentEnd)}`;
  return {
    nextInput,
    caret: sec.contentStart + caretLocal,
  };
}
