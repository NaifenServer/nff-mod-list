import type { ActiveSortField, CommandCategory, FilterFacet, SortDir } from "../ordering.js";

export type QueryToken =
  | { type: "lparen"; start: number; end: number; raw: string }
  | { type: "rparen"; start: number; end: number; raw: string }
  | { type: "and"; start: number; end: number; raw: string }
  | { type: "or"; start: number; end: number; raw: string }
  | { type: "not"; start: number; end: number; raw: string }
  | { type: "dropped-binary"; start: number; end: number; raw: string }
  | { type: "dropped-negation"; start: number; end: number; raw: string }
  | {
      type: "facet";
      start: number;
      end: number;
      rawKey: string;
      field: FilterFacet | null;
      sortField: ActiveSortField | null;
      categoryAlias: CommandCategory | null;
      value: string;
      valueStart: number;
      valueEnd: number;
      quoted: boolean;
      quoteClosed: boolean;
      wildcard: boolean;
      singleQuoted: boolean;
      hasValue: boolean;
    }
  | {
      type: "single-quote";
      start: number;
      end: number;
      raw: string;
    }
  | {
      type: "dangling-quote";
      start: number;
      end: number;
      raw: string;
      value: string;
      closed: boolean;
    }
  | {
      type: "word";
      start: number;
      end: number;
      raw: string;
    };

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
  readonly input: string;
  readonly tokens: readonly QueryToken[];
  readonly sections: readonly QuerySection[];
  readonly filterSection: QuerySection | null;
  readonly sortSection: QuerySection | null;
  readonly plan: QueryPlan;
  readonly diagnostics: readonly QueryDiagnostic[];
  readonly hardDiagnostics: readonly QueryDiagnostic[];
  readonly hasHardErrors: boolean;
  readonly primaryError: QueryDiagnostic | null;
  readonly extraErrorCount: number;
  readonly applyQuery: string;
}
