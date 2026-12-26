import { resolveQueryField, resolveSortField } from "../../domain/query/aliases.js";
import { findQuerySections } from "../../domain/query/sections.js";
import { cleanupEmptyWrappers } from "./cleanup.js";
import {
  matchTrailingFacetClause,
  matchTrailingSortClause,
  QUERY_KEY_PATTERN,
  resolveSortPair,
} from "./grammar.js";
import { clampCaret, findActiveSection, isInsideDoubleQuotes } from "./text.js";

const EMPTY_QUOTED_FACET_RE = new RegExp(
  `((?:\\s+(?:AND|OR)\\s+)?)(${QUERY_KEY_PATTERN})[:：]"$`,
  "i",
);
const EMPTY_FIELD_PREFIX_RE = new RegExp(
  `((?:\\s+(?:AND|OR)\\s+)?)(${QUERY_KEY_PATTERN})[:：]$`,
  "i",
);
const TRAILING_OPERATOR_RE = /(\s*)(NOT|AND|OR)(\s*)$/i;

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
  const emptyQuotedM = EMPTY_QUOTED_FACET_RE.exec(before);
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
  const valEndM = matchTrailingFacetClause(before);
  if (valEndM && resolveQueryField(valEndM.rawKey) !== null) {
    const cutFrom = caret - valEndM.rawValue.length;
    return {
      nextInput: `${input.slice(0, cutFrom)}""${after}`,
      caret: cutFrom + 1,
      isUnitDelete: true,
    };
  }

  // 5. Completed sort direction: `Name:ASC|`, `名称:降序|`.
  const sortEndM = matchTrailingSortClause(before);
  if (sortEndM && resolveSortPair(sortEndM.rawKey, sortEndM.rawValue)) {
    const activeSec = findActiveSection(input, caret);
    if (!activeSec || activeSec.kind === "sorts") {
      const cutFrom = caret - sortEndM.rawValue.length;
      return {
        nextInput: `${input.slice(0, cutFrom)}${after}`,
        caret: cutFrom,
        isUnitDelete: true,
      };
    }
  }

  // 6. Empty unquoted facet or sort-field prefix: `Server:|`, `Name:|`, `服务器:|`, `名称:|`.
  const prefixM = EMPTY_FIELD_PREFIX_RE.exec(before);
  if (
    prefixM &&
    (resolveQueryField(prefixM[2]) !== null || resolveSortField(prefixM[2]) !== null)
  ) {
    const cutFrom = caret - prefixM[0].length;
    const cleaned = cleanupEmptyWrappers(`${input.slice(0, cutFrom)}${after}`, cutFrom);
    return { ...cleaned, isUnitDelete: true };
  }

  // 7. Boolean operator boundary: `NOT |`, `AND |`, `OR |` (optional trailing space).
  const opM = TRAILING_OPERATOR_RE.exec(before);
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
