import type { Locale } from "../../domain/locale.js";
import type { ActiveSortField, FilterFacet, SortDir } from "../../domain/ordering.js";
import {
  FACET_LABEL_KEYS,
  resolveSortDirection,
  SECTION_WRAPPER_KEYS,
  SORT_DIRECTION_LABEL_KEYS,
  SORT_FIELD_LABEL_KEYS,
} from "../../domain/query/aliases.js";
import { analyzeQuery } from "../../domain/query/analyze.js";
import { formatQuotedQueryValue, unescapeDoubleQuoted } from "../../domain/query/serverScope.js";
import type {
  QueryAnalysis,
  QuerySection,
  QuerySectionKind,
  QueryToken,
} from "../../domain/query/types.js";
import { t } from "../../i18n/messages.js";
import type { PaletteContextInput } from "./types.js";

const TRAILING_WORD_AND_OR_RE = /\b(?:AND|OR)$/i;
const TRAILING_WORD_BOOLEAN_RE = /\b(?:AND|OR|NOT)$/i;
const TRAILING_BOOLEAN_AFTER_DELIMITER_RE = /(?:^|[\s"*)])(?:AND|OR|NOT)$/i;
const UPPERCASE_TRAILING_OPERATOR_RE = /(and|or|not)$/i;

type BooleanOpToken = Extract<QueryToken, { type: "and" | "or" | "not" }>;
type BinaryOpToken = Extract<QueryToken, { type: "and" | "or" }>;
type FacetToken = Extract<QueryToken, { type: "facet" }>;

interface EnclosingQuoteToken {
  open: number;
  end: number;
  closed: boolean;
  facetTok: FacetToken | null;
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

export function facetLabel(locale: Locale, facet: FilterFacet): string {
  return t(locale, FACET_LABEL_KEYS[facet]);
}

export function sortFieldLabel(locale: Locale, field: ActiveSortField): string {
  return t(locale, SORT_FIELD_LABEL_KEYS[field]);
}

export function sortDirectionLabel(locale: Locale, dir: SortDir): string {
  return t(locale, SORT_DIRECTION_LABEL_KEYS[dir]);
}

export function sectionWrapperLabel(locale: Locale, kind: QuerySectionKind): string {
  return t(locale, SECTION_WRAPPER_KEYS[kind]);
}

export function clampCaret(input: string, caret: number | undefined): number {
  return Math.min(Math.max(caret ?? input.length, 0), input.length);
}

function findSectionByKind(
  sections: readonly QuerySection[],
  kind: QuerySectionKind,
): QuerySection | null {
  return sections.find((s) => s.kind === kind) ?? null;
}

export function findActiveSection(
  sections: readonly QuerySection[],
  caret: number,
): QuerySection | null {
  for (let i = sections.length - 1; i >= 0; i -= 1) {
    const s = sections[i];
    if (caret >= s.contentStart && caret <= s.contentEnd) return s;
  }
  return null;
}

function ensureAnalysis(inputOrAnalysis: QueryAnalysis | string, caret?: number): QueryAnalysis {
  return typeof inputOrAnalysis === "string"
    ? analyzeQuery(inputOrAnalysis, caret)
    : inputOrAnalysis;
}

function isBooleanOpToken(tok: QueryToken): tok is BooleanOpToken {
  return tok.type === "and" || tok.type === "or" || tok.type === "not";
}

function isBinaryOpToken(tok: QueryToken): tok is BinaryOpToken {
  return tok.type === "and" || tok.type === "or";
}

function isCompletedFacet(tok: FacetToken): boolean {
  return tok.field !== null && tok.hasValue && ((tok.quoted && tok.quoteClosed) || tok.wildcard);
}

function isCompletedFacetToken(tok: QueryToken): tok is FacetToken {
  return tok.type === "facet" && isCompletedFacet(tok);
}

function isCompletedQuotedServerToken(tok: QueryToken): tok is FacetToken {
  return (
    tok.type === "facet" && tok.field === "server" && tok.hasValue && tok.quoted && tok.quoteClosed
  );
}

function tokensInSpan(tokens: readonly QueryToken[], start: number, end: number): QueryToken[] {
  const result: QueryToken[] = [];
  for (const tok of tokens) {
    if (tok.end <= start) continue;
    if (tok.start >= end) break;
    if (tok.start >= start && tok.end <= end) {
      result.push(tok);
    }
  }
  return result;
}

function lastTokenBefore(
  tokens: readonly QueryToken[],
  scopeStart: number,
  caret: number,
): QueryToken | null {
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const tok = tokens[i];
    if (tok.start < scopeStart) break;
    if (tok.end <= caret) return tok;
  }
  return null;
}

export function findEnclosingQuoteToken(
  tokens: readonly QueryToken[],
  caret: number,
): EnclosingQuoteToken | null {
  for (const tok of tokens) {
    if (tok.type === "facet" && tok.quoted) {
      const open = tok.valueStart;
      const end = tok.valueEnd;
      const closed = tok.quoteClosed;
      const inside = closed ? caret > open && caret < end : caret > open && caret <= end;
      if (inside) return { open, end, closed, facetTok: tok };
    } else if (tok.type === "dangling-quote") {
      const open = tok.start;
      const end = tok.end;
      const closed = tok.closed;
      const inside = closed ? caret > open && caret < end : caret > open && caret <= end;
      if (inside) return { open, end, closed, facetTok: null };
    }
  }
  return null;
}

function parenDepthAt(tokens: readonly QueryToken[], scopeStart: number, caret: number): number {
  let depth = 0;
  for (const tok of tokens) {
    if (tok.start < scopeStart) continue;
    if (tok.start >= caret) break;
    if (tok.type === "lparen") depth += 1;
    else if (tok.type === "rparen") depth = Math.max(0, depth - 1);
  }
  return depth;
}

function isColonWordToken(tok: QueryToken): tok is Extract<QueryToken, { type: "word" }> {
  return tok.type === "word" && (tok.raw.startsWith(":") || tok.raw.startsWith("："));
}

function isWhitespaceOnly(text: string): boolean {
  return /^\s*$/.test(text);
}

function getPreviousClauseInfo(
  analysis: QueryAnalysis,
  scopeStart: number,
  beforeEnd: number,
): PreviousClauseInfo | null {
  const input = analysis.input;
  const toks = tokensInSpan(analysis.tokens, scopeStart, beforeEnd);
  if (toks.length === 0) return null;

  let endIdx = toks.length - 1;
  if (isBinaryOpToken(toks[endIdx])) {
    endIdx -= 1;
  }
  if (endIdx < 0) return null;

  const last = toks[endIdx];
  if (last.type === "lparen") return null;

  // `NOT Facet:"val"` or `NOT Facet:*`
  if (isCompletedFacetToken(last) && endIdx >= 1 && toks[endIdx - 1].type === "not") {
    const notTok = toks[endIdx - 1];
    const field = last.field as FilterFacet;
    return {
      start: notTok.start - scopeStart,
      end: last.end - scopeStart,
      negated: true,
      field,
      isGroup: false,
      rawKey: last.rawKey,
      rawClause: input.slice(last.start, last.end),
      rawFull: input.slice(notTok.start, last.end),
      rawValue: input.slice(last.valueStart, last.valueEnd),
    };
  }

  // Adjacent positive Server group: `(Server:"A" OR Server:"B")`
  if (last.type === "rparen") {
    let depth = 0;
    let openIdx = -1;
    for (let i = endIdx; i >= 0; i -= 1) {
      if (toks[i].type === "rparen") depth += 1;
      else if (toks[i].type === "lparen") {
        depth -= 1;
        if (depth === 0) {
          openIdx = i;
          break;
        }
      }
    }
    if (openIdx >= 0) {
      const inner = toks.slice(openIdx + 1, endIdx);
      let serverCount = 0;
      let valid = inner.length >= 3 && inner.length % 2 === 1;
      for (let i = 0; valid && i < inner.length; i += 1) {
        if (i % 2 === 0) {
          if (isCompletedQuotedServerToken(inner[i])) {
            serverCount += 1;
          } else {
            valid = false;
          }
        } else if (inner[i].type !== "or") {
          valid = false;
        }
      }
      if (valid && serverCount >= 2) {
        const openTok = toks[openIdx];
        const innerText = input.slice(openTok.end, last.start).trim();
        return {
          start: openTok.start - scopeStart,
          end: last.end - scopeStart,
          negated: false,
          field: "server",
          isGroup: true,
          rawKey: "Server",
          rawClause: innerText,
          rawInner: innerText,
          rawFull: input.slice(openTok.start, last.end),
          rawValue: "",
        };
      }
    }
  }

  // Positive `Facet:"val"` or `Facet:*`
  if (isCompletedFacetToken(last)) {
    const field = last.field as FilterFacet;
    return {
      start: last.start - scopeStart,
      end: last.end - scopeStart,
      negated: false,
      field,
      isGroup: false,
      rawKey: last.rawKey,
      rawClause: input.slice(last.start, last.end),
      rawFull: input.slice(last.start, last.end),
      rawValue: input.slice(last.valueStart, last.valueEnd),
    };
  }

  return null;
}

export function hasTrailingBinaryOpBeforeCaret(
  input: string,
  tokens: readonly QueryToken[],
  scopeStart: number,
  caret: number,
): boolean {
  const tok = lastTokenBefore(tokens, scopeStart, caret);
  if (!tok || !isBinaryOpToken(tok)) return false;
  return tok.end < caret && isWhitespaceOnly(input.slice(tok.end, caret));
}

export function hasCompletedSortBeforeCaret(
  tokens: readonly QueryToken[],
  scopeStart: number,
  caret: number,
): boolean {
  const tok = lastTokenBefore(tokens, scopeStart, caret);
  return Boolean(
    tok &&
      tok.type === "facet" &&
      tok.sortField !== null &&
      tok.hasValue &&
      !tok.quoted &&
      resolveSortDirection(tok.value) !== null,
  );
}

function getActiveWordAtCaret(
  input: string,
  tokens: readonly QueryToken[],
  scopeStart: number,
  caret: number,
): {
  token: string;
  start: number;
  end: number;
  tok: QueryToken | null;
  prevTok: QueryToken | null;
} {
  let prevTok: QueryToken | null = null;
  for (const tok of tokens) {
    if (tok.start < scopeStart) continue;
    if (tok.start >= caret) break;
    if (tok.end >= caret && (tok.type === "word" || isBooleanOpToken(tok))) {
      return {
        token: input.slice(tok.start, caret),
        start: tok.start,
        end: caret,
        tok,
        prevTok,
      };
    }
    prevTok = tok;
  }
  return { token: "", start: caret, end: caret, tok: null, prevTok };
}

function findLastTokenWithEndBefore(
  tokens: readonly QueryToken[],
  caret: number,
  scopeStart = 0,
): QueryToken | null {
  for (let i = tokens.length - 1; i >= 0; i -= 1) {
    const tok = tokens[i];
    if (tok.start < scopeStart) break;
    if (tok.end <= caret) return tok;
  }
  return null;
}

function findFacetTokenCoveringCaret(
  input: string,
  tokens: readonly QueryToken[],
  scopeStart: number,
  caret: number,
): FacetToken | null {
  for (const tok of tokens) {
    if (tok.start < scopeStart) continue;
    if (tok.start >= caret) break;
    if (tok.type === "facet") {
      if (caret <= tok.end) {
        return tok;
      }
      if (!tok.hasValue && !tok.quoted && isWhitespaceOnly(input.slice(tok.end, caret))) {
        return tok;
      }
    }
  }
  return null;
}

function ensureSpaceAroundOperatorsInSpan(
  input: string,
  tokens: readonly QueryToken[],
  start: number,
  end: number,
): string {
  if (end <= start) return "";
  let out = "";
  let cursor = start;
  for (const tok of tokens) {
    if (tok.start < start) continue;
    if (tok.start >= end) break;
    if (tok.end > end) break;
    if (isBooleanOpToken(tok) && tok.start > start && /["*)]/.test(input[tok.start - 1])) {
      out += input.slice(cursor, tok.start);
      out += ` ${tok.raw.toUpperCase()}`;
      cursor = tok.end;
    } else if (tok.type === "facet" && !tok.quoted && tok.value.startsWith("*")) {
      const glued = /^\*(and|or|not)$/i.exec(tok.value);
      if (glued) {
        const opStart = tok.valueStart + 1;
        out += input.slice(cursor, opStart);
        out += ` ${glued[1].toUpperCase()}`;
        cursor = tok.valueEnd;
      }
    }
  }
  out += input.slice(cursor, end);
  return out;
}

interface TextEdit {
  start: number;
  end: number;
  replacement: string;
}

function applyTextEdits(
  input: string,
  caret: number,
  edits: readonly TextEdit[],
): { nextInput: string; caret: number } {
  if (edits.length === 0) return { nextInput: input, caret };
  const sorted = [...edits].sort((a, b) => a.start - b.start || a.end - b.end);
  let out = "";
  let cursor = 0;
  let nextCaret = caret;

  for (const edit of sorted) {
    if (edit.start < cursor) continue;
    out += input.slice(cursor, edit.start);
    out += edit.replacement;
    const removed = edit.end - edit.start;
    const delta = edit.replacement.length - removed;
    if (caret >= edit.end) {
      nextCaret += delta;
    } else if (caret > edit.start) {
      nextCaret = Math.min(caret, edit.start + edit.replacement.length);
    }
    cursor = edit.end;
  }
  out += input.slice(cursor);
  return { nextInput: out, caret: Math.max(0, Math.min(nextCaret, out.length)) };
}

function extendCutLeftOverSpace(input: string, start: number, floor: number): number {
  let s = start;
  while (s > floor && /\s/.test(input[s - 1])) s -= 1;
  return s;
}

function extendCutRightOverSpace(input: string, end: number, ceil: number): number {
  let e = end;
  while (e < ceil && /\s/.test(input[e])) e += 1;
  return e;
}

function cleanupEmptyWrappers(input: string, caret: number): { nextInput: string; caret: number } {
  let out = input;
  let c = caret;

  const trimDanglingInsideFilter = (): void => {
    for (let pass = 0; pass < 6; pass += 1) {
      const analysis = analyzeQuery(out);
      const fSec = findSectionByKind(analysis.sections, "filters");
      if (!fSec) return;

      const innerTokens = tokensInSpan(analysis.tokens, fSec.contentStart, fSec.contentEnd);

      // First remove empty `()` pairs, then re-analyze before trimming dangling operators.
      const parenEdits: TextEdit[] = [];
      for (let i = 0; i + 1 < innerTokens.length; i += 1) {
        const a = innerTokens[i];
        const b = innerTokens[i + 1];
        if (a.type === "lparen" && b.type === "rparen") {
          parenEdits.push({ start: a.start, end: b.end, replacement: "" });
          i += 1;
        }
      }
      if (parenEdits.length > 0) {
        const applied = applyTextEdits(out, c, parenEdits);
        out = applied.nextInput;
        c = applied.caret;
        continue;
      }

      // Dangling binary `AND`/`OR` directly after `(` or section start, or directly before `)` or section end.
      const opEdits: TextEdit[] = [];
      for (let i = 0; i < innerTokens.length; i += 1) {
        const tok = innerTokens[i];
        if (!isBinaryOpToken(tok)) continue;
        const prev = i > 0 ? innerTokens[i - 1] : null;
        const next = i + 1 < innerTokens.length ? innerTokens[i + 1] : null;
        if (!prev || prev.type === "lparen") {
          const floor = prev ? prev.end : fSec.contentStart;
          const start = extendCutLeftOverSpace(out, tok.start, floor);
          const end = extendCutRightOverSpace(out, tok.end, fSec.contentEnd);
          opEdits.push({ start, end, replacement: "" });
        } else if (!next || next.type === "rparen") {
          const ceil = next ? next.start : fSec.contentEnd;
          const start = extendCutLeftOverSpace(out, tok.start, fSec.contentStart);
          const end = extendCutRightOverSpace(out, tok.end, ceil);
          opEdits.push({ start, end, replacement: "" });
        }
      }

      if (opEdits.length > 0) {
        const applied = applyTextEdits(out, c, opEdits);
        out = applied.nextInput;
        c = applied.caret;
        continue;
      }

      break;
    }

    // Unwrap redundant single-clause Server parentheses: `((Server:"A"))` -> `(Server:"A")`.
    const postTrim = analyzeQuery(out);
    const postFilter = findSectionByKind(postTrim.sections, "filters");
    if (!postFilter) return;
    const postInner = tokensInSpan(postTrim.tokens, postFilter.contentStart, postFilter.contentEnd);
    for (let i = 0; i + 2 < postInner.length; i += 1) {
      const lp = postInner[i];
      const mid = postInner[i + 1];
      const rp = postInner[i + 2];
      if (
        lp.type === "lparen" &&
        rp.type === "rparen" &&
        isCompletedFacetToken(mid) &&
        mid.field === "server"
      ) {
        const unwrapped = out.slice(mid.start, mid.end);
        const applied = applyTextEdits(out, c, [
          { start: lp.start, end: rp.end, replacement: unwrapped },
        ]);
        out = applied.nextInput;
        c = applied.caret;
        break;
      }
    }
  };

  trimDanglingInsideFilter();

  // Collapse empty closed section wrappers (`Filters:()`, `Sorts:()`, `筛选:()`, `排序:()`).
  let current = analyzeQuery(out);
  for (let i = current.sections.length - 1; i >= 0; i -= 1) {
    const span = current.sections[i];
    if (!span.closed) continue;
    if (out.slice(span.contentStart, span.contentEnd).trim() !== "") continue;

    const other = current.sections.find((s) => s.start !== span.start);
    if (other) {
      let cutStart = span.start;
      let cutEnd = span.end;
      const nextTok = current.tokens.find((tok) => tok.start >= span.end);
      const prevTok = findLastTokenWithEndBefore(current.tokens, span.start);
      if (
        nextTok &&
        nextTok.type === "and" &&
        isWhitespaceOnly(out.slice(span.end, nextTok.start))
      ) {
        cutEnd = extendCutRightOverSpace(out, nextTok.end, out.length);
      } else if (
        prevTok &&
        prevTok.type === "and" &&
        isWhitespaceOnly(out.slice(prevTok.end, span.start))
      ) {
        cutStart = extendCutLeftOverSpace(out, prevTok.start, 0);
      }
      out = (out.slice(0, cutStart) + out.slice(cutEnd)).trim();
      current = analyzeQuery(out);
      const remaining = findSectionByKind(current.sections, other.kind);
      c = remaining ? remaining.contentEnd : out.length;
    } else {
      out = "";
      c = 0;
      break;
    }
  }

  return { nextInput: out, caret: Math.max(0, Math.min(c, out.length)) };
}

export function analyzeEditContext(analysis: QueryAnalysis, caret: number): EditContext {
  const input = analysis.input;
  const section = findActiveSection(analysis.sections, caret);
  const after = input.slice(caret);
  const scopeStart = section ? section.contentStart : 0;
  const inNestedParens = parenDepthAt(analysis.tokens, scopeStart, caret) > 0;
  const scopeTokens = tokensInSpan(
    analysis.tokens,
    scopeStart,
    section ? section.contentEnd : input.length,
  );

  // 1. Inside `Sorts:(...)` / `排序:(...)`
  if (section && section.kind === "sorts") {
    const activeWord = getActiveWordAtCaret(input, scopeTokens, scopeStart, caret);
    if (activeWord.tok && isColonWordToken(activeWord.tok)) {
      const term = activeWord.token.slice(1);
      const prev = activeWord.prevTok;
      const isAfterCompletedSort = Boolean(
        prev &&
          prev.type === "facet" &&
          prev.sortField !== null &&
          prev.hasValue &&
          !prev.quoted &&
          resolveSortDirection(prev.value) !== null &&
          prev.end === activeWord.tok.start,
      );
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens: false,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: activeWord.start,
        tokenStart: activeWord.start,
        tokenEnd: caret,
        hasTrailingCompletedClause: isAfterCompletedSort,
      };
    }

    const facetTok = findFacetTokenCoveringCaret(input, scopeTokens, scopeStart, caret);
    if (facetTok && facetTok.sortField !== null && !facetTok.quoted) {
      const colonEnd = facetTok.start + facetTok.rawKey.length + 1;
      if (caret >= colonEnd) {
        const atValueStart = !facetTok.hasValue || caret <= facetTok.valueStart;
        const val = atValueStart ? "" : input.slice(facetTok.valueStart, caret);
        const exactDir = resolveSortDirection(val);
        if (!exactDir || (after.length > 0 && !/[\s)]/.test(after[0]))) {
          return {
            mode: "sort-value",
            section,
            explicitColon: false,
            negatedTrigger: false,
            inNestedParens: false,
            sortField: facetTok.sortField,
            rawKey: facetTok.rawKey,
            token: val,
            quoted: false,
            quoteClosed: true,
            clauseStart: facetTok.start,
            tokenStart: atValueStart ? caret : facetTok.valueStart,
            tokenEnd: caret,
            hasTrailingCompletedClause: false,
          };
        }
      }
    }

    const word = activeWord.tok && !isColonWordToken(activeWord.tok) ? activeWord.token : "";
    const start = word ? activeWord.start : caret;
    return {
      mode: "sort-field",
      section,
      explicitColon: false,
      negatedTrigger: false,
      inNestedParens: false,
      token: word,
      quoted: false,
      quoteClosed: true,
      clauseStart: start,
      tokenStart: start,
      tokenEnd: caret,
      hasTrailingCompletedClause: false,
    };
  }

  // 2. Inside quotes of a filter facet (also re-entering existing completed quotes!)
  const quoteTok = findEnclosingQuoteToken(analysis.tokens, caret);
  const quoteFacet = quoteTok?.facetTok;
  if (quoteTok && quoteFacet?.field) {
    const rawPrefix = input.slice(quoteTok.open + 1, caret);
    const fullRawInside = input.slice(
      quoteTok.open + 1,
      quoteTok.closed ? quoteTok.end - 1 : quoteTok.end,
    );
    return {
      mode: "facet-value",
      section,
      explicitColon: false,
      negatedTrigger: false,
      inNestedParens,
      field: quoteFacet.field,
      rawKey: quoteFacet.rawKey,
      token: unescapeDoubleQuoted(rawPrefix),
      quoted: true,
      quoteClosed: quoteTok.closed,
      clauseStart: quoteFacet.start,
      tokenStart: quoteTok.open,
      tokenEnd: quoteTok.end,
      hasTrailingCompletedClause: fullRawInside.length > 0,
    };
  }

  // 3. Explicit `:` / `：` command triggers (never inside double quotes).
  if (!quoteTok) {
    const activeWord = getActiveWordAtCaret(input, analysis.tokens, scopeStart, caret);
    if (activeWord.tok && isColonWordToken(activeWord.tok)) {
      const term = activeWord.token.slice(1);
      const colonStart = activeWord.tok.start;
      const prev = findLastTokenWithEndBefore(analysis.tokens, colonStart, scopeStart);

      // Explicit `not:` / `and:` / `or:` (with or without whitespace before `:`).
      if (prev && isBooleanOpToken(prev) && isWhitespaceOnly(input.slice(prev.end, colonStart))) {
        const opPrefix = prev.raw.toUpperCase() as "AND" | "OR" | "NOT";
        const isGluedOrExplicit = prev.end === colonStart || prev.end < colonStart;
        if (isGluedOrExplicit) {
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
            clauseStart: prev.start,
            tokenStart: prev.start,
            tokenEnd: caret,
            hasTrailingCompletedClause: opPrefix !== "NOT",
          };
        }
      }

      // Wildcard-glued operator colon triggers (`Mod:*not:`, `Mod:*and:`, `Mod:*or:`).
      if (
        prev &&
        prev.type === "facet" &&
        !prev.quoted &&
        prev.value.startsWith("*") &&
        isWhitespaceOnly(input.slice(prev.end, colonStart))
      ) {
        const glued = /^\*(and|or|not)$/i.exec(prev.value);
        if (glued) {
          const opPrefix = glued[1].toUpperCase() as "AND" | "OR" | "NOT";
          const opStart = prev.valueStart + 1;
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
            clauseStart: opStart,
            tokenStart: opStart,
            tokenEnd: caret,
            hasTrailingCompletedClause: opPrefix !== "NOT",
          };
        }
      }

      // Explicit `:` after completed clause (`"`, `*`, `)`) or leading `:`.
      const prevChar = colonStart > scopeStart ? input[colonStart - 1] : "";
      const afterClosedDelimiter = prevChar === '"' || prevChar === "*" || prevChar === ")";
      const hasCompleted =
        afterClosedDelimiter || Boolean(getPreviousClauseInfo(analysis, scopeStart, colonStart));
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: colonStart,
        tokenStart: colonStart,
        tokenEnd: caret,
        hasTrailingCompletedClause: hasCompleted,
      };
    }
  }

  // 4. Manually typed unquoted `Facet:` or `Facet:text` (opens value picker bare, allows space after `:`).
  const facetTok = findFacetTokenCoveringCaret(input, scopeTokens, scopeStart, caret);
  if (facetTok?.field && !facetTok.quoted && !quoteTok) {
    const colonEnd = facetTok.start + facetTok.rawKey.length + 1;
    if (caret >= colonEnd) {
      const atValueStart = !facetTok.hasValue || caret <= facetTok.valueStart;
      const val = atValueStart ? "" : input.slice(facetTok.valueStart, caret);
      if (
        !(facetTok.field === "mod" && val === "*") &&
        !(facetTok.field === "plugin" && val === "*")
      ) {
        return {
          mode: "facet-value",
          section,
          explicitColon: false,
          negatedTrigger: false,
          inNestedParens,
          field: facetTok.field,
          rawKey: facetTok.rawKey,
          token: val,
          quoted: false,
          quoteClosed: true,
          clauseStart: facetTok.start,
          tokenStart: atValueStart ? caret : facetTok.valueStart,
          tokenEnd: caret,
          hasTrailingCompletedClause: false,
        };
      }
    }
  }

  // 5. Trailing boolean operator chaining (`AND `, `OR `, `NOT `, `(` inside filter section).
  if (section && section.kind === "filters") {
    const activeWord = getActiveWordAtCaret(input, scopeTokens, scopeStart, caret);
    const word = activeWord.tok && !isColonWordToken(activeWord.tok) ? activeWord.token : "";
    const beforeEnd = word ? activeWord.start : caret;
    const prevTok = findLastTokenWithEndBefore(scopeTokens, beforeEnd, scopeStart);
    const trailingNot = Boolean(prevTok && prevTok.type === "not");
    const trailingBinary = Boolean(
      prevTok &&
        isBinaryOpToken(prevTok) &&
        prevTok.end < beforeEnd &&
        isWhitespaceOnly(input.slice(prevTok.end, beforeEnd)),
    );
    const hasTrailingOpen = Boolean(prevTok && prevTok.type === "lparen");
    const hasCompleted = Boolean(getPreviousClauseInfo(analysis, scopeStart, beforeEnd));
    const start = word ? activeWord.start : caret;
    return {
      mode: "command",
      section,
      explicitColon: false,
      negatedTrigger: trailingNot,
      operatorPrefix: trailingNot ? "NOT" : undefined,
      inNestedParens,
      token: word,
      quoted: false,
      quoteClosed: true,
      clauseStart: start,
      tokenStart: start,
      tokenEnd: caret,
      hasTrailingCompletedClause:
        hasCompleted || trailingBinary || hasTrailingOpen ? hasCompleted : false,
    };
  }

  // 6. Outside sections with trailing `AND`/`OR`/`NOT` or root `NOT ` / `NOT (`.
  if (analysis.sections.length === 0) {
    const beforeTokens = tokensInSpan(analysis.tokens, 0, caret);
    const first = beforeTokens[0];
    if (first && first.type === "not" && first.end < caret) {
      let idx = 1;
      let hasOpenParen = false;
      if (idx < beforeTokens.length && beforeTokens[idx].type === "lparen") {
        hasOpenParen = true;
        idx += 1;
      }
      if (idx === beforeTokens.length) {
        return {
          mode: "command",
          section: null,
          explicitColon: false,
          negatedTrigger: true,
          operatorPrefix: "NOT",
          inNestedParens: hasOpenParen,
          token: "",
          quoted: false,
          quoteClosed: true,
          clauseStart: caret,
          tokenStart: caret,
          tokenEnd: caret,
          hasTrailingCompletedClause: false,
        };
      }
      const trailing = beforeTokens[idx];
      if (
        idx === beforeTokens.length - 1 &&
        trailing.end === caret &&
        (trailing.type === "word" || isBooleanOpToken(trailing))
      ) {
        return {
          mode: "command",
          section: null,
          explicitColon: false,
          negatedTrigger: true,
          operatorPrefix: "NOT",
          inNestedParens: hasOpenParen,
          token: input.slice(trailing.start, caret),
          quoted: false,
          quoteClosed: true,
          clauseStart: trailing.start,
          tokenStart: trailing.start,
          tokenEnd: caret,
          hasTrailingCompletedClause: false,
        };
      }
    }
  }

  const prevOutside = findLastTokenWithEndBefore(analysis.tokens, caret, scopeStart);
  const prevBeforeParen =
    prevOutside?.type === "lparen"
      ? findLastTokenWithEndBefore(analysis.tokens, prevOutside.start, scopeStart)
      : prevOutside;
  const outsideTrailingNot = Boolean(prevBeforeParen && prevBeforeParen.type === "not");
  const outsideTrailingBinary = Boolean(
    prevOutside &&
      isBinaryOpToken(prevOutside) &&
      prevOutside.end < caret &&
      isWhitespaceOnly(input.slice(prevOutside.end, caret)),
  );
  if (analysis.sections.length > 0 && (outsideTrailingNot || outsideTrailingBinary)) {
    return {
      mode: "command",
      section: null,
      explicitColon: false,
      negatedTrigger: outsideTrailingNot,
      operatorPrefix: outsideTrailingNot ? "NOT" : undefined,
      inNestedParens: prevOutside?.type === "lparen",
      token: "",
      quoted: false,
      quoteClosed: true,
      clauseStart: caret,
      tokenStart: caret,
      tokenEnd: caret,
      hasTrailingCompletedClause: true,
    };
  }

  const rootWord = getActiveWordAtCaret(input, analysis.tokens, scopeStart, caret);
  const word = rootWord.tok ? rootWord.token : "";
  const start = word ? rootWord.start : caret;
  const prevRoot = findLastTokenWithEndBefore(analysis.tokens, start, scopeStart);
  const prevRootBeforeParen =
    prevRoot?.type === "lparen"
      ? findLastTokenWithEndBefore(analysis.tokens, prevRoot.start, scopeStart)
      : prevRoot;
  return {
    mode: "root",
    section: null,
    explicitColon: false,
    negatedTrigger: Boolean(prevRootBeforeParen && prevRootBeforeParen.type === "not"),
    inNestedParens: false,
    token: word,
    quoted: false,
    quoteClosed: true,
    clauseStart: start,
    tokenStart: start,
    tokenEnd: caret,
    hasTrailingCompletedClause: false,
  };
}

/** Overtypes closing `"` when typing `"` immediately before it inside double quotes. */
export function handleQuoteOvertype(
  analysisOrInput: QueryAnalysis | string,
  caret: number,
  selectionEnd = caret,
): { nextInput: string; caret: number } | null {
  const analysis = ensureAnalysis(analysisOrInput, caret);
  const input = analysis.input;
  if (caret !== selectionEnd) return null;
  if (input[caret] !== '"') return null;
  const qt = findEnclosingQuoteToken(analysis.tokens, caret);
  if (!qt?.closed || caret !== qt.end - 1) return null;
  return { nextInput: input, caret: caret + 1 };
}

/** Auto-capitalizes and spaces `not`/`and`/`or` (and `NOT` -> `AND NOT`) before Space outside quotes. */
export function handleOperatorAutoCapOnSpace(
  analysisOrInput: QueryAnalysis | string,
  caret: number,
): { nextInput: string; caret: number } | null {
  const analysis = ensureAnalysis(analysisOrInput, caret);
  const input = analysis.input;
  if (findEnclosingQuoteToken(analysis.tokens, caret)) return null;

  const opTok = analysis.tokens.find(
    (tok): tok is BooleanOpToken => isBooleanOpToken(tok) && tok.end === caret,
  );
  let rawOp: string;
  let opStart: number;
  if (opTok) {
    rawOp = opTok.raw;
    opStart = opTok.start;
  } else {
    // `lexer.ts` keeps `*and`/`*or`/`*not` glued inside an unquoted facet wildcard value.
    const wildcardGlued = analysis.tokens.find(
      (tok): tok is FacetToken =>
        tok.type === "facet" &&
        !tok.quoted &&
        tok.valueEnd === caret &&
        /^\*(and|or|not)$/i.test(tok.value),
    );
    if (!wildcardGlued) return null;
    rawOp = wildcardGlued.value.slice(1);
    opStart = wildcardGlued.valueStart + 1;
  }
  const op = rawOp.toUpperCase();
  const beforeOp = input.slice(0, opStart);
  const after = input.slice(caret);
  const delim = opStart > 0 ? input[opStart - 1] : "";

  if (delim === '"' || delim === "*" || delim === ")") {
    const inserted = op === "NOT" ? " AND NOT " : ` ${op} `;
    return {
      nextInput: `${beforeOp}${inserted}${after}`,
      caret: beforeOp.length + inserted.length,
    };
  }

  if (delim && /\s/.test(delim)) {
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

function wordDelete(input: string, caret: number): { nextInput: string; caret: number } {
  let i = caret;
  while (i > 0 && /\s/.test(input[i - 1])) i -= 1;
  while (i > 0 && !/[\s"():：]/.test(input[i - 1])) i -= 1;
  if (i === caret && i > 0) i = caret - 1;
  return { nextInput: `${input.slice(0, i)}${input.slice(caret)}`, caret: i };
}

function runStructuredUnitDelete(
  analysisOrInput: QueryAnalysis | string,
  selStart: number,
  selEnd: number,
  applyCleanup: boolean,
): { nextInput: string; caret: number; isUnitDelete: boolean } {
  const input = typeof analysisOrInput === "string" ? analysisOrInput : analysisOrInput.input;
  if (selStart !== selEnd) {
    return {
      nextInput: `${input.slice(0, selStart)}${input.slice(selEnd)}`,
      caret: selStart,
      isUnitDelete: false,
    };
  }
  const caret = clampCaret(input, selStart);
  if (caret === 0) return { nextInput: input, caret: 0, isUnitDelete: false };

  const analysis = ensureAnalysis(analysisOrInput, caret);
  const activeSec = findActiveSection(analysis.sections, caret);
  const scopeStart = activeSec ? activeSec.contentStart : 0;

  // 1. Empty quoted facet prefix: `Facet:"|"` -> delete `Facet:""` + preceding AND/OR (preserve NOT ).
  const qt = findEnclosingQuoteToken(analysis.tokens, caret);
  if (
    qt?.closed &&
    qt.facetTok &&
    qt.facetTok.field !== null &&
    qt.facetTok.value === "" &&
    caret === qt.open + 1 &&
    caret === qt.end - 1
  ) {
    if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: true };
    const fTok = qt.facetTok;
    const prevTok = findLastTokenWithEndBefore(analysis.tokens, fTok.start, scopeStart);
    const cutFrom =
      prevTok && isBinaryOpToken(prevTok)
        ? extendCutLeftOverSpace(input, prevTok.start, scopeStart)
        : fTok.start;
    const rawOut = `${input.slice(0, cutFrom)}${input.slice(qt.end)}`;
    const cleaned = cleanupEmptyWrappers(rawOut, cutFrom);
    return { ...cleaned, isUnitDelete: true };
  }

  // 2. Inside non-empty double quotes -> normal word delete fallback.
  if (qt) {
    if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: false };
    const wd = wordDelete(input, caret);
    return { ...wd, isUnitDelete: false };
  }

  // 3. Outside closed section boundary: `Filters:(...)|`, `Sorts:(...)|`, `筛选:(...)|`, `排序:(...)|`.
  for (const span of analysis.sections) {
    if (span.closed && caret === span.end) {
      if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: true };
      let cutStart = span.start;
      let cutEnd = span.end;
      const prevTok = findLastTokenWithEndBefore(analysis.tokens, span.start);
      const nextTok = analysis.tokens.find((tok) => tok.start >= span.end);
      if (
        prevTok &&
        prevTok.type === "and" &&
        isWhitespaceOnly(input.slice(prevTok.end, span.start))
      ) {
        cutStart = extendCutLeftOverSpace(input, prevTok.start, 0);
      } else if (
        nextTok &&
        nextTok.type === "and" &&
        isWhitespaceOnly(input.slice(span.end, nextTok.start))
      ) {
        cutEnd = extendCutRightOverSpace(input, nextTok.end, input.length);
      }
      const out = `${input.slice(0, cutStart)}${input.slice(cutEnd)}`.trim();
      return {
        nextInput: out,
        caret: Math.min(cutStart, out.length),
        isUnitDelete: true,
      };
    }
  }

  const endTok = analysis.tokens.find((tok) => tok.end === caret) ?? null;

  if (endTok?.type === "facet") {
    // 4. Completed quoted value or wildcard: `Facet:"value"|` or `Facet:*|` -> `Facet:"|"`.
    if (isCompletedFacet(endTok)) {
      if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: true };
      const cutFrom = endTok.valueStart;
      return {
        nextInput: `${input.slice(0, cutFrom)}""${input.slice(caret)}`,
        caret: cutFrom + 1,
        isUnitDelete: true,
      };
    }

    // 5. Completed sort direction: `Name:ASC|`, `名称:降序|`.
    if (
      endTok.sortField !== null &&
      endTok.hasValue &&
      !endTok.quoted &&
      resolveSortDirection(endTok.value) !== null &&
      (!activeSec || activeSec.kind === "sorts")
    ) {
      if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: true };
      const cutFrom = endTok.valueStart;
      return {
        nextInput: `${input.slice(0, cutFrom)}${input.slice(caret)}`,
        caret: cutFrom,
        isUnitDelete: true,
      };
    }

    // 6. Empty unquoted facet or sort-field prefix: `Server:|`, `Name:|`, `服务器:|`, `名称:|`.
    if (!endTok.hasValue && (endTok.field !== null || endTok.sortField !== null)) {
      if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: true };
      const prevTok = findLastTokenWithEndBefore(analysis.tokens, endTok.start, scopeStart);
      const cutFrom =
        prevTok && isBinaryOpToken(prevTok)
          ? extendCutLeftOverSpace(input, prevTok.start, scopeStart)
          : endTok.start;
      const cleaned = cleanupEmptyWrappers(
        `${input.slice(0, cutFrom)}${input.slice(caret)}`,
        cutFrom,
      );
      return { ...cleaned, isUnitDelete: true };
    }
  }

  // 7. Boolean operator boundary: `NOT |`, `AND |`, `OR |` (optional trailing space).
  const prevOpTok = findLastTokenWithEndBefore(analysis.tokens, caret, scopeStart);
  if (
    prevOpTok &&
    isBooleanOpToken(prevOpTok) &&
    isWhitespaceOnly(input.slice(prevOpTok.end, caret))
  ) {
    if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: true };
    const cutFrom = extendCutLeftOverSpace(input, prevOpTok.start, scopeStart);
    const cleaned = cleanupEmptyWrappers(
      `${input.slice(0, cutFrom)}${input.slice(caret)}`,
      cutFrom,
    );
    return { ...cleaned, isUnitDelete: true };
  }

  // 8. Mid-word fallback.
  if (!applyCleanup) return { nextInput: input, caret, isUnitDelete: false };
  const wd = wordDelete(input, caret);
  return { ...wd, isUnitDelete: false };
}

/** Step-by-step structured unit delete bound to Ctrl+Backspace / Option+Backspace. */
export function structuredUnitDelete(
  analysisOrInput: QueryAnalysis | string,
  selStart: number,
  selEnd: number,
): { nextInput: string; caret: number; isUnitDelete: boolean } {
  return runStructuredUnitDelete(analysisOrInput, selStart, selEnd, true);
}

export function isAtDeletableUnitBoundary(
  analysisOrInput: QueryAnalysis | string,
  selStart: number,
  selEnd: number,
): boolean {
  const input = typeof analysisOrInput === "string" ? analysisOrInput : analysisOrInput.input;
  if (!input || selStart !== selEnd || selStart === 0) return false;
  return runStructuredUnitDelete(analysisOrInput, selStart, selEnd, false).isUnitDelete;
}

export interface PreparedFacetHeaderEditContext {
  cleaned: string;
  fSec: QuerySection | null;
  existingInner: string;
  prevInfo: PreviousClauseInfo | null;
}

export function prepareFacetHeaderEditContext(
  analysis: QueryAnalysis,
  ctx: EditContext,
): PreparedFacetHeaderEditContext | null {
  if (ctx.section?.kind === "filters") return null;
  const existingFilter = findSectionByKind(analysis.sections, "filters");
  if (!existingFilter) return null;

  const input = analysis.input;
  let withoutTrigger = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
  if (ctx.section?.kind === "sorts") {
    withoutTrigger = cleanupEmptyWrappers(withoutTrigger, ctx.tokenStart).nextInput;
  }
  let cleanedAnalysis = analyzeQuery(withoutTrigger);
  const cleanupEdits: TextEdit[] = [];
  for (let i = 0; i + 1 < cleanedAnalysis.tokens.length; i += 1) {
    const a = cleanedAnalysis.tokens[i];
    const b = cleanedAnalysis.tokens[i + 1];
    if (a.type === "and" && b.type === "and") {
      cleanupEdits.push({
        start: a.start,
        end: extendCutRightOverSpace(withoutTrigger, a.end, b.start),
        replacement: "",
      });
    }
  }
  const lastOutside = cleanedAnalysis.tokens[cleanedAnalysis.tokens.length - 1];
  if (
    lastOutside &&
    isBooleanOpToken(lastOutside) &&
    isWhitespaceOnly(withoutTrigger.slice(lastOutside.end))
  ) {
    cleanupEdits.push({
      start: extendCutLeftOverSpace(withoutTrigger, lastOutside.start, 0),
      end: withoutTrigger.length,
      replacement: "",
    });
  }
  const cleaned =
    cleanupEdits.length > 0
      ? applyTextEdits(withoutTrigger, withoutTrigger.length, cleanupEdits).nextInput.trimEnd()
      : withoutTrigger.trimEnd();
  cleanedAnalysis = cleaned === withoutTrigger ? cleanedAnalysis : analyzeQuery(cleaned);

  const fSec = findSectionByKind(cleanedAnalysis.sections, "filters");
  if (!fSec) {
    return { cleaned, fSec: null, existingInner: "", prevInfo: null };
  }
  const rawInner = cleaned.slice(fSec.contentStart, fSec.contentEnd).trimEnd();
  const existingInner = ensureSpaceAroundOperatorsInSpan(
    cleaned,
    cleanedAnalysis.tokens,
    fSec.contentStart,
    fSec.contentStart + rawInner.length,
  );
  const prevInfo =
    existingInner === rawInner
      ? getPreviousClauseInfo(
          cleanedAnalysis,
          fSec.contentStart,
          fSec.contentStart + rawInner.length,
        )
      : getPreviousClauseInfo(analyzeQuery(existingInner), 0, existingInner.length);
  return { cleaned, fSec, existingInner, prevInfo };
}

export function buildFacetHeaderEdit(
  analysis: QueryAnalysis,
  ctx: EditContext,
  locale: Locale,
  facet: FilterFacet,
  prepared?: PreparedFacetHeaderEditContext | null,
): { nextInput: string; caret: number } {
  const input = analysis.input;
  const key = facetLabel(locale, facet);
  const inserted = `${key}:""`;
  const existingFilter = findSectionByKind(analysis.sections, "filters");
  const filterWrap = sectionWrapperLabel(locale, "filters");

  // Case 1: Caret inside existing filter section -> strictly cursor-local edit preserving wrapper.
  if (ctx.section && ctx.section.kind === "filters") {
    const inner = input.slice(ctx.section.contentStart, ctx.section.contentEnd);
    const localEnd = ctx.tokenEnd - ctx.section.contentStart;
    const rawLeft = input.slice(ctx.section.contentStart, ctx.tokenStart);
    let left = ensureSpaceAroundOperatorsInSpan(
      input,
      analysis.tokens,
      ctx.section.contentStart,
      ctx.tokenStart,
    );
    let right = inner.slice(localEnd);
    const leftTrim = left.trimEnd();
    const needsNot = ctx.negatedTrigger && !/(?:^|[\s(])NOT\s+$/i.test(left);
    const explicitBinary =
      ctx.operatorPrefix === "AND" || ctx.operatorPrefix === "OR" ? ctx.operatorPrefix : null;
    const prevInfo =
      left === rawLeft
        ? getPreviousClauseInfo(analysis, ctx.section.contentStart, ctx.tokenStart)
        : getPreviousClauseInfo(analyzeQuery(leftTrim), 0, leftTrim.length);

    let fullInsert = inserted;
    if (needsNot) {
      if (leftTrim && !leftTrim.endsWith("(") && !TRAILING_WORD_AND_OR_RE.test(leftTrim)) {
        left = `${leftTrim} AND `;
      } else if (leftTrim.endsWith("(")) {
        left = leftTrim;
      } else if (leftTrim) {
        left = `${leftTrim} `;
      }
      fullInsert = `NOT ${inserted}`;
    } else if (explicitBinary) {
      if (leftTrim && !leftTrim.endsWith("(") && !TRAILING_WORD_AND_OR_RE.test(leftTrim)) {
        left = `${leftTrim} ${explicitBinary} `;
      } else if (leftTrim && !leftTrim.endsWith("(")) {
        left = `${leftTrim} `;
      } else {
        left = leftTrim;
      }
    } else if (leftTrim && !leftTrim.endsWith("(") && !TRAILING_WORD_BOOLEAN_RE.test(leftTrim)) {
      if (facet === "server" && prevInfo && prevInfo.field === "server" && !prevInfo.negated) {
        const base = prevInfo.isGroup ? (prevInfo.rawInner ?? prevInfo.rawFull) : prevInfo.rawFull;
        left = `${leftTrim.slice(0, prevInfo.start)}(${base} OR `;
        right = `)${right}`;
      } else {
        left = `${leftTrim} AND `;
      }
    } else if (TRAILING_BOOLEAN_AFTER_DELIMITER_RE.test(leftTrim)) {
      left = `${leftTrim.replace(UPPERCASE_TRAILING_OPERATOR_RE, (m) => m.toUpperCase())} `;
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
      cleaned = cleanupEmptyWrappers(cleaned, ctx.tokenStart).nextInput;
    } else {
      cleaned = cleaned
        .replace(/^NOT\s*(?:\(\s*)?$/i, "")
        .replace(/\bnot\s*$/i, "")
        .trim();
    }
    const existingSort = findSectionByKind(analyzeQuery(cleaned).sections, "sorts");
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
  const precomputed = prepared ?? prepareFacetHeaderEditContext(analysis, ctx);
  const fSec = precomputed?.fSec ?? null;
  if (!precomputed || !fSec) {
    const nextInput = `${filterWrap}:(${body})`;
    return { nextInput, caret: `${filterWrap}:(${body}`.length - bodyCaretOffset };
  }
  const { cleaned, existingInner, prevInfo } = precomputed;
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
  analysis: QueryAnalysis,
  ctx: EditContext,
  locale: Locale,
  field: ActiveSortField,
): { nextInput: string; caret: number } {
  const input = analysis.input;
  const key = sortFieldLabel(locale, field);
  const sortWrap = sectionWrapperLabel(locale, "sorts");
  const token = `${key}:`;

  // Remove only the active trigger token at caret (collapsing emptied filter wrapper if cross-section).
  let cleaned = input;
  let cleanedSections = analysis.sections;
  if (ctx.tokenStart < ctx.tokenEnd) {
    cleaned = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
    cleaned = cleanupEmptyWrappers(cleaned, ctx.tokenStart).nextInput;
    cleanedSections = analyzeQuery(cleaned).sections;
  }

  const sSec = findSectionByKind(cleanedSections, "sorts");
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
  analysis: QueryAnalysis,
  ctx: EditContext,
  locale: Locale,
  field: ActiveSortField,
  dir: SortDir,
  rawKey?: string,
): { nextInput: string; caret: number } {
  const input = analysis.input;
  const key = rawKey ?? sortFieldLabel(locale, field);
  const dirText = sortDirectionLabel(locale, dir);
  const clause = `${key}:${dirText}`;
  const sortWrap = sectionWrapperLabel(locale, "sorts");
  const sSec = findSectionByKind(analysis.sections, "sorts");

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
  analysis: QueryAnalysis,
  editCtx: EditContext,
  facet: FilterFacet,
  rawValue: string,
  isWildcard: boolean,
): { nextInput: string; caret: number } {
  const input = ctx.inputValue;
  const formattedVal = isWildcard ? "*" : formatQuotedQueryValue(rawValue);
  const key = editCtx.rawKey ?? facetLabel(ctx.locale, facet);
  const clause = `${key}:${formattedVal}`;
  const filterWrap = sectionWrapperLabel(ctx.locale, "filters");

  // Root mod row completion wraps immediately into `Filters:(Mod:"...")` / `筛选:(模组:"...")`.
  if (editCtx.mode === "root") {
    const trimmedLeft = input.slice(0, editCtx.tokenStart).trimEnd();
    const hasNot = /(?:^|[\s(])not$/i.test(trimmedLeft);
    const finalClause = hasNot ? `NOT ${clause}` : clause;
    const sSec = findSectionByKind(analysis.sections, "sorts");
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

  const prev = getPreviousClauseInfo(analysis, beforeStart, editCtx.clauseStart);
  const prevTok = findLastTokenWithEndBefore(analysis.tokens, editCtx.clauseStart, beforeStart);
  const explicitConn = prevTok && isBinaryOpToken(prevTok) ? prevTok.raw.toUpperCase() : null;
  const hasExplicitOr = explicitConn === "OR";
  const hasExplicitNot = Boolean(prevTok && prevTok.type === "not");
  const trailingGap =
    afterClause.length > 0 && !/^\s/.test(afterClause) && !afterClause.startsWith(")") ? " " : "";

  let nextInner: string;
  let caretLocal: number;

  if (
    !hasExplicitNot &&
    !explicitConn &&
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
    let normBefore = ensureSpaceAroundOperatorsInSpan(
      input,
      analysis.tokens,
      beforeStart,
      editCtx.clauseStart,
    ).replace(/(?:^|[\s"*)])(and|or|not)(\s*)$/i, (full, op: string, sp: string) =>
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
