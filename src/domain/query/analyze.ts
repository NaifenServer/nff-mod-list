import { resolveSortDirection } from "./aliases.js";
import { autoCloseTrailingQuery } from "./apply.js";
import { selectPrimaryDiagnostic } from "./diagnostics.js";
import { combineAnd, parseFilterTokens } from "./filterParser.js";
import type { QueryToken } from "./lexer.js";
import { lexQuerySegment } from "./lexer.js";
import { findQuerySections } from "./sections.js";
import { parseSortSectionTokens } from "./sortParser.js";
import type { QueryAnalysis, QueryDiagnostic, QueryNode, QueryPlan } from "./types.js";

function parseRootSortToken(tokens: readonly QueryToken[]): QueryPlan["sort"] {
  if (tokens.length !== 1) return null;
  const only = tokens[0];
  if (only.type !== "facet" || !only.sortField || !only.hasValue || only.quoted) return null;
  const dir = resolveSortDirection(only.value);
  return dir ? { field: only.sortField, dir } : null;
}

function isSimpleRootBareText(tokens: readonly QueryToken[]): boolean {
  if (tokens.length === 0) return false;
  return tokens.every(
    (tok) => tok.type === "word" || tok.type === "not" || tok.type === "and" || tok.type === "or",
  );
}

export function analyzeQuery(
  input: string,
  caret?: number,
  options?: { forApply?: boolean },
): QueryAnalysis {
  const forApply = options?.forApply ?? false;
  const sections = findQuerySections(input);
  const diagnostics: QueryDiagnostic[] = [];
  let filter: QueryNode | null = null;
  let sort: QueryPlan["sort"] = null;
  let cursor = 0;

  const outsideChunks: Array<{ start: number; end: number }> = [];
  for (const section of sections) {
    if (section.start > cursor) {
      outsideChunks.push({ start: cursor, end: section.start });
    }
    const innerTokens = lexQuerySegment(input, section.contentStart, section.contentEnd);
    if (section.kind === "filters") {
      if (innerTokens.length > 0) {
        filter = combineAnd(
          filter,
          parseFilterTokens(
            input,
            innerTokens,
            { inSection: true, allowUnwrappedRootSearch: false, sectionEnd: section.contentEnd },
            diagnostics,
          ),
        );
      }
    } else if (innerTokens.length > 0) {
      sort = parseSortSectionTokens(innerTokens, diagnostics) ?? sort;
    }
    if (!section.closed) {
      diagnostics.push({
        code: "unmatchedCloseParen",
        tier: "auto-closable",
        start: section.contentStart - 1,
        end: section.contentStart,
      });
    }
    cursor = section.end;
  }
  if (cursor < input.length) {
    outsideChunks.push({ start: cursor, end: input.length });
  }

  const outsideTokens: QueryToken[] = [];
  for (const chunk of outsideChunks) {
    const chunkTokens = lexQuerySegment(input, chunk.start, chunk.end);
    // Flag operator glued to preceding closed section: `Filters:(Server:"A")AND ...`.
    if (
      chunkTokens.length > 0 &&
      chunk.start > 0 &&
      sections.some((s) => s.closed && s.end === chunkTokens[0].start) &&
      (chunkTokens[0].type === "and" ||
        chunkTokens[0].type === "or" ||
        chunkTokens[0].type === "not")
    ) {
      const first = chunkTokens[0];
      const nextTok = chunkTokens[1];
      const isTrigger =
        nextTok?.type === "word" && (nextTok.raw.startsWith(":") || nextTok.raw.startsWith("："));
      diagnostics.push({
        code: "incompleteExpression",
        tier: "defer-at-caret",
        start: first.start,
        end: isTrigger && nextTok ? nextTok.end : first.end,
        params: { op: first.raw.toUpperCase() },
      });
    }
    // Drop a lone joining `AND` between closed top-level sections.
    if (
      sections.length > 0 &&
      chunkTokens.length === 1 &&
      chunkTokens[0].type === "and" &&
      chunk.start > 0 &&
      chunk.end < input.length
    ) {
      continue;
    }
    outsideTokens.push(...chunkTokens);
  }

  if (outsideTokens.length > 0) {
    const rootSort = sections.length === 0 ? parseRootSortToken(outsideTokens) : null;
    if (rootSort) {
      sort = rootSort;
    } else if (sections.length === 0 && isSimpleRootBareText(outsideTokens)) {
      // Plain root bare text runs Command Palette search mode without hard errors.
      filter = null;
    } else {
      filter = combineAnd(
        filter,
        parseFilterTokens(
          input,
          outsideTokens,
          { inSection: false, allowUnwrappedRootSearch: sections.length === 0 },
          diagnostics,
        ),
      );
    }
  }

  // Filter out `auto-closable` and active-at-caret `defer-at-caret` errors from `hardDiagnostics`.
  const isCaretInDeferredDiagnostic = (d: QueryDiagnostic): boolean => {
    if (caret === undefined) return false;
    // Closed empty double quotes (`Facet:""`) only defer while the caret is strictly inside `""`.
    const isClosedEmptyQuotes =
      d.code === "emptyValue" &&
      d.end - d.start >= 2 &&
      input[d.start] === '"' &&
      input[d.end - 1] === '"';
    if (isClosedEmptyQuotes) {
      return caret > d.start && caret < d.end;
    }
    if (caret >= d.start && caret <= d.end) return true;
    // Allow trailing whitespace right after a dangling operator or unquoted empty `Facet:`.
    if (
      (d.code === "incompleteExpression" || d.code === "emptyValue") &&
      caret > d.end &&
      /^\s+$/.test(input.slice(d.end, caret))
    ) {
      return true;
    }
    return false;
  };
  const hardDiagnostics = diagnostics
    .filter((d) => {
      if (d.tier === "auto-closable") return false;
      if (d.tier === "defer-at-caret") {
        if (forApply) return true;
        if (isCaretInDeferredDiagnostic(d)) return false;
      }
      return true;
    })
    .sort((a, b) => a.start - b.start || a.end - b.end);

  const primaryError = selectPrimaryDiagnostic(hardDiagnostics, caret);
  return {
    plan: { filter, sort },
    sections,
    diagnostics,
    hardDiagnostics,
    hasHardErrors: hardDiagnostics.length > 0,
    primaryError,
    extraErrorCount: Math.max(0, hardDiagnostics.length - 1),
  };
}

export function parseQueryPlan(input: string): QueryPlan {
  const closed = autoCloseTrailingQuery(input);
  return analyzeQuery(closed, undefined, { forApply: true }).plan;
}

export function parseSearchQuery(input: string): QueryNode | null {
  return parseQueryPlan(input).filter;
}
