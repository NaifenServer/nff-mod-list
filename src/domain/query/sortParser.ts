import type { ActiveSortField, SortDir } from "../ordering.js";
import { isSortDirectionPrefix, resolveSortDirection } from "./aliases.js";
import { recordDroppedToken } from "./filterParser.js";
import type { QueryToken } from "./lexer.js";
import type { QueryDiagnostic } from "./types.js";

export function parseSortSectionTokens(
  tokens: readonly QueryToken[],
  diagnostics: QueryDiagnostic[],
): { field: ActiveSortField; dir: SortDir } | null {
  let sort: { field: ActiveSortField; dir: SortDir } | null = null;
  for (const token of tokens) {
    if (token.type === "and") {
      continue;
    }
    if (recordDroppedToken(token, diagnostics)) {
      continue;
    }
    if (token.type === "lparen") {
      diagnostics.push({
        code: "invalidSortDirection",
        tier: "immediate",
        start: token.start,
        end: token.end,
        params: { value: token.raw },
      });
      continue;
    }
    if (token.type === "dangling-quote") {
      if (!token.closed) {
        diagnostics.push({
          code: "unclosedQuote",
          tier: "immediate",
          start: token.start,
          end: token.end,
        });
      } else {
        diagnostics.push({
          code: "invalidSortDirection",
          tier: "immediate",
          start: token.start,
          end: token.end,
          params: { value: token.raw },
        });
      }
      continue;
    }
    if (token.type === "rparen") {
      diagnostics.push({
        code: "unmatchedCloseParen",
        tier: "immediate",
        start: token.start,
        end: token.end,
      });
      continue;
    }
    if (token.type === "facet") {
      if (!token.sortField) {
        diagnostics.push({
          code: "unknownSortField",
          tier: "immediate",
          start: token.start,
          end: token.end,
          params: { key: token.rawKey },
        });
        continue;
      }
      if (token.singleQuoted) {
        diagnostics.push({
          code: "singleQuotedValue",
          tier: "immediate",
          start: token.valueStart,
          end: token.valueEnd,
        });
        continue;
      }
      if (!token.hasValue) {
        diagnostics.push({
          code: "invalidSortDirection",
          tier: "defer-at-caret",
          start: token.start,
          end: token.end,
          params: { value: "" },
        });
        continue;
      }
      if (token.quoted) {
        diagnostics.push({
          code: "invalidSortDirection",
          tier: "immediate",
          start: token.valueStart,
          end: token.valueEnd,
          params: { value: token.value },
        });
        continue;
      }
      const dir = resolveSortDirection(token.value);
      if (!dir) {
        diagnostics.push({
          code: "invalidSortDirection",
          tier: isSortDirectionPrefix(token.value) ? "defer-at-caret" : "immediate",
          start: token.valueStart,
          end: token.valueEnd,
          params: { value: token.value },
        });
        continue;
      }
      sort = { field: token.sortField, dir };
      continue;
    }
    if (token.type === "word") {
      if (token.raw.startsWith(":") || token.raw.startsWith("：")) {
        continue;
      }
      diagnostics.push({
        code: "invalidSortDirection",
        tier: "immediate",
        start: token.start,
        end: token.end,
        params: { value: token.raw },
      });
      continue;
    }
    if (token.type === "or" || token.type === "not") {
      diagnostics.push({
        code: "incompleteExpression",
        tier: "immediate",
        start: token.start,
        end: token.end,
        params: { op: token.raw.toUpperCase() },
      });
    }
  }
  return sort;
}
