import {
  resolveQueryField,
  resolveQuerySectionKind,
  resolveSortDirection,
  resolveSortField,
} from "../../domain/query/aliases.js";
import { analyzeQuery } from "../../domain/query/analyze.js";
import type { QueryAnalysis, QuerySection } from "../../domain/query/types.js";

export type QuerySegmentKind =
  | "plain"
  | "section"
  | "specifier"
  | "operator"
  | "paren"
  | "valueKeyword"
  | "error";

export interface QuerySegment {
  kind: QuerySegmentKind;
  text: string;
  colorIndex?: 0 | 1 | 2 | 3;
}

type StructuralKind = "section" | "specifier" | "operator" | "paren";
type ColorIndex = 0 | 1 | 2 | 3;

function isStructuralKind(kind: QuerySegmentKind): kind is StructuralKind {
  return kind === "section" || kind === "specifier" || kind === "operator" || kind === "paren";
}

function overlayErrorSpans(
  segments: readonly QuerySegment[],
  spans: ReadonlyArray<{ start: number; end: number }>,
): QuerySegment[] {
  if (spans.length === 0) return [...segments];

  const merged: Array<{ start: number; end: number }> = [];
  for (const span of spans) {
    if (span.end <= span.start) continue;
    const prev = merged[merged.length - 1];
    if (prev && span.start <= prev.end) {
      prev.end = Math.max(prev.end, span.end);
    } else {
      merged.push({ start: span.start, end: span.end });
    }
  }
  if (merged.length === 0) return [...segments];

  const result: QuerySegment[] = [];
  let offset = 0;
  let spanIdx = 0;

  for (const segment of segments) {
    const segStart = offset;
    const segEnd = offset + segment.text.length;
    let cursor = segStart;

    while (spanIdx < merged.length && merged[spanIdx].end <= segStart) {
      spanIdx += 1;
    }

    let localIdx = spanIdx;
    while (localIdx < merged.length && merged[localIdx].start < segEnd) {
      const span = merged[localIdx];
      const errStart = Math.max(segStart, span.start);
      const errEnd = Math.min(segEnd, span.end);
      if (errStart > cursor) {
        result.push({
          kind: segment.kind,
          text: segment.text.slice(cursor - segStart, errStart - segStart),
        });
      }
      if (errEnd > errStart) {
        const errText = segment.text.slice(errStart - segStart, errEnd - segStart);
        const last = result[result.length - 1];
        if (last && last.kind === "error") {
          last.text += errText;
        } else {
          result.push({ kind: "error", text: errText });
        }
      }
      cursor = errEnd;
      if (span.end <= segEnd) {
        localIdx += 1;
      } else {
        break;
      }
    }

    if (cursor < segEnd) {
      result.push({
        kind: segment.kind,
        text: segment.text.slice(cursor - segStart),
      });
    }
    offset = segEnd;
  }

  return result;
}

export function querySegmentClass(segment: QuerySegment, active = false): string | undefined {
  if (segment.kind === "plain") return undefined;
  if (segment.kind === "valueKeyword") {
    return active
      ? "queryToken queryTokenValueKeyword queryTokenActive"
      : "queryToken queryTokenValueKeyword";
  }
  if (segment.kind === "error") {
    return active ? "queryToken queryTokenError queryTokenActive" : "queryToken queryTokenError";
  }
  const color = segment.colorIndex ?? 0;
  return active
    ? `queryToken queryToken${color} queryTokenActive`
    : `queryToken queryToken${color}`;
}

/**
 * Returns the rendered segment index whose right edge or interior contains `caret`, preferring the
 * token the caret just left. Plain text and the start of the input return -1.
 */
function querySegmentIndexAt(segments: readonly QuerySegment[], caret: number): number {
  let offset = 0;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const end = offset + segment.text.length;
    if (segment.kind !== "plain" && caret > offset && caret <= end) return index;
    offset = end;
  }
  return -1;
}

function matchingParenSegmentIndex(segments: readonly QuerySegment[], activeIndex: number): number {
  const active = segments[activeIndex];
  if (active?.kind !== "paren") return -1;

  if (active.text === "(") {
    let depth = 0;
    for (let index = activeIndex + 1; index < segments.length; index += 1) {
      const segment = segments[index];
      if (segment.kind !== "paren") continue;
      if (segment.text === "(") {
        depth += 1;
      } else if (segment.text === ")") {
        if (depth === 0) return index;
        depth -= 1;
      }
    }
    return -1;
  }

  if (active.text === ")") {
    let depth = 0;
    for (let index = activeIndex - 1; index >= 0; index -= 1) {
      const segment = segments[index];
      if (segment.kind !== "paren") continue;
      if (segment.text === ")") {
        depth += 1;
      } else if (segment.text === "(") {
        if (depth === 0) return index;
        depth -= 1;
      }
    }
  }

  return -1;
}

function findOwningSpecifierIndex(segments: readonly QuerySegment[], quotedIndex: number): number {
  for (let index = quotedIndex - 1; index >= 0; index -= 1) {
    const segment = segments[index];
    if (segment.kind === "specifier") return index;
    if (segment.kind === "plain" && /^\s*$/.test(segment.text)) continue;
    return -1;
  }
  return -1;
}

export function queryActiveSegmentIndexes(
  segments: readonly QuerySegment[],
  caret: number,
): number[] {
  let offset = 0;
  let boundaryParen = -1;
  let quotedOwner = -1;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const end = offset + segment.text.length;
    if (segment.kind === "paren" && (caret === offset || caret === end)) {
      boundaryParen = index;
      break;
    }
    if (segment.kind === "plain" && segment.text.startsWith('"')) {
      const isClosed = segment.text.length >= 2 && segment.text.endsWith('"');
      const inside = isClosed ? caret > offset && caret < end : caret > offset && caret <= end;
      if (inside) {
        quotedOwner = findOwningSpecifierIndex(segments, index);
      }
    }
    offset = end;
  }

  if (boundaryParen >= 0) {
    const pair = matchingParenSegmentIndex(segments, boundaryParen);
    return pair >= 0 ? [boundaryParen, pair] : [boundaryParen];
  }
  if (quotedOwner >= 0) {
    return [quotedOwner];
  }

  const active = querySegmentIndexAt(segments, caret);
  if (active < 0) return [];
  const pair = matchingParenSegmentIndex(segments, active);
  return pair >= 0 ? [active, pair] : [active];
}

const BASE_COLOR: Record<StructuralKind, ColorIndex> = {
  section: 0,
  specifier: 1,
  operator: 2,
  paren: 3,
};

const KEY_BOUNDARY = /[\s()]/;

function classifyKey(key: string): { kind: "section" | "specifier"; rawKey: string } | null {
  if (resolveQueryField(key) !== null) return { kind: "specifier", rawKey: key };
  if (resolveSortField(key) !== null) return { kind: "specifier", rawKey: key };
  if (resolveQuerySectionKind(key) !== null) return { kind: "section", rawKey: key };
  return null;
}

function isInsideSortSection(sections: readonly QuerySection[], index: number): boolean {
  return sections.some(
    (section) =>
      section.kind === "sorts" && index >= section.contentStart && index <= section.contentEnd,
  );
}

/**
 * Renders a precomputed `QueryAnalysis` snapshot into syntax-highlighted segments without
 * re-lexing or re-analyzing the query: decorates `Filters:`/`Sorts:`/`筛选:`/`排序:` sections,
 * `field:` specifiers, canonical `NOT`/`AND`/`OR` operators, grouping parens, muted
 * `valueKeyword` tokens (`*` wildcards and valid sort directions), and paint-only `error` spans.
 * Adjacent structural tokens always receive distinct color indexes from the 4-bucket palette.
 */
export function highlightAnalyzedQuery(analysis: QueryAnalysis): QuerySegment[] {
  const input = analysis.input;
  if (!input) return [];

  const sections = analysis.sections;
  const rawSegments: QuerySegment[] = [];

  const push = (kind: QuerySegmentKind, text: string): void => {
    if (!text) return;
    const last = rawSegments[rawSegments.length - 1];
    if (last && last.kind === kind && kind !== "paren" && kind !== "plain") {
      last.text += text;
      return;
    }
    if (
      last &&
      last.kind === "plain" &&
      kind === "plain" &&
      !text.startsWith('"') &&
      !last.text.startsWith('"')
    ) {
      last.text += text;
      return;
    }
    rawSegments.push({ kind, text });
  };

  let cursor = 0;

  for (const tok of analysis.tokens) {
    if (tok.start > cursor) {
      push("plain", input.slice(cursor, tok.start));
    }

    if (tok.type === "lparen" || tok.type === "rparen") {
      push("paren", tok.raw);
    } else if (tok.type === "and" || tok.type === "or" || tok.type === "not") {
      if (tok.start === 0 || KEY_BOUNDARY.test(input[tok.start - 1])) {
        push("operator", tok.raw);
      } else {
        push("plain", tok.raw);
      }
    } else if (tok.type === "facet") {
      const colonEnd = tok.start + tok.rawKey.length + 1;
      const keyClassified =
        tok.start === 0 || KEY_BOUNDARY.test(input[tok.start - 1]) ? classifyKey(tok.rawKey) : null;
      if (!keyClassified) {
        push("plain", input.slice(tok.start, tok.end));
      } else if (keyClassified.kind === "section") {
        push("section", input.slice(tok.start, colonEnd));
        if (tok.end > colonEnd) {
          push("plain", input.slice(colonEnd, tok.end));
        }
      } else {
        push("specifier", input.slice(tok.start, colonEnd));
        if (tok.hasValue) {
          if (tok.valueStart > colonEnd) {
            push("plain", input.slice(colonEnd, tok.valueStart));
          }
          const valText = input.slice(tok.valueStart, tok.valueEnd);
          const inFilterContext = sections.some(
            (s) =>
              s.kind === "filters" &&
              tok.valueStart >= s.contentStart &&
              tok.valueStart <= s.contentEnd,
          );
          const inSortContext =
            isInsideSortSection(sections, tok.valueStart) || sections.length === 0;
          if (tok.wildcard && (tok.field === "mod" || tok.field === "plugin")) {
            rawSegments.push({ kind: "valueKeyword", text: "*" });
          } else if (
            !tok.quoted &&
            !tok.singleQuoted &&
            tok.sortField !== null &&
            resolveSortDirection(tok.value) !== null &&
            inSortContext &&
            !inFilterContext
          ) {
            rawSegments.push({ kind: "valueKeyword", text: valText });
          } else if (tok.quoted) {
            // Keep double-quoted values as standalone plain segments for queryActiveSegmentIndexes.
            rawSegments.push({ kind: "plain", text: valText });
          } else {
            push("plain", valText);
          }
        }
      }
    } else if (tok.type === "dangling-quote") {
      rawSegments.push({ kind: "plain", text: tok.raw });
    } else {
      push("plain", tok.raw);
    }

    cursor = tok.end;
  }

  if (cursor < input.length) {
    push("plain", input.slice(cursor));
  }

  const withErrors = overlayErrorSpans(
    rawSegments,
    analysis.hardDiagnostics.map((d) => ({ start: d.start, end: d.end })),
  );

  let previousColor: ColorIndex | null = null;
  for (const segment of withErrors) {
    if (!isStructuralKind(segment.kind)) continue;
    let color = BASE_COLOR[segment.kind];
    while (previousColor !== null && color === previousColor) {
      color = ((color + 1) % 4) as ColorIndex;
    }
    segment.colorIndex = color;
    previousColor = color;
  }

  return withErrors;
}

export function tokenizeQueryHighlight(input: string, caret?: number): QuerySegment[] {
  if (!input) return [];
  return highlightAnalyzedQuery(analyzeQuery(input, caret));
}
