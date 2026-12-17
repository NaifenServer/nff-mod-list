import {
  resolveQueryField,
  resolveQuerySectionKind,
  resolveSortField,
} from "../../domain/query.js";

export type QuerySegmentKind = "plain" | "section" | "specifier" | "operator" | "paren";

export interface QuerySegment {
  kind: QuerySegmentKind;
  text: string;
  colorIndex?: 0 | 1 | 2 | 3;
}

/**
 * Returns the rendered segment index whose right edge or interior contains `caret`, preferring the
 * token the caret just left. Plain text and the start of the input return -1, so values do not get
 * a token highlight.
 */
export function querySegmentIndexAt(segments: readonly QuerySegment[], caret: number): number {
  let offset = 0;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const end = offset + segment.text.length;
    if (segment.kind !== "plain" && caret > offset && caret <= end) return index;
    offset = end;
  }
  return -1;
}

export function matchingParenSegmentIndex(
  segments: readonly QuerySegment[],
  activeIndex: number,
): number {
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

export function queryActiveSegmentIndexes(
  segments: readonly QuerySegment[],
  caret: number,
): number[] {
  let offset = 0;
  let boundaryParen = -1;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    const end = offset + segment.text.length;
    if (segment.kind === "paren" && (caret === offset || caret === end)) {
      boundaryParen = index;
      break;
    }
    offset = end;
  }

  const active = boundaryParen >= 0 ? boundaryParen : querySegmentIndexAt(segments, caret);
  if (active < 0) return [];
  const pair = matchingParenSegmentIndex(segments, active);
  return pair >= 0 ? [active, pair] : [active];
}

type ColorIndex = 0 | 1 | 2 | 3;

const BASE_COLOR: Record<Exclude<QuerySegmentKind, "plain">, ColorIndex> = {
  section: 0,
  specifier: 1,
  operator: 2,
  paren: 3,
};

const KEY_PATTERN = /^([^\s()[\]"':：]+)([:：])/;
const OPERATOR_PATTERN = /^(?:AND|OR|NOT|&&|\|\|)(?=$|[\s()])/i;
const KEY_BOUNDARY = /[\s()]/;

function classifyKey(key: string): Exclude<QuerySegmentKind, "plain"> | null {
  if (resolveQueryField(key) !== null) return "specifier";
  if (resolveSortField(key) !== null) return "specifier";
  return resolveQuerySectionKind(key) !== null ? "section" : null;
}

/**
 * Splits a query string into renderable segments: enough to decorate `Filters:`/`Sorts:` sections,
 * `field:` specifiers, boolean operators and grouping parens without touching words inside quoted
 * values or unknown keys. Non-plain segments carry a `colorIndex` so each rendered token can be
 * painted with its own hue; adjacent tokens always receive different indexes.
 */
export function tokenizeQueryHighlight(input: string): QuerySegment[] {
  const segments: QuerySegment[] = [];

  const push = (kind: QuerySegmentKind, text: string): void => {
    if (!text) return;
    const last = segments[segments.length - 1];
    if (last && last.kind === kind && kind !== "paren") {
      last.text += text;
      return;
    }
    segments.push({ kind, text });
  };

  let index = 0;
  while (index < input.length) {
    const char = input[index];
    if (char === '"' || char === "'") {
      let close = index + 1;
      while (close < input.length && input[close] !== char) close += 1;
      const end = close < input.length ? close + 1 : input.length;
      push("plain", input.slice(index, end));
      index = end;
      continue;
    }
    if (char === "(" || char === ")") {
      push("paren", char);
      index += 1;
      continue;
    }
    if (index === 0 || KEY_BOUNDARY.test(input[index - 1])) {
      const keyMatch = KEY_PATTERN.exec(input.slice(index));
      if (keyMatch) {
        const kind = classifyKey(keyMatch[1]);
        if (kind) {
          push(kind, keyMatch[0]);
          index += keyMatch[0].length;
          continue;
        }
      }
    }
    if (index === 0 || KEY_BOUNDARY.test(input[index - 1])) {
      const operatorMatch = OPERATOR_PATTERN.exec(input.slice(index));
      if (operatorMatch) {
        push("operator", operatorMatch[0]);
        index += operatorMatch[0].length;
        continue;
      }
    }
    push("plain", char);
    index += 1;
  }

  let previousColor: ColorIndex | null = null;
  for (const segment of segments) {
    if (segment.kind === "plain") continue;
    let color = BASE_COLOR[segment.kind];
    while (previousColor !== null && color === previousColor) {
      color = ((color + 1) % 4) as ColorIndex;
    }
    segment.colorIndex = color;
    previousColor = color;
  }

  return segments;
}
