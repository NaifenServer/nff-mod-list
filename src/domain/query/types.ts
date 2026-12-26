import type { ActiveSortField, FilterFacet, SortDir } from "../ordering.js";

export type QuerySectionKind = "filters" | "sorts";

export interface QuerySection {
  kind: QuerySectionKind;
  start: number;
  end: number;
  contentStart: number;
  contentEnd: number;
  closed: boolean;
}

export interface QueryPlan {
  filter: QueryNode | null;
  sort: { field: ActiveSortField; dir: SortDir } | null;
}

export type QueryNode =
  | { type: "and"; left: QueryNode; right: QueryNode }
  | { type: "or"; left: QueryNode; right: QueryNode }
  | { type: "not"; operand: QueryNode }
  | { type: "field"; field: FilterFacet; rawKey: string; value: string; wildcard?: boolean };

export type QueryDiagnosticCode =
  | "droppedNegationPrefix"
  | "droppedBinaryOperator"
  | "singleQuotedValue"
  | "unquotedValue"
  | "unknownFacet"
  | "unknownSortField"
  | "invalidSortDirection"
  | "unmatchedCloseParen"
  | "unclosedQuote"
  | "incompleteExpression"
  | "bareWordInFilter"
  | "emptyValue";

export type QueryDiagnosticTier = "immediate" | "defer-at-caret" | "auto-closable";

export interface QueryDiagnostic {
  code: QueryDiagnosticCode;
  tier: QueryDiagnosticTier;
  start: number;
  end: number;
  params?: Record<string, string>;
}

export interface QueryAnalysis {
  plan: QueryPlan;
  sections: QuerySection[];
  diagnostics: QueryDiagnostic[];
  hardDiagnostics: QueryDiagnostic[];
  hasHardErrors: boolean;
  primaryError: QueryDiagnostic | null;
  extraErrorCount: number;
}
