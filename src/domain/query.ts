import { DEFAULT_LOCALE, t, translateCategory, translateSideTag } from "../i18n/index.js";
import { getModDescriptionDisplay, getModDisplayNames, getServerDisplayName } from "./localize.js";
import {
  type ActiveSortField,
  CANONICAL_CATEGORY_KEYS,
  COMMAND_CATEGORY_ORDER,
  type CommandCategory,
  FILTER_FACET_ORDER,
  type FilterFacet,
  type Locale,
  type ModItem,
  normalizeCategoryKey,
  type ServerCatalog,
  SIDE_FACET_ORDER,
  type SideTag,
  type SortDir,
} from "./schema.js";
import { getSideTags } from "./side.js";

export type QueryField = FilterFacet;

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
  | { type: "field"; field: QueryField; rawKey: string; value: string; wildcard?: boolean };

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

const FIELD_ALIASES: Record<string, QueryField> = {
  side: "side",
  端侧: "side",
  端测: "side",
  端: "side",
  category: "category",
  categories: "category",
  cat: "category",
  分类: "category",
  类别: "category",
  类: "category",
  server: "server",
  srv: "server",
  服务器: "server",
  服: "server",
  mod: "mod",
  mods: "mod",
  模组: "mod",
  plugin: "plugin",
  plugins: "plugin",
  插件: "plugin",
};

const SIDE_ALIASES: Record<string, SideTag> = {
  server: "server",
  "server-side": "server",
  serverside: "server",
  server_side: "server",
  server_only: "server",
  "server-only": "server",
  服务端: "server",
  仅服务端: "server",
  双端: "server",
  双端必需: "server",
  服: "server",
  client: "client",
  "client-side": "client",
  clientside: "client",
  client_side: "client",
  client_only: "client",
  "client-only": "client",
  client_optional: "client",
  客户端: "client",
  仅客户端: "client",
  客户端可选: "client",
  客: "client",
  unknown: "unknown",
  未知: "unknown",
  未知端侧: "unknown",
  待确认: "unknown",
};

const COMMAND_CATEGORY_ALIASES: Record<string, CommandCategory> = {
  action: "actions",
  actions: "actions",
  快捷操作: "actions",
  操作: "actions",
  sort: "sorts",
  sorts: "sorts",
  排序: "sorts",
  排序器: "sorts",
  filter: "filters",
  filters: "filters",
  过滤器: "filters",
  筛选: "filters",
  筛选器: "filters",
};

const SORT_FIELD_ALIASES: Record<string, ActiveSortField> = {
  name: "name",
  名称: "name",
  side: "side",
  端侧: "side",
  端测: "side",
};

const SORT_DIRECTION_ALIASES: Record<string, SortDir> = {
  asc: "asc",
  升序: "asc",
  升: "asc",
  desc: "desc",
  dsc: "desc",
  降序: "desc",
  降: "desc",
};

function groupAliases<K extends string>(
  table: Record<string, K>,
  keys: readonly K[],
): Record<K, readonly string[]> {
  const grouped = {} as Record<K, string[]>;
  for (const key of keys) {
    grouped[key] = [];
  }
  for (const [alias, target] of Object.entries(table)) {
    grouped[target].push(alias);
  }
  return grouped;
}

export const FIELD_ALIAS_LIST: Record<QueryField, readonly string[]> = groupAliases(
  FIELD_ALIASES,
  FILTER_FACET_ORDER,
);

export const COMMAND_CATEGORY_ALIAS_LIST: Record<CommandCategory, readonly string[]> = groupAliases(
  COMMAND_CATEGORY_ALIASES,
  COMMAND_CATEGORY_ORDER,
);

export const SORT_DIRECTION_ALIAS_LIST: Record<SortDir, readonly string[]> = groupAliases(
  SORT_DIRECTION_ALIASES,
  ["asc", "desc"],
);

export function resolveQueryField(rawKey: string): QueryField | null {
  return FIELD_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveSortField(raw: string): ActiveSortField | null {
  return SORT_FIELD_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function resolveSortDirection(raw: string): SortDir | null {
  return SORT_DIRECTION_ALIASES[raw.trim().toLowerCase()] ?? null;
}

function isSortDirectionPrefix(raw: string): boolean {
  const lower = raw.trim().toLowerCase();
  if (!lower) return true;
  return Object.keys(SORT_DIRECTION_ALIASES).some((alias) => alias.startsWith(lower));
}

export function resolveSideAlias(rawValue: string): SideTag | null {
  return SIDE_ALIASES[rawValue.trim().toLowerCase()] ?? null;
}

export function resolveCommandCategoryAlias(rawKey: string): CommandCategory | null {
  return COMMAND_CATEGORY_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveQuerySectionKind(rawKey: string): QuerySectionKind | null {
  const category = resolveCommandCategoryAlias(rawKey);
  return category === "filters" || category === "sorts" ? category : null;
}

export function findFirstColonIndex(raw: string): number {
  const asciiIdx = raw.indexOf(":");
  const fullWidthIdx = raw.indexOf("：");
  if (asciiIdx !== -1 && fullWidthIdx !== -1) {
    return Math.min(asciiIdx, fullWidthIdx);
  }
  return Math.max(asciiIdx, fullWidthIdx);
}

function matchSectionHeader(
  input: string,
  index: number,
): { kind: QuerySectionKind; contentStart: number } | null {
  if (index > 0 && !/[\s()&|,;]/.test(input[index - 1])) return null;
  let cursor = index;
  while (cursor < input.length && !/[\s:：()"']/.test(input[cursor])) cursor += 1;
  if (cursor === index) return null;
  const kind = resolveQuerySectionKind(input.slice(index, cursor));
  if (!kind) return null;
  while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
  if (input[cursor] !== ":" && input[cursor] !== "：") return null;
  cursor += 1;
  while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
  if (input[cursor] !== "(") return null;
  return { kind, contentStart: cursor + 1 };
}

/** Finds top-level section wrappers (`Filters:(...)`, `Sorts:(...)`, `筛选:(...)`, `排序:(...)`). */
export function findQuerySections(input: string): QuerySection[] {
  const sections: QuerySection[] = [];
  let depth = 0;
  let inDoubleQuote = false;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (inDoubleQuote) {
      if (ch === "\\" && i + 1 < input.length) {
        i += 2;
        continue;
      }
      if (ch === '"') inDoubleQuote = false;
      i += 1;
      continue;
    }
    if (ch === '"') {
      inDoubleQuote = true;
      i += 1;
      continue;
    }
    if (ch === "(") {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }

    const header = depth === 0 ? matchSectionHeader(input, i) : null;
    if (!header) {
      i += 1;
      continue;
    }

    let nested = 1;
    let innerQuote = false;
    let cursor = header.contentStart;
    let closed = false;
    while (cursor < input.length) {
      const cur = input[cursor];
      if (innerQuote) {
        if (cur === "\\" && cursor + 1 < input.length) {
          cursor += 2;
          continue;
        }
        if (cur === '"') innerQuote = false;
        cursor += 1;
        continue;
      }
      if (cur === '"') {
        innerQuote = true;
        cursor += 1;
        continue;
      }
      if (cur === "(") {
        nested += 1;
        cursor += 1;
        continue;
      }
      if (cur === ")") {
        nested -= 1;
        if (nested === 0) {
          closed = true;
          break;
        }
      }
      cursor += 1;
    }

    const contentEnd = closed ? cursor : input.length;
    sections.push({
      kind: header.kind,
      start: i,
      end: closed ? cursor + 1 : input.length,
      contentStart: header.contentStart,
      contentEnd,
      closed,
    });
    i = closed ? cursor + 1 : input.length;
  }

  return sections;
}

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
      field: QueryField | null;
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

export function readDoubleQuotedSpan(
  input: string,
  start: number,
  limit = input.length,
): { end: number; value: string; closed: boolean } {
  let i = start + 1;
  let value = "";
  while (i < limit) {
    const ch = input[i];
    if (ch === "\\" && i + 1 < limit) {
      value += input[i + 1];
      i += 2;
      continue;
    }
    if (ch === '"') {
      return { end: i + 1, value, closed: true };
    }
    value += ch;
    i += 1;
  }
  return { end: limit, value, closed: false };
}

function readSingleQuoted(input: string, start: number, limit: number): number {
  let i = start + 1;
  while (i < limit) {
    if (input[i] === "\\" && i + 1 < limit) {
      i += 2;
      continue;
    }
    if (input[i] === "'") {
      return i + 1;
    }
    i += 1;
  }
  return limit;
}

export function lexQuerySegment(input: string, offset = 0, limit = input.length): QueryToken[] {
  const tokens: QueryToken[] = [];
  let i = offset;

  while (i < limit) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen", start: i, end: i + 1, raw: "(" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen", start: i, end: i + 1, raw: ")" });
      i += 1;
      continue;
    }

    if (ch === "&" && input[i + 1] === "&") {
      tokens.push({ type: "dropped-binary", start: i, end: i + 2, raw: "&&" });
      i += 2;
      continue;
    }
    if (ch === "|" && input[i + 1] === "|") {
      tokens.push({ type: "dropped-binary", start: i, end: i + 2, raw: "||" });
      i += 2;
      continue;
    }

    if (ch === "-" || ch === "!") {
      const start = i;
      const op = ch;
      tokens.push({ type: "dropped-negation", start, end: start + 1, raw: op });
      i += 1;
      continue;
    }

    if (ch === "'") {
      const end = readSingleQuoted(input, i, limit);
      tokens.push({ type: "single-quote", start: i, end, raw: input.slice(i, end) });
      i = end;
      continue;
    }

    if (ch === '"') {
      const quoted = readDoubleQuotedSpan(input, i, limit);
      tokens.push({
        type: "dangling-quote",
        start: i,
        end: quoted.end,
        raw: input.slice(i, quoted.end),
        value: quoted.value,
        closed: quoted.closed,
      });
      i = quoted.end;
      continue;
    }

    const start = i;
    while (i < limit && !/[\s():："'&|]/.test(input[i])) {
      i += 1;
    }

    // Handle lone `&` or `|` as a word character so loops always advance.
    if (i === start && (input[i] === "&" || input[i] === "|")) {
      i += 1;
    }

    // Key:value / Key：value token (treat NOT:/AND:/OR: as operator + colon-trigger, not unknownFacet).
    if (i > start && i < limit && (input[i] === ":" || input[i] === "：")) {
      const rawKey = input.slice(start, i);
      const upperKey = rawKey.toUpperCase();
      if (upperKey === "AND" || upperKey === "OR" || upperKey === "NOT") {
        tokens.push({
          type: upperKey === "AND" ? "and" : upperKey === "OR" ? "or" : "not",
          start,
          end: i,
          raw: rawKey,
        });
        continue;
      }
      let cursor = i + 1;
      while (cursor < limit && /\s/.test(input[cursor])) {
        cursor += 1;
      }

      const valueStart = cursor;
      let value = "";
      let valueEnd = cursor;
      let quoted = false;
      let quoteClosed = true;
      let wildcard = false;
      let singleQuoted = false;
      let hasValue = false;

      if (cursor < limit && input[cursor] === '"') {
        const res = readDoubleQuotedSpan(input, cursor, limit);
        value = res.value;
        valueEnd = res.end;
        quoted = true;
        quoteClosed = res.closed;
        hasValue = true;
        cursor = res.end;
      } else if (cursor < limit && input[cursor] === "'") {
        const end = readSingleQuoted(input, cursor, limit);
        value = input.slice(cursor, end);
        valueEnd = end;
        singleQuoted = true;
        hasValue = true;
        cursor = end;
      } else if (cursor < limit && !/[\s():：]/.test(input[cursor])) {
        while (cursor < limit && !/[\s():："'&|]/.test(input[cursor])) {
          cursor += 1;
        }
        if (cursor === valueStart && (input[cursor] === "&" || input[cursor] === "|")) {
          if (input[cursor + 1] === input[cursor]) {
            // Leave `&&`/`||` for the next iteration.
          } else {
            cursor += 1;
          }
        }
        value = input.slice(valueStart, cursor);
        valueEnd = cursor;
        hasValue = value.length > 0;
        wildcard = value === "*";
      }

      tokens.push({
        type: "facet",
        start,
        end: hasValue ? valueEnd : i + 1,
        rawKey,
        field: resolveQueryField(rawKey),
        sortField: resolveSortField(rawKey),
        categoryAlias: resolveCommandCategoryAlias(rawKey),
        value,
        valueStart: hasValue ? valueStart : i + 1,
        valueEnd: hasValue ? valueEnd : i + 1,
        quoted,
        quoteClosed,
        wildcard,
        singleQuoted,
        hasValue,
      });
      i = hasValue ? valueEnd : i + 1;
      continue;
    }

    // Leading colon (`:term`) kept as a word so root/colon triggers do not trigger unknownFacet.
    if (i === start && (input[i] === ":" || input[i] === "：")) {
      let cursor = i + 1;
      while (cursor < limit && !/[\s():："'&|]/.test(input[cursor])) {
        cursor += 1;
      }
      tokens.push({ type: "word", start, end: cursor, raw: input.slice(start, cursor) });
      i = cursor;
      continue;
    }

    const raw = input.slice(start, i);
    const upper = raw.toUpperCase();
    if (upper === "AND") {
      tokens.push({ type: "and", start, end: i, raw });
    } else if (upper === "OR") {
      tokens.push({ type: "or", start, end: i, raw });
    } else if (upper === "NOT") {
      tokens.push({ type: "not", start, end: i, raw });
    } else {
      tokens.push({ type: "word", start, end: i, raw });
    }
  }

  return tokens;
}

function isAtEndOfInput(input: string, index: number): boolean {
  return input.slice(index).trim().length === 0;
}

function combineAnd(left: QueryNode | null, right: QueryNode | null): QueryNode | null {
  if (!left) return right;
  if (!right) return left;
  return { type: "and", left, right };
}

function recordDroppedToken(token: QueryToken, diagnostics: QueryDiagnostic[]): boolean {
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

function parseFilterTokens(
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

function parseSortSectionTokens(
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

export function selectPrimaryDiagnostic(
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

/** Auto-closes safe trailing double quotes and parentheses at end-of-input. */
export function autoCloseTrailingQuery(input: string): string {
  let out = input;
  let inQuote = false;
  let parenDepth = 0;
  for (let i = 0; i < out.length; i += 1) {
    const ch = out[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < out.length) {
        i += 1;
        continue;
      }
      if (ch === '"') inQuote = false;
      continue;
    }
    if (ch === '"') {
      inQuote = true;
    } else if (ch === "(") {
      parenDepth += 1;
    } else if (ch === ")") {
      parenDepth = Math.max(0, parenDepth - 1);
    }
  }
  if (inQuote) {
    out += '"';
  }
  if (parenDepth > 0) {
    out += ")".repeat(parenDepth);
  }
  return out;
}

/** Normalizes a query for Apply: auto-closes safe trailing omissions and clears empty wrappers. */
export function canonicalizeQueryForApply(input: string): string {
  const closed = autoCloseTrailingQuery(input.trim());
  if (!closed) return "";
  const sections = findQuerySections(closed);
  if (sections.length > 0) {
    const allEmpty = sections.every(
      (s) => closed.slice(s.contentStart, s.contentEnd).trim() === "",
    );
    let outside = "";
    let cursor = 0;
    for (const section of sections) {
      outside += closed.slice(cursor, section.start);
      cursor = section.end;
    }
    outside += closed.slice(cursor);
    const outsideStripped = outside.replace(/\bAND\b/gi, "").trim();
    if (allEmpty && outsideStripped === "") {
      return "";
    }
  }
  return closed;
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
  let filter: QueryNode | null = null;
  let sort: QueryPlan["sort"] = null;
  let cursor = 0;

  const outsideChunks: Array<{ start: number; end: number }> = [];
  for (const section of sections) {
    if (section.start > cursor) {
      outsideChunks.push({ start: cursor, end: section.start });
    }
    const innerTokens = lexQuerySegment(input, section.contentStart, section.contentEnd);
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
    if (!section.closed) {
      diagnostics.push({
        code: "unmatchedCloseParen",
        tier: "auto-closable",
        start: section.contentStart - 1,
        end: section.contentStart,
      });
    }
    cursor = section.end;
  }
  if (cursor < input.length) {
    outsideChunks.push({ start: cursor, end: input.length });
  }

  const outsideTokens: QueryToken[] = [];
  for (const chunk of outsideChunks) {
    const chunkTokens = lexQuerySegment(input, chunk.start, chunk.end);
    // Flag operator glued to preceding closed section: `Filters:(Server:"A")AND ...`.
    if (
      chunkTokens.length > 0 &&
      chunk.start > 0 &&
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
      chunk.start > 0 &&
      chunk.end < input.length
    ) {
      continue;
    }
    outsideTokens.push(...chunkTokens);
  }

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
  return {
    plan: { filter, sort },
    sections,
    diagnostics,
    hardDiagnostics,
    hasHardErrors: hardDiagnostics.length > 0,
    primaryError,
    extraErrorCount: Math.max(0, hardDiagnostics.length - 1),
  };
}

export function parseQueryPlan(input: string): QueryPlan {
  const closed = autoCloseTrailingQuery(input);
  return analyzeQuery(closed, undefined, { forApply: true }).plan;
}

export function parseSearchQuery(input: string): QueryNode | null {
  return parseQueryPlan(input).filter;
}

export function getServerNameCandidates(
  server: Pick<ServerCatalog, "id" | "name">,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  return [getServerDisplayName(server, locale), server.id];
}

export function getServerSearchCandidates(
  server: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  return [...getServerNameCandidates(server, locale), server.loader, server.mcVersion];
}

export function getModSearchCandidates(
  mod: Pick<
    ModItem,
    | "modId"
    | "nameEn"
    | "nameZh"
    | "description"
    | "translatedDescription"
    | "filename"
    | "categories"
  >,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  const names = getModDisplayNames(mod, locale);
  const descDisplay = getModDescriptionDisplay(mod, locale, "hover");
  return [
    names.primary,
    names.secondary ?? "",
    descDisplay?.original ?? "",
    descDisplay?.translated ?? "",
    mod.modId,
    mod.filename,
    ...mod.categories.flatMap((category) => [
      category,
      normalizeCategoryKey(category),
      translateCategory(category, locale),
    ]),
  ];
}

function matchesText(mod: ModItem, qRaw: string, locale: Locale): boolean {
  const q = qRaw.trim().toLowerCase();
  if (!q) return true;
  return getModSearchCandidates(mod, locale).some((candidate) =>
    candidate.toLowerCase().includes(q),
  );
}

function matchesSideValue(mod: ModItem, rawValue: string, locale: Locale): boolean {
  const alias = resolveSideAlias(rawValue);
  if (alias) {
    return getSideTags(mod.side).includes(alias);
  }
  const q = rawValue.trim().toLowerCase();
  if (!q) return true;
  const tags = getSideTags(mod.side);
  const tagMatched = SIDE_FACET_ORDER.some(
    (tag) => tags.includes(tag) && translateSideTag(tag, locale).toLowerCase().includes(q),
  );
  return (
    tagMatched || mod.side.toLowerCase().includes(q) || mod.sideDetail.toLowerCase().includes(q)
  );
}

function matchesCategoryValue(mod: ModItem, rawValue: string, locale: Locale): boolean {
  const q = rawValue.trim().toLowerCase();
  if (!q) return true;
  const normalized = normalizeCategoryKey(rawValue.trim());
  const canonical = (CANONICAL_CATEGORY_KEYS as readonly string[]).includes(normalized)
    ? normalized
    : null;
  return mod.categories.some((cat) => {
    const key = normalizeCategoryKey(cat);
    return (
      cat.toLowerCase().includes(q) ||
      key.toLowerCase().includes(q) ||
      (canonical !== null && key === canonical) ||
      translateCategory(cat, locale).toLowerCase().includes(q)
    );
  });
}

export function matchesModQuery(
  mod: ModItem,
  node: QueryNode,
  context?: {
    server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">;
    locale?: Locale;
  },
): boolean {
  const locale = context?.locale ?? DEFAULT_LOCALE;
  switch (node.type) {
    case "and":
      return matchesModQuery(mod, node.left, context) && matchesModQuery(mod, node.right, context);
    case "or":
      return matchesModQuery(mod, node.left, context) || matchesModQuery(mod, node.right, context);
    case "not":
      return !matchesModQuery(mod, node.operand, context);
    case "field": {
      switch (node.field) {
        case "side":
          return matchesSideValue(mod, node.value, locale);
        case "category":
          return matchesCategoryValue(mod, node.value, locale);
        case "mod":
          if (mod.kind === "plugin") return false;
          return node.wildcard ? true : matchesText(mod, node.value, locale);
        case "plugin":
          if (mod.kind !== "plugin") return false;
          return node.wildcard ? true : matchesText(mod, node.value, locale);
        case "server": {
          const q = node.value.trim().toLowerCase();
          if (context?.server) {
            const matchesServer = getServerNameCandidates(context.server, locale).some(
              (candidate) => candidate.toLowerCase().includes(q),
            );
            if (matchesServer) return true;
          }
          if (resolveSideAlias(node.value) !== null) {
            return matchesSideValue(mod, node.value, locale);
          }
          return false;
        }
      }
    }
  }
}

function serverValueTargetsServer(
  rawValue: string,
  server: ServerCatalog,
  allServers: readonly ServerCatalog[],
  locale: Locale,
): boolean | null {
  const q = rawValue.trim().toLowerCase();
  if (!q) return null;
  const candidateNames = getServerNameCandidates(server, locale).map((name) => name.toLowerCase());
  const exactAny = allServers.some((srv) =>
    getServerNameCandidates(srv, locale).some((name) => name.toLowerCase() === q),
  );
  if (exactAny) {
    return candidateNames.includes(q);
  }
  if (resolveSideAlias(rawValue) !== null) {
    return null;
  }
  const partialMatches = allServers.filter((srv) =>
    getServerNameCandidates(srv, locale).some((name) => name.toLowerCase().includes(q)),
  );
  if (partialMatches.length === 1) {
    return partialMatches[0].id === server.id;
  }
  return null;
}

function evalServerConstraint(
  node: QueryNode,
  server: ServerCatalog,
  allServers: readonly ServerCatalog[],
  locale: Locale,
): boolean | null {
  switch (node.type) {
    case "field":
      if (node.field !== "server") return null;
      return serverValueTargetsServer(node.value, server, allServers, locale);
    case "not": {
      const inner = evalServerConstraint(node.operand, server, allServers, locale);
      return inner === null ? null : !inner;
    }
    case "and": {
      const left = evalServerConstraint(node.left, server, allServers, locale);
      const right = evalServerConstraint(node.right, server, allServers, locale);
      if (left === false || right === false) return false;
      if (left === true && right === true) return true;
      if (left !== null) return left;
      return right;
    }
    case "or": {
      const left = evalServerConstraint(node.left, server, allServers, locale);
      const right = evalServerConstraint(node.right, server, allServers, locale);
      if (left === null || right === null) return null;
      return left || right;
    }
  }
}

function hasServerTargetPredicate(
  node: QueryNode,
  servers: readonly ServerCatalog[],
  locale: Locale,
): boolean {
  switch (node.type) {
    case "field":
      if (node.field !== "server") return false;
      return servers.some(
        (srv) => serverValueTargetsServer(node.value, srv, servers, locale) !== null,
      );
    case "not":
      return hasServerTargetPredicate(node.operand, servers, locale);
    case "and":
    case "or":
      return (
        hasServerTargetPredicate(node.left, servers, locale) ||
        hasServerTargetPredicate(node.right, servers, locale)
      );
  }
}

/**
 * Computes the effective server pool for downstream facet completions, subtracting negated
 * `Server:` clauses and combining positive + negative constraints. Returns `null` when the
 * query has no server-targeting `Server:` predicates.
 */
export function resolveEffectiveServerPool(
  node: QueryNode | null,
  servers: readonly ServerCatalog[],
  locale: Locale = DEFAULT_LOCALE,
): ServerCatalog[] | null {
  if (!node || !hasServerTargetPredicate(node, servers, locale)) return null;
  return servers.filter((srv) => evalServerConstraint(node, srv, servers, locale) !== false);
}

export function extractServerTargetsFromQuery(
  node: QueryNode,
  servers: readonly ServerCatalog[],
  locale: Locale = DEFAULT_LOCALE,
): ServerCatalog[] {
  return resolveEffectiveServerPool(node, servers, locale) ?? [];
}

export function hasStructuredPredicates(node: QueryNode | null): boolean {
  return node !== null;
}
