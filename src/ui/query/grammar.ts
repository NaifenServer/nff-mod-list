import type { ActiveSortField, SortDir } from "../../domain/ordering.js";
import { resolveSortDirection, resolveSortField } from "../../domain/query/aliases.js";

/** Shared syntax fragments for cursor-local query editing and highlighting. */
export const QUERY_KEY_PATTERN = "[A-Za-z\\u4e00-\\u9fa5]+";
export const QUOTE_BODY_PATTERN = '(?:\\\\.|[^"\\\\])*';
export const QUOTED_VALUE_PATTERN = `"${QUOTE_BODY_PATTERN}"`;
export const FACET_VALUE_PATTERN = `(?:${QUOTED_VALUE_PATTERN}|\\*)`;
export const UNQUOTED_VALUE_PATTERN = '[^\\s():："]*';

const TRAILING_NOT_RE = /(?:^|[\s("*)])NOT\s+$/i;
const TRAILING_BINARY_OPERATOR_RE = /(?:[\s"*)])(?:AND|OR)\s+$/i;
const TRAILING_FACET_CLAUSE_RE = new RegExp(`(${QUERY_KEY_PATTERN})[:：](${FACET_VALUE_PATTERN})$`);
const TRAILING_SORT_CLAUSE_RE = new RegExp(`(${QUERY_KEY_PATTERN})[:：]([^\\s():："]+)$`);
const TRAILING_SORT_VALUE_RE = new RegExp(
  `(${QUERY_KEY_PATTERN})[:：]\\s*(${UNQUOTED_VALUE_PATTERN})$`,
);
const TRAILING_SORT_CLAUSE_COLON_RE = new RegExp(
  `(${QUERY_KEY_PATTERN})[:：]([^\\s():："]+)[:：](${UNQUOTED_VALUE_PATTERN})$`,
);
const TRAILING_WORD_RE = new RegExp(`(${UNQUOTED_VALUE_PATTERN})$`);

export interface TrailingFacetClauseMatch {
  index: number;
  raw: string;
  rawKey: string;
  rawValue: string;
}

export interface TrailingSortClauseMatch {
  index: number;
  raw: string;
  rawKey: string;
  rawValue: string;
}

export interface TrailingSortValueMatch {
  index: number;
  raw: string;
  rawKey: string;
  rawValue: string;
}

export interface TrailingSortClauseColonMatch {
  index: number;
  raw: string;
  rawDirection: string;
  rawKey: string;
  rawTerm: string;
}

export function hasTrailingNot(text: string): boolean {
  return TRAILING_NOT_RE.test(text);
}

export function hasTrailingBinaryOperator(text: string): boolean {
  return TRAILING_BINARY_OPERATOR_RE.test(text);
}

export function matchTrailingFacetClause(text: string): TrailingFacetClauseMatch | null {
  const match = TRAILING_FACET_CLAUSE_RE.exec(text);
  if (!match) return null;
  return { index: match.index, raw: match[0], rawKey: match[1], rawValue: match[2] };
}

export function matchTrailingSortClause(text: string): TrailingSortClauseMatch | null {
  const match = TRAILING_SORT_CLAUSE_RE.exec(text);
  if (!match) return null;
  return { index: match.index, raw: match[0], rawKey: match[1], rawValue: match[2] };
}

export function matchTrailingSortValue(text: string): TrailingSortValueMatch | null {
  const match = TRAILING_SORT_VALUE_RE.exec(text);
  if (!match) return null;
  return { index: match.index, raw: match[0], rawKey: match[1], rawValue: match[2] };
}

export function matchTrailingSortClauseColon(text: string): TrailingSortClauseColonMatch | null {
  const match = TRAILING_SORT_CLAUSE_COLON_RE.exec(text);
  if (!match) return null;
  return {
    index: match.index,
    raw: match[0],
    rawKey: match[1],
    rawDirection: match[2],
    rawTerm: match[3],
  };
}

export function trailingWord(text: string): string {
  const match = TRAILING_WORD_RE.exec(text);
  return match ? match[1] : "";
}

export function resolveSortPair(
  rawKey: string,
  rawValue: string,
): { field: ActiveSortField; dir: SortDir } | null {
  const field = resolveSortField(rawKey);
  const dir = resolveSortDirection(rawValue);
  return field && dir ? { field, dir } : null;
}
