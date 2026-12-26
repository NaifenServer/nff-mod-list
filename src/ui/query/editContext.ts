import type { ActiveSortField, FilterFacet } from "../../domain/ordering.js";
import {
  resolveQueryField,
  resolveSortDirection,
  resolveSortField,
} from "../../domain/query/aliases.js";
import { findFirstColonIndex, findQuerySections } from "../../domain/query/sections.js";
import type { QuerySection } from "../../domain/query/types.js";
import {
  FACET_VALUE_PATTERN,
  hasTrailingBinaryOperator,
  hasTrailingNot,
  matchTrailingFacetClause,
  matchTrailingSortClauseColon,
  matchTrailingSortValue,
  QUERY_KEY_PATTERN,
  QUOTE_BODY_PATTERN,
  QUOTED_VALUE_PATTERN,
  resolveSortPair,
  trailingWord,
  UNQUOTED_VALUE_PATTERN,
} from "./grammar.js";
import {
  findActiveSection,
  findEnclosingClosingQuote,
  isInsideDoubleQuotes,
  unescapeQuoted,
} from "./text.js";

const COLON_TRIGGER_RE = new RegExp(`(?:^|[\\s("*])[:：](${UNQUOTED_VALUE_PATTERN})$`);
const QUOTED_FACET_RE = new RegExp(`(${QUERY_KEY_PATTERN})[:：]\\s*"(${QUOTE_BODY_PATTERN})$`);
const AFTER_CLOSED_CLAUSE_COLON_RE = new RegExp(`(?:"|\\*|\\))[:：](${UNQUOTED_VALUE_PATTERN})$`);
const OP_COLON_RE = new RegExp(
  `(^|[\\s("*)])(not|and|or)\\s*[:：](${UNQUOTED_VALUE_PATTERN})$`,
  "i",
);
const COLON_RE = new RegExp(`(?:^|[\\s("])[:：](${UNQUOTED_VALUE_PATTERN})$`);
const UNQUOTED_FACET_RE = new RegExp(
  `(^|[\\s("*)])(${QUERY_KEY_PATTERN})[:：]\\s*(${UNQUOTED_VALUE_PATTERN})$`,
);
const ROOT_NOT_RE = new RegExp(`^NOT\\s+(\\(\\s*)?(${UNQUOTED_VALUE_PATTERN})$`, "i");
const TRAILING_NOT_OPEN_PAREN_RE = /(?:^|[\s("*)])NOT\s*(?:\(\s*)?$/i;
const NEGATED_CLAUSE_RE = new RegExp(
  `(?:^|[\\s(])(NOT)\\s+(${QUERY_KEY_PATTERN})[:：](${FACET_VALUE_PATTERN})$`,
  "i",
);
const SERVER_INNER_CLAUSE_RE = new RegExp(`^(${QUERY_KEY_PATTERN})[:：]${QUOTED_VALUE_PATTERN}$`);

export interface PreviousClauseInfo {
  start: number;
  end: number;
  negated: boolean;
  field: FilterFacet;
  isGroup: boolean;
  rawKey: string;
  rawClause: string;
  rawInner?: string;
  rawFull: string;
  rawValue: string;
}

export function getPreviousClauseInfo(textBefore: string): PreviousClauseInfo | null {
  const m = textBefore.match(/^(.*?)(?:[\s"*)])?(AND|OR)\s*$/i);
  let base = textBefore.trimEnd();
  if (m) {
    const connMatch = /(\s+|(?<=["*)]))(AND|OR)\s*$/i.exec(textBefore);
    if (connMatch) {
      base = textBefore.slice(0, connMatch.index).trimEnd();
    }
  }
  if (!base || base.endsWith("(")) return null;

  // `NOT Facet:"val"` or `NOT Facet:*`
  const notClauseM = NEGATED_CLAUSE_RE.exec(base);
  if (notClauseM) {
    const field = resolveQueryField(notClauseM[2]);
    if (field) {
      const fullStart = notClauseM.index + (notClauseM[0].startsWith(notClauseM[1]) ? 0 : 1);
      const rawFull = base.slice(fullStart);
      const colonIdx = findFirstColonIndex(rawFull.slice(notClauseM[1].length + 1));
      const rawClause = rawFull.slice(notClauseM[1].length + 1).trim();
      const rawValue = rawClause.slice(colonIdx + 1);
      return {
        start: fullStart,
        end: base.length,
        negated: true,
        field,
        isGroup: false,
        rawKey: notClauseM[2],
        rawClause,
        rawFull,
        rawValue,
      };
    }
  }

  // Adjacent positive Server group: `(Server:"A" OR Server:"B")` or `(服务器:"A" OR 服务器:"B")`
  if (base.endsWith(")")) {
    let depth = 0;
    let inQuote = false;
    let openIdx = -1;
    for (let i = base.length - 1; i >= 0; i -= 1) {
      const ch = base[i];
      if (ch === '"' && !(i > 0 && base[i - 1] === "\\")) {
        inQuote = !inQuote;
        continue;
      }
      if (inQuote) continue;
      if (ch === ")") depth += 1;
      else if (ch === "(") {
        depth -= 1;
        if (depth === 0) {
          openIdx = i;
          break;
        }
      }
    }
    if (openIdx >= 0) {
      const inner = base.slice(openIdx + 1, base.length - 1).trim();
      const parts = inner.split(/\s+OR\s+/i);
      const allServer =
        parts.length >= 2 &&
        parts.every((part) => {
          const match = SERVER_INNER_CLAUSE_RE.exec(part.trim());
          return match !== null && resolveQueryField(match[1]) === "server";
        });
      if (allServer) {
        return {
          start: openIdx,
          end: base.length,
          negated: false,
          field: "server",
          isGroup: true,
          rawKey: "Server",
          rawClause: inner,
          rawInner: inner,
          rawFull: base.slice(openIdx),
          rawValue: "",
        };
      }
    }
  }

  // Positive `Facet:"val"` or `Facet:*`
  const posClauseM = matchTrailingFacetClause(base);
  if (posClauseM) {
    const field = resolveQueryField(posClauseM.rawKey);
    if (field) {
      return {
        start: posClauseM.index,
        end: base.length,
        negated: false,
        field,
        isGroup: false,
        rawKey: posClauseM.rawKey,
        rawClause: posClauseM.raw,
        rawFull: posClauseM.raw,
        rawValue: posClauseM.rawValue,
      };
    }
  }

  return null;
}

export interface EditContext {
  mode: "root" | "command" | "facet-value" | "sort-field" | "sort-value";
  section: QuerySection | null;
  explicitColon: boolean;
  negatedTrigger: boolean;
  operatorPrefix?: "AND" | "OR" | "NOT";
  inNestedParens: boolean;
  field?: FilterFacet;
  sortField?: ActiveSortField;
  rawKey?: string;
  token: string;
  quoted: boolean;
  quoteClosed: boolean;
  clauseStart: number;
  tokenStart: number;
  tokenEnd: number;
  hasTrailingCompletedClause: boolean;
}

function parenDepthAt(text: string): number {
  let depth = 0;
  let inQ = false;
  for (let i = 0; i < text.length; i += 1) {
    if (inQ && text[i] === "\\" && i + 1 < text.length) {
      i += 1;
      continue;
    }
    if (text[i] === '"') inQ = !inQ;
    else if (!inQ && text[i] === "(") depth += 1;
    else if (!inQ && text[i] === ")") depth = Math.max(0, depth - 1);
  }
  return depth;
}

export function analyzeEditContext(input: string, caret: number): EditContext {
  const section = findActiveSection(input, caret);
  const after = input.slice(caret);
  const scopeStart = section ? section.contentStart : 0;
  const scopeBefore = input.slice(scopeStart, caret);
  const inNestedParens = parenDepthAt(scopeBefore) > 0;

  // 1. Inside `Sorts:(...)` / `排序:(...)`
  if (section && section.kind === "sorts") {
    const colonTriggerM = COLON_TRIGGER_RE.exec(scopeBefore);
    if (colonTriggerM) {
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens: false,
        token: colonTriggerM[1],
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - colonTriggerM[1].length - 1,
        tokenStart: caret - colonTriggerM[1].length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: false,
      };
    }

    const sortValM = matchTrailingSortValue(scopeBefore);
    if (sortValM) {
      const sortField = resolveSortField(sortValM.rawKey);
      if (sortField) {
        const val = sortValM.rawValue;
        const exactDir = resolveSortDirection(val);
        if (!exactDir || (after.length > 0 && !/[\s)]/.test(after[0]))) {
          return {
            mode: "sort-value",
            section,
            explicitColon: false,
            negatedTrigger: false,
            inNestedParens: false,
            sortField,
            rawKey: sortValM.rawKey,
            token: val,
            quoted: false,
            quoteClosed: true,
            clauseStart: caret - sortValM.raw.length,
            tokenStart: caret - val.length,
            tokenEnd: caret,
            hasTrailingCompletedClause: false,
          };
        }
      }
    }

    // Completed sort clause with trailing `:` trigger (`Sorts:(Name:ASC:)`).
    const sortTrailingColonM = matchTrailingSortClauseColon(scopeBefore);
    if (
      sortTrailingColonM &&
      resolveSortPair(sortTrailingColonM.rawKey, sortTrailingColonM.rawDirection)
    ) {
      const filterTerm = sortTrailingColonM.rawTerm;
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens: false,
        token: filterTerm,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - filterTerm.length - 1,
        tokenStart: caret - filterTerm.length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: true,
      };
    }

    const word = trailingWord(scopeBefore);
    return {
      mode: "sort-field",
      section,
      explicitColon: false,
      negatedTrigger: false,
      inNestedParens: false,
      token: word,
      quoted: false,
      quoteClosed: true,
      clauseStart: caret - word.length,
      tokenStart: caret - word.length,
      tokenEnd: caret,
      hasTrailingCompletedClause: false,
    };
  }

  // 2. Inside quotes of a filter facet (also re-entering existing completed quotes!)
  const quotedFacetM = QUOTED_FACET_RE.exec(scopeBefore);
  if (quotedFacetM) {
    const field = resolveQueryField(quotedFacetM[1]);
    if (field) {
      // Only treat as inside-quotes if quote parity says we are actually inside quotes.
      if (isInsideDoubleQuotes(scopeBefore, scopeBefore.length)) {
        const quoteEnd = findEnclosingClosingQuote(input, caret);
        const quoteClosed = quoteEnd <= input.length && input[quoteEnd - 1] === '"';
        const fullRawInside = input.slice(
          caret - quotedFacetM[2].length,
          quoteClosed ? quoteEnd - 1 : quoteEnd,
        );
        return {
          mode: "facet-value",
          section,
          explicitColon: false,
          negatedTrigger: false,
          inNestedParens,
          field,
          rawKey: quotedFacetM[1],
          token: unescapeQuoted(quotedFacetM[2]),
          quoted: true,
          quoteClosed,
          clauseStart: caret - quotedFacetM[0].length,
          tokenStart: caret - quotedFacetM[2].length - 1,
          tokenEnd: quoteEnd,
          hasTrailingCompletedClause: fullRawInside.length > 0,
        };
      }
    }
  }

  // 3. Explicit `:` or `：` trigger after completed quoted clause or wildcard (no space required).
  if (!isInsideDoubleQuotes(input, caret)) {
    const afterClosedClauseColonM = AFTER_CLOSED_CLAUSE_COLON_RE.exec(scopeBefore);
    if (afterClosedClauseColonM) {
      const term = afterClosedClauseColonM[1];
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: false,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - term.length - 1,
        tokenStart: caret - term.length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: true,
      };
    }

    // Explicit `not:` / `and:` / `or:` (with or without leading space after `"`, `*`, `)`).
    const opColonM = OP_COLON_RE.exec(scopeBefore);
    if (opColonM) {
      const opPrefix = opColonM[2].toUpperCase() as "AND" | "OR" | "NOT";
      const term = opColonM[3];
      const matchStart = scopeStart + opColonM.index + opColonM[1].length;
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: opPrefix === "NOT",
        operatorPrefix: opPrefix,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: matchStart,
        tokenStart: matchStart,
        tokenEnd: caret,
        hasTrailingCompletedClause: opPrefix !== "NOT",
      };
    }

    // Explicit leading `:` / `：` trigger (`:`, `:ser`, `Filters:(:)`, `Filters:(Server:"A"):`).
    const colonM = COLON_RE.exec(scopeBefore);
    if (colonM) {
      const term = colonM[1];
      const beforeColon = scopeBefore.slice(0, scopeBefore.length - term.length - 1);
      const hasNotBefore = hasTrailingNot(beforeColon);
      return {
        mode: "command",
        section,
        explicitColon: true,
        negatedTrigger: hasNotBefore,
        operatorPrefix: hasNotBefore ? "NOT" : undefined,
        inNestedParens,
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - term.length - 1,
        tokenStart: caret - term.length - 1,
        tokenEnd: caret,
        hasTrailingCompletedClause: Boolean(getPreviousClauseInfo(beforeColon)),
      };
    }
  }

  // 4. Manually typed unquoted `Facet:` or `Facet:text` (opens value picker bare, allows space after `:`).
  const unquotedFacetM = UNQUOTED_FACET_RE.exec(scopeBefore);
  if (unquotedFacetM) {
    const rawKey = unquotedFacetM[2];
    const val = unquotedFacetM[3];
    const field = resolveQueryField(rawKey);
    if (field && !(field === "mod" && val === "*") && !(field === "plugin" && val === "*")) {
      const clauseStart = scopeStart + unquotedFacetM.index + unquotedFacetM[1].length;
      return {
        mode: "facet-value",
        section,
        explicitColon: false,
        negatedTrigger: false,
        inNestedParens,
        field,
        rawKey,
        token: val,
        quoted: false,
        quoteClosed: true,
        clauseStart,
        tokenStart: caret - val.length,
        tokenEnd: caret,
        hasTrailingCompletedClause: false,
      };
    }
  }

  // 5. Trailing boolean operator chaining (`AND `, `OR `, `NOT `, `(` inside section).
  if (section && section.kind === "filters") {
    const word = trailingWord(scopeBefore);
    const beforeWord = scopeBefore.slice(0, scopeBefore.length - word.length);
    const trailingNot = hasTrailingNot(beforeWord);
    const trailingBinary = hasTrailingBinaryOperator(beforeWord);
    const hasTrailingOpen = /\(\s*$/.test(beforeWord);
    const hasCompleted = Boolean(getPreviousClauseInfo(beforeWord));
    if (
      trailingNot ||
      trailingBinary ||
      hasTrailingOpen ||
      word.length > 0 ||
      !scopeBefore.trim()
    ) {
      return {
        mode: "command",
        section,
        explicitColon: false,
        negatedTrigger: trailingNot,
        operatorPrefix: trailingNot ? "NOT" : undefined,
        inNestedParens,
        token: word,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - word.length,
        tokenStart: caret - word.length,
        tokenEnd: caret,
        hasTrailingCompletedClause: hasCompleted,
      };
    }
    return {
      mode: "command",
      section,
      explicitColon: false,
      negatedTrigger: false,
      inNestedParens,
      token: "",
      quoted: false,
      quoteClosed: true,
      clauseStart: caret,
      tokenStart: caret,
      tokenEnd: caret,
      hasTrailingCompletedClause: hasCompleted,
    };
  }

  // 6. Outside sections with trailing `AND`/`OR`/`NOT` or root `NOT ` / `NOT (`.
  const closedSections = findQuerySections(input);
  if (closedSections.length === 0) {
    const rootNotM = ROOT_NOT_RE.exec(scopeBefore);
    if (rootNotM) {
      const term = rootNotM[2];
      return {
        mode: "command",
        section: null,
        explicitColon: false,
        negatedTrigger: true,
        operatorPrefix: "NOT",
        inNestedParens: Boolean(rootNotM[1]),
        token: term,
        quoted: false,
        quoteClosed: true,
        clauseStart: caret - term.length,
        tokenStart: caret - term.length,
        tokenEnd: caret,
        hasTrailingCompletedClause: false,
      };
    }
  }

  const outsideTrailingNot = TRAILING_NOT_OPEN_PAREN_RE.test(scopeBefore);
  const outsideTrailingBinary = hasTrailingBinaryOperator(scopeBefore);
  if (closedSections.length > 0 && (outsideTrailingNot || outsideTrailingBinary)) {
    return {
      mode: "command",
      section: null,
      explicitColon: false,
      negatedTrigger: outsideTrailingNot,
      operatorPrefix: outsideTrailingNot ? "NOT" : undefined,
      inNestedParens: /\(\s*$/.test(scopeBefore),
      token: "",
      quoted: false,
      quoteClosed: true,
      clauseStart: caret,
      tokenStart: caret,
      tokenEnd: caret,
      hasTrailingCompletedClause: true,
    };
  }

  const word = trailingWord(scopeBefore);
  return {
    mode: "root",
    section: null,
    explicitColon: false,
    negatedTrigger: TRAILING_NOT_OPEN_PAREN_RE.test(
      scopeBefore.slice(0, scopeBefore.length - word.length),
    ),
    inNestedParens: false,
    token: word,
    quoted: false,
    quoteClosed: true,
    clauseStart: caret - word.length,
    tokenStart: caret - word.length,
    tokenEnd: caret,
    hasTrailingCompletedClause: false,
  };
}
