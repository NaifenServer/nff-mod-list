import { resolveQueryField, resolveQuerySectionKind, resolveSortField } from "./aliases.js";
import type { QueryToken } from "./lexer.js";
import type { QueryDiagnostic, QueryNode } from "./types.js";

function isAtEndOfInput(input: string, index: number): boolean {
  return input.slice(index).trim().length === 0;
}

export function combineAnd(left: QueryNode | null, right: QueryNode | null): QueryNode | null {
  if (!left) return right;
  if (!right) return left;
  return { type: "and", left, right };
}

export function recordDroppedToken(token: QueryToken, diagnostics: QueryDiagnostic[]): boolean {
  if (token.type === "dropped-binary") {
    diagnostics.push({
      code: "droppedBinaryOperator",
      tier: "immediate",
      start: token.start,
      end: token.end,
      params: { op: token.raw },
    });
    return true;
  }
  if (token.type === "dropped-negation") {
    diagnostics.push({
      code: "droppedNegationPrefix",
      tier: "immediate",
      start: token.start,
      end: token.end,
      params: { op: token.raw },
    });
    return true;
  }
  if (token.type === "single-quote") {
    diagnostics.push({
      code: "singleQuotedValue",
      tier: "immediate",
      start: token.start,
      end: token.end,
    });
    return true;
  }
  return false;
}

export function parseFilterTokens(
  input: string,
  tokens: readonly QueryToken[],
  options: { inSection: boolean; allowUnwrappedRootSearch: boolean; sectionEnd?: number },
  diagnostics: QueryDiagnostic[],
): QueryNode | null {
  const isTrailingInScope = (index: number): boolean => {
    if (options.sectionEnd !== undefined) {
      return input.slice(index, options.sectionEnd).trim().length === 0;
    }
    return isAtEndOfInput(input, index);
  };
  if (tokens.length === 0) return null;

  let pos = 0;

  const peek = (offset = 0): QueryToken | undefined => tokens[pos + offset];
  const consume = (): QueryToken | undefined => {
    const token = tokens[pos];
    pos += 1;
    return token;
  };

  function isBinaryToken(token: QueryToken | undefined): boolean {
    return token?.type === "and" || token?.type === "or";
  }

  function canStartPrimary(token: QueryToken | undefined): boolean {
    if (!token) return false;
    return (
      token.type === "lparen" ||
      token.type === "not" ||
      token.type === "facet" ||
      token.type === "word"
    );
  }

  const isColonTrigger = (
    token: QueryToken | undefined,
  ): token is Extract<QueryToken, { type: "word" }> =>
    token?.type === "word" && (token.raw.startsWith(":") || token.raw.startsWith("："));

  const isDisallowedZeroSpace = (prev: QueryToken | undefined, cur: QueryToken): boolean => {
    if (!prev || prev.end !== cur.start) return false;
    if (prev.type === "lparen" || cur.type === "rparen") return false;
    if (isColonTrigger(cur)) return false;
    if (prev.type === "not" && cur.type === "lparen") return false;
    return true;
  };

  const recordZeroSpaceIfNeeded = (prev: QueryToken | undefined, cur: QueryToken): void => {
    if (!prev || !isDisallowedZeroSpace(prev, cur)) return;
    let end = cur.end;
    if (
      (cur.type === "and" || cur.type === "or" || cur.type === "not") &&
      isColonTrigger(tokens[pos + 1])
    ) {
      end = tokens[pos + 1].end;
    }
    const opLabel =
      cur.type === "and" || cur.type === "or" || cur.type === "not"
        ? cur.raw.toUpperCase()
        : input.slice(cur.start, cur.end);
    diagnostics.push({
      code: "incompleteExpression",
      tier: "defer-at-caret",
      start: cur.start,
      end,
      params: { op: opLabel },
    });
  };

  function parseOr(): QueryNode | null {
    let left = parseAnd();
    while (true) {
      const op = peek();
      if (!op || (op.type !== "or" && op.type !== "dropped-binary")) break;
      const prev = pos > 0 ? tokens[pos - 1] : undefined;
      if (op.type === "or") {
        recordZeroSpaceIfNeeded(prev, op);
      }
      consume();
      if (op.type === "dropped-binary") {
        recordDroppedToken(op, diagnostics);
        const right = parseAnd();
        left = combineAnd(left, right);
        continue;
      }

      const next = peek();
      if (!left) {
        diagnostics.push({
          code: "incompleteExpression",
          tier: "immediate",
          start: op.start,
          end: op.end,
          params: { op: op.raw.toUpperCase() },
        });
      } else if (isColonTrigger(next)) {
        diagnostics.push({
          code: "incompleteExpression",
          tier: "defer-at-caret",
          start: op.start,
          end: next.end,
          params: { op: op.raw.toUpperCase() },
        });
      } else if (!next || next.type === "rparen" || isBinaryToken(next)) {
        const atTrailing = !next && isTrailingInScope(op.end);
        diagnostics.push({
          code: "incompleteExpression",
          tier:
            next && isBinaryToken(next)
              ? "immediate"
              : next
                ? "immediate"
                : atTrailing
                  ? "defer-at-caret"
                  : "immediate",
          start: op.start,
          end: op.end,
          params: { op: op.raw.toUpperCase() },
        });
      }

      const right = parseAnd();
      if (!left) {
        left = right;
      } else if (right) {
        left = { type: "or", left, right };
      }
    }
    return left;
  }

  function parseAnd(): QueryNode | null {
    let left = parseNot();
    while (true) {
      const next = peek();
      if (!next) break;
      if (next.type === "and") {
        const prev = pos > 0 ? tokens[pos - 1] : undefined;
        recordZeroSpaceIfNeeded(prev, next);
        consume();
        const after = peek();
        if (!left) {
          diagnostics.push({
            code: "incompleteExpression",
            tier: "immediate",
            start: next.start,
            end: next.end,
            params: { op: next.raw.toUpperCase() },
          });
        } else if (isColonTrigger(after)) {
          diagnostics.push({
            code: "incompleteExpression",
            tier: "defer-at-caret",
            start: next.start,
            end: after.end,
            params: { op: next.raw.toUpperCase() },
          });
        } else if (!after || after.type === "rparen" || isBinaryToken(after)) {
          const atTrailing = !after && isTrailingInScope(next.end);
          diagnostics.push({
            code: "incompleteExpression",
            tier:
              after && isBinaryToken(after)
                ? "immediate"
                : after
                  ? "immediate"
                  : atTrailing
                    ? "defer-at-caret"
                    : "immediate",
            start: next.start,
            end: next.end,
            params: { op: next.raw.toUpperCase() },
          });
        }
        const right = parseNot();
        left = combineAnd(left, right);
        continue;
      }
      if (next.type === "dropped-binary") {
        consume();
        recordDroppedToken(next, diagnostics);
        const right = parseNot();
        left = combineAnd(left, right);
        continue;
      }
      if (canStartPrimary(next)) {
        const prev = pos > 0 ? tokens[pos - 1] : undefined;
        recordZeroSpaceIfNeeded(prev, next);
        const right = parseNot();
        left = combineAnd(left, right);
        continue;
      }
      break;
    }
    return left;
  }

  function parseNot(): QueryNode | null {
    const next = peek();
    if (next?.type === "not") {
      const prev = pos > 0 ? tokens[pos - 1] : undefined;
      recordZeroSpaceIfNeeded(prev, next);
      consume();
      const after = peek();
      if (isColonTrigger(after)) {
        diagnostics.push({
          code: "incompleteExpression",
          tier: "defer-at-caret",
          start: next.start,
          end: after.end,
          params: { op: next.raw.toUpperCase() },
        });
        consume();
        return null;
      }
      if (!after || after.type === "rparen" || isBinaryToken(after)) {
        if (!options.allowUnwrappedRootSearch || after !== undefined) {
          const atTrailing = !after && isTrailingInScope(next.end);
          diagnostics.push({
            code: "incompleteExpression",
            tier: after ? "immediate" : atTrailing ? "defer-at-caret" : "immediate",
            start: next.start,
            end: next.end,
            params: { op: next.raw.toUpperCase() },
          });
        }
        return null;
      }
      recordZeroSpaceIfNeeded(next, after);
      const operand = parseNot();
      return operand ? { type: "not", operand } : null;
    }
    if (next?.type === "dropped-negation") {
      consume();
      recordDroppedToken(next, diagnostics);
      // Consume the attached negated operand without turning it into a positive predicate.
      parsePrimary();
      return null;
    }
    return parsePrimary();
  }

  function parseFacetToken(token: Extract<QueryToken, { type: "facet" }>): QueryNode | null {
    if (!token.field) {
      // Allow command categories (`Actions:`, `Filters:`, `Sorts:`) and sort fields (`Name:`) at root.
      if (!options.inSection && (token.categoryAlias !== null || token.sortField !== null)) {
        return null;
      }
      diagnostics.push({
        code: "unknownFacet",
        tier: "immediate",
        start: token.start,
        end: token.end,
        params: { key: token.rawKey },
      });
      return null;
    }

    if (token.singleQuoted) {
      diagnostics.push({
        code: "singleQuotedValue",
        tier: "immediate",
        start: token.valueStart,
        end: token.valueEnd,
      });
      return null;
    }

    if (!token.hasValue) {
      diagnostics.push({
        code: "emptyValue",
        tier: "defer-at-caret",
        start: token.start,
        end: token.end,
        params: { key: token.rawKey },
      });
      return null;
    }

    if (token.wildcard && (token.field === "mod" || token.field === "plugin")) {
      return {
        type: "field",
        field: token.field,
        rawKey: token.rawKey,
        value: "*",
        wildcard: true,
      };
    }

    if (!token.quoted) {
      diagnostics.push({
        code: "unquotedValue",
        tier: "defer-at-caret",
        start: token.valueStart,
        end: token.valueEnd,
      });
      return null;
    }

    if (!token.quoteClosed) {
      const canAutoClose = isAtEndOfInput(input, token.valueEnd);
      // Detect interior unclosed quote: e.g. `Mod:"Lithium AND Side:Client)` or swallowed section.
      const hasSwallowedClause = (val: string): boolean => {
        const opFacet = /\s+(?:AND|OR|NOT)\s+(?:NOT\s+)?([A-Za-z\u4e00-\u9fa5]+)[:：]/gi;
        for (const match of val.matchAll(opFacet)) {
          const key = match[1];
          if (
            resolveQueryField(key) !== null ||
            resolveSortField(key) !== null ||
            resolveQuerySectionKind(key) !== null
          ) {
            return true;
          }
        }
        const sectionAfterClose = /\)\s*(?:AND\s+)?([A-Za-z\u4e00-\u9fa5]+)\s*[:：]\s*\(/gi;
        for (const match of val.matchAll(sectionAfterClose)) {
          if (resolveQuerySectionKind(match[1]) !== null) return true;
        }
        return false;
      };
      const isSimpleTrailing = canAutoClose && !hasSwallowedClause(token.value);
      diagnostics.push({
        code: "unclosedQuote",
        tier: isSimpleTrailing ? "auto-closable" : "immediate",
        start: token.valueStart,
        end: token.valueEnd,
      });
      if (!isSimpleTrailing) {
        return null;
      }
      const cleaned = token.value.trim();
      if (!cleaned) {
        diagnostics.push({
          code: "emptyValue",
          tier: "defer-at-caret",
          start: token.valueStart,
          end: token.valueEnd,
          params: { key: token.rawKey },
        });
        return null;
      }
      return { type: "field", field: token.field, rawKey: token.rawKey, value: cleaned };
    }

    if (token.value.trim().length === 0) {
      diagnostics.push({
        code: "emptyValue",
        tier: "defer-at-caret",
        start: token.valueStart,
        end: token.valueEnd,
        params: { key: token.rawKey },
      });
      return null;
    }

    return {
      type: "field",
      field: token.field,
      rawKey: token.rawKey,
      value: token.value,
    };
  }

  function parsePrimary(): QueryNode | null {
    const next = peek();
    if (!next) return null;

    if (next.type === "lparen") {
      const lparen = consume();
      if (!lparen) return null;
      const inner = parseOr();
      if (peek()?.type === "rparen") {
        consume();
      } else {
        const trailingUnclosed =
          isAtEndOfInput(input, lparen.end) ||
          inner !== null ||
          tokens.slice(pos).every((t) => t.type === "lparen");
        diagnostics.push({
          code: "unmatchedCloseParen",
          tier: trailingUnclosed ? "auto-closable" : "immediate",
          start: lparen.start,
          end: lparen.end,
        });
      }
      return inner;
    }

    if (next.type === "facet") {
      consume();
      return parseFacetToken(next);
    }

    if (
      next.type === "dropped-binary" ||
      next.type === "dropped-negation" ||
      next.type === "single-quote"
    ) {
      consume();
      recordDroppedToken(next, diagnostics);
      return null;
    }

    if (next.type === "dangling-quote") {
      consume();
      if (!next.closed) {
        diagnostics.push({
          code: "unclosedQuote",
          tier: "immediate",
          start: next.start,
          end: next.end,
        });
      } else if (options.inSection) {
        diagnostics.push({
          code: "bareWordInFilter",
          tier: "defer-at-caret",
          start: next.start,
          end: next.end,
          params: { word: next.raw },
        });
      }
      return null;
    }

    if (next.type === "rparen") {
      consume();
      diagnostics.push({
        code: "unmatchedCloseParen",
        tier: "immediate",
        start: next.start,
        end: next.end,
      });
      return null;
    }

    if (next.type === "and" || next.type === "or") {
      consume();
      diagnostics.push({
        code: "incompleteExpression",
        tier: "immediate",
        start: next.start,
        end: next.end,
        params: { op: next.raw.toUpperCase() },
      });
      return null;
    }

    if (next.type === "word") {
      consume();
      if (next.raw.startsWith(":") || next.raw.startsWith("：")) {
        return null;
      }
      if (options.inSection) {
        diagnostics.push({
          code: "bareWordInFilter",
          tier: "defer-at-caret",
          start: next.start,
          end: next.end,
          params: { word: next.raw },
        });
      }
      return null;
    }

    return null;
  }

  let root = parseOr();
  while (pos < tokens.length) {
    const before = pos;
    const extra = parseOr();
    if (extra) {
      root = combineAnd(root, extra);
    }
    if (pos === before) {
      const stray = tokens[pos];
      if (stray) recordDroppedToken(stray, diagnostics);
      pos += 1;
    }
  }
  return root;
}
