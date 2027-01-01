import { resolveSortDirection } from "./aliases.js";
import { autoCloseTrailingQuery, canonicalizeQueryForApply } from "./apply.js";
import { combineAnd, parseFilterTokens } from "./internal/filterParser.js";
import { lexQuerySegment } from "./internal/lexer.js";
import { parseSortSectionTokens } from "./internal/sortParser.js";
import { findQuerySections } from "./sections.js";
import type { QueryAnalysis, QueryDiagnostic, QueryNode, QueryPlan, QueryToken } from "./types.js";

function selectPrimaryDiagnostic(
  diagnostics: readonly QueryDiagnostic[],
  caret?: number,
): QueryDiagnostic | null {
  if (diagnostics.length === 0) return null;
  if (caret === undefined) return diagnostics[0];

  let best = diagnostics[0];
  let bestDist =
    caret >= best.start && caret <= best.end
      ? 0
      : Math.min(Math.abs(caret - best.start), Math.abs(caret - best.end));

  for (let i = 1; i < diagnostics.length; i += 1) {
    const candidate = diagnostics[i];
    const dist =
      caret >= candidate.start && caret <= candidate.end
        ? 0
        : Math.min(Math.abs(caret - candidate.start), Math.abs(caret - candidate.end));
    if (dist < bestDist || (dist === bestDist && candidate.start < best.start)) {
      best = candidate;
      bestDist = dist;
    }
  }
  return best;
}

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
  const allTokens: QueryToken[] = [];
  const outsideTokens: QueryToken[] = [];
  let filter: QueryNode | null = null;
  let sort: QueryPlan["sort"] = null;
  let cursor = 0;

  const processOutsideChunk = (start: number, end: number): void => {
    if (end <= start) return;
    const chunkTokens = lexQuerySegment(input, start, end);
    allTokens.push(...chunkTokens);
    // Flag operator glued to preceding closed section: `Filters:(Server:"A")AND ...`.
    if (
      chunkTokens.length > 0 &&
      start > 0 &&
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
      start > 0 &&
      end < input.length
    ) {
      return;
    }
    outsideTokens.push(...chunkTokens);
  };

  for (const section of sections) {
    processOutsideChunk(cursor, section.start);
    if (section.contentStart > section.start) {
      allTokens.push(...lexQuerySegment(input, section.start, section.contentStart));
    }
    const innerTokens = lexQuerySegment(input, section.contentStart, section.contentEnd);
    allTokens.push(...innerTokens);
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
    if (section.closed) {
      allTokens.push({ type: "rparen", start: section.contentEnd, end: section.end, raw: ")" });
    } else {
      diagnostics.push({
        code: "unmatchedCloseParen",
        tier: "auto-closable",
        start: section.contentStart - 1,
        end: section.contentStart,
      });
    }
    cursor = section.end;
  }
  processOutsideChunk(cursor, input.length);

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
  for (const token of allTokens) {
    Object.freeze(token);
  }
  for (const section of sections) {
    Object.freeze(section);
  }
  for (const diagnostic of diagnostics) {
    Object.freeze(diagnostic);
  }
  const frozenTokens = Object.freeze(allTokens);
  const frozenSections = Object.freeze(sections);
  const frozenDiagnostics = Object.freeze(diagnostics);
  const frozenHardDiagnostics = Object.freeze(hardDiagnostics);
  const frozenPlan = Object.freeze({ filter, sort });

  return Object.freeze({
    input,
    tokens: frozenTokens,
    sections: frozenSections,
    filterSection: frozenSections.find((s) => s.kind === "filters") ?? null,
    sortSection: frozenSections.find((s) => s.kind === "sorts") ?? null,
    plan: frozenPlan,
    diagnostics: frozenDiagnostics,
    hardDiagnostics: frozenHardDiagnostics,
    hasHardErrors: frozenHardDiagnostics.length > 0,
    primaryError,
    extraErrorCount: Math.max(0, frozenHardDiagnostics.length - 1),
    applyQuery: canonicalizeQueryForApply(input),
  });
}

export function parseQueryPlan(input: string): QueryPlan {
  const closed = autoCloseTrailingQuery(input);
  return analyzeQuery(closed, undefined, { forApply: true }).plan;
}
