import { t } from "../../i18n/messages.js";
import type { Locale } from "../../i18n/locale.js";
import type { QueryDiagnostic } from "./types.js";

export function formatQueryDiagnostic(diagnostic: QueryDiagnostic, locale: Locale): string {
  const params = diagnostic.params ?? {};
  switch (diagnostic.code) {
    case "droppedNegationPrefix":
      return t(locale, "palette.errDroppedNegation", { op: params.op ?? "" });
    case "droppedBinaryOperator":
      return t(locale, "palette.errDroppedBinaryOp", { op: params.op ?? "" });
    case "singleQuotedValue":
      return t(locale, "palette.errSingleQuotes");
    case "unquotedValue":
      return t(locale, "palette.errUnquotedValue");
    case "unknownFacet":
      return t(locale, "palette.errUnknownFacet", { key: params.key ?? "" });
    case "unknownSortField":
      return t(locale, "palette.errUnknownSortField", { key: params.key ?? "" });
    case "invalidSortDirection":
      return t(locale, "palette.errInvalidSortDirection", { value: params.value ?? "" });
    case "unmatchedCloseParen":
      return t(locale, "palette.errUnmatchedParen");
    case "unclosedQuote":
      return t(locale, "palette.errUnclosedQuote");
    case "incompleteExpression":
      return t(locale, "palette.errIncompleteExpr", { op: params.op ?? "" });
    case "bareWordInFilter":
      return t(locale, "palette.errBareWord", { word: params.word ?? "" });
    case "emptyValue":
      return t(locale, "palette.errEmptyValue", { key: params.key ?? "" });
  }
}
