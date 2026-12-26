import type { Locale } from "../../domain/locale.js";
import type { ActiveSortField, FilterFacet, SortDir } from "../../domain/ordering.js";
import { cleanupEmptyWrappers, ensureSpaceAroundOperators } from "../query/cleanup.js";
import {
  analyzeEditContext,
  type EditContext,
  getPreviousClauseInfo,
} from "../query/editContext.js";
import { findSectionByKind, formatQuotedValue, isInsideDoubleQuotes } from "../query/text.js";
import { facetLabel, sectionWrapperLabel, sortDirectionLabel, sortFieldLabel } from "./labels.js";
import type { PaletteContextInput } from "./types.js";

const TRAILING_WORD_AND_OR_RE = /\b(?:AND|OR)$/i;
const TRAILING_WORD_BOOLEAN_RE = /\b(?:AND|OR|NOT)$/i;
const TRAILING_BOOLEAN_AFTER_DELIMITER_RE = /(?:^|[\s"*)])(?:AND|OR|NOT)$/i;
const UPPERCASE_TRAILING_OPERATOR_RE = /(and|or|not)$/i;

/** Overtypes closing `"` when typing `"` immediately before it inside double quotes. */
export function handleQuoteOvertype(
  input: string,
  caret: number,
  selectionEnd = caret,
): { nextInput: string; caret: number } | null {
  if (caret !== selectionEnd) return null;
  if (input[caret] !== '"') return null;
  if (!isInsideDoubleQuotes(input, caret)) return null;
  return { nextInput: input, caret: caret + 1 };
}

/** Auto-capitalizes and spaces `not`/`and`/`or` (and `NOT` -> `AND NOT`) before Space outside quotes. */
export function handleOperatorAutoCapOnSpace(
  input: string,
  caret: number,
): { nextInput: string; caret: number } | null {
  if (isInsideDoubleQuotes(input, caret)) return null;
  const before = input.slice(0, caret);
  const match = /(^|[\s("*)])(not|and|or)$/i.exec(before);
  if (!match) return null;
  const delim = match[1];
  const rawOp = match[2];
  const op = rawOp.toUpperCase();
  const opStart = caret - rawOp.length;
  const beforeOp = input.slice(0, opStart);
  const after = input.slice(caret);

  if (delim === '"' || delim === "*" || delim === ")") {
    const inserted = op === "NOT" ? " AND NOT " : ` ${op} `;
    return {
      nextInput: `${beforeOp}${inserted}${after}`,
      caret: beforeOp.length + inserted.length,
    };
  }

  if (/\s/.test(delim)) {
    if (op === "NOT") {
      const trimmedBefore = beforeOp.trimEnd();
      if (trimmedBefore.length > 0 && /["*)]$/.test(trimmedBefore)) {
        const inserted = " AND NOT ";
        return {
          nextInput: `${trimmedBefore}${inserted}${after}`,
          caret: trimmedBefore.length + inserted.length,
        };
      }
    }
    if (rawOp !== op) {
      return {
        nextInput: `${beforeOp}${op} ${after}`,
        caret: beforeOp.length + op.length + 1,
      };
    }
    return null;
  }

  if (rawOp !== op) {
    return {
      nextInput: `${beforeOp}${op} ${after}`,
      caret: beforeOp.length + op.length + 1,
    };
  }
  return null;
}

export function buildFacetHeaderEdit(
  input: string,
  caret: number,
  locale: Locale,
  facet: FilterFacet,
): { nextInput: string; caret: number } {
  const ctx = analyzeEditContext(input, caret);
  const key = facetLabel(locale, facet);
  const inserted = `${key}:""`;
  const existingFilter = findSectionByKind(input, "filters");
  const filterWrap = sectionWrapperLabel(locale, "filters");

  // Case 1: Caret inside existing filter section -> strictly cursor-local edit preserving wrapper.
  if (ctx.section && ctx.section.kind === "filters") {
    const inner = input.slice(ctx.section.contentStart, ctx.section.contentEnd);
    const localStart = ctx.tokenStart - ctx.section.contentStart;
    const localEnd = ctx.tokenEnd - ctx.section.contentStart;
    let left = ensureSpaceAroundOperators(inner.slice(0, localStart));
    let right = inner.slice(localEnd);
    const leftTrim = left.trimEnd();
    const needsNot = ctx.negatedTrigger && !/(?:^|[\s(])NOT\s+$/i.test(left);
    const explicitBinary =
      ctx.operatorPrefix === "AND" || ctx.operatorPrefix === "OR" ? ctx.operatorPrefix : null;
    const prevInfo = getPreviousClauseInfo(leftTrim);

    let fullInsert = inserted;
    if (needsNot) {
      if (leftTrim && !leftTrim.endsWith("(") && !TRAILING_WORD_AND_OR_RE.test(leftTrim)) {
        left = `${leftTrim} AND `;
      } else if (leftTrim.endsWith("(")) {
        left = leftTrim;
      } else if (leftTrim) {
        left = `${leftTrim} `;
      }
      fullInsert = `NOT ${inserted}`;
    } else if (explicitBinary) {
      if (leftTrim && !leftTrim.endsWith("(") && !TRAILING_WORD_AND_OR_RE.test(leftTrim)) {
        left = `${leftTrim} ${explicitBinary} `;
      } else if (leftTrim && !leftTrim.endsWith("(")) {
        left = `${leftTrim} `;
      } else {
        left = leftTrim;
      }
    } else if (leftTrim && !leftTrim.endsWith("(") && !TRAILING_WORD_BOOLEAN_RE.test(leftTrim)) {
      if (facet === "server" && prevInfo && prevInfo.field === "server" && !prevInfo.negated) {
        const base = prevInfo.isGroup ? (prevInfo.rawInner ?? prevInfo.rawFull) : prevInfo.rawFull;
        left = `${leftTrim.slice(0, prevInfo.start)}(${base} OR `;
        right = `)${right}`;
      } else {
        left = `${leftTrim} AND `;
      }
    } else if (TRAILING_BOOLEAN_AFTER_DELIMITER_RE.test(leftTrim)) {
      left = `${leftTrim.replace(UPPERCASE_TRAILING_OPERATOR_RE, (m) => m.toUpperCase())} `;
    }

    const trailingGap = right.length > 0 && !/^\s/.test(right) && !right.startsWith(")") ? " " : "";
    const nextInner = `${left}${fullInsert}${trailingGap}${right}`;
    return {
      nextInput: `${input.slice(0, ctx.section.contentStart)}${nextInner}${input.slice(ctx.section.contentEnd)}`,
      caret: ctx.section.contentStart + left.length + fullInsert.length - 1,
    };
  }

  // Case 2: No filter section yet -> wrap immediately into localized `Filters:(...)` / `筛选:(...)`.
  const startsWithNot = ctx.negatedTrigger;
  const openParenWrap = startsWithNot && ctx.inNestedParens;
  const body = startsWithNot ? (openParenWrap ? `NOT (${inserted})` : `NOT ${inserted}`) : inserted;
  const bodyCaretOffset = openParenWrap ? 2 : 1;
  if (!existingFilter) {
    let cleaned = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
    if (ctx.section && ctx.section.kind === "sorts") {
      const collapsed = cleanupEmptyWrappers(cleaned, ctx.tokenStart);
      cleaned = collapsed.nextInput;
    } else {
      cleaned = cleaned
        .replace(/^NOT\s*(?:\(\s*)?$/i, "")
        .replace(/\bnot\s*$/i, "")
        .trim();
    }
    const existingSort = findSectionByKind(cleaned, "sorts");
    if (existingSort) {
      const nextInput = `${filterWrap}:(${body}) AND ${cleaned}`;
      return {
        nextInput,
        caret: `${filterWrap}:(${body}`.length - bodyCaretOffset,
      };
    }
    const nextInput = `${filterWrap}:(${body})`;
    return {
      nextInput,
      caret: `${filterWrap}:(${body}`.length - bodyCaretOffset,
    };
  }

  // Case 3: Existing filter section exists while caret is outside (e.g. after closed `Filters:(...)` or inside `Sorts:(...)`).
  let withoutTrigger = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
  if (ctx.section?.kind === "sorts") {
    withoutTrigger = cleanupEmptyWrappers(withoutTrigger, ctx.tokenStart).nextInput;
  }
  const cleaned = withoutTrigger
    .replace(/\s+AND\s+AND\s+(?=(?:Sorts|排序)\s*[:：]\()/gi, " AND ")
    .replace(/\s*(?:AND|OR|NOT)\s*$/i, "")
    .trimEnd();
  const fSec = findSectionByKind(cleaned, "filters");
  if (!fSec) {
    const nextInput = `${filterWrap}:(${body})`;
    return { nextInput, caret: `${filterWrap}:(${body}`.length - bodyCaretOffset };
  }
  const existingInner = ensureSpaceAroundOperators(
    cleaned.slice(fSec.contentStart, fSec.contentEnd).trimEnd(),
  );
  const prevInfo = getPreviousClauseInfo(existingInner);
  if (
    !startsWithNot &&
    ctx.operatorPrefix !== "OR" &&
    facet === "server" &&
    prevInfo &&
    prevInfo.field === "server" &&
    !prevInfo.negated
  ) {
    const base = prevInfo.isGroup ? (prevInfo.rawInner ?? prevInfo.rawFull) : prevInfo.rawFull;
    const nextInner = `${existingInner.slice(0, prevInfo.start)}(${base} OR ${inserted})`;
    return {
      nextInput: `${cleaned.slice(0, fSec.contentStart)}${nextInner}${cleaned.slice(fSec.contentEnd)}`,
      caret: fSec.contentStart + nextInner.length - 2,
    };
  }
  const joinOp = ctx.operatorPrefix === "OR" ? "OR" : "AND";
  const addition = startsWithNot
    ? existingInner
      ? ` AND NOT ${inserted}`
      : `NOT ${inserted}`
    : existingInner
      ? ` ${joinOp} ${inserted}`
      : inserted;
  const nextInner = `${existingInner}${addition}`;
  return {
    nextInput: `${cleaned.slice(0, fSec.contentStart)}${nextInner}${cleaned.slice(fSec.contentEnd)}`,
    caret: fSec.contentStart + nextInner.length - 1,
  };
}

export function buildSortFieldEdit(
  input: string,
  caret: number,
  locale: Locale,
  field: ActiveSortField,
): { nextInput: string; caret: number } {
  const ctx = analyzeEditContext(input, caret);
  const key = sortFieldLabel(locale, field);
  const sortWrap = sectionWrapperLabel(locale, "sorts");
  const token = `${key}:`;

  // Remove only the active trigger token at caret (collapsing emptied filter wrapper if cross-section).
  let cleaned = input;
  if (ctx.tokenStart < ctx.tokenEnd) {
    cleaned = `${input.slice(0, ctx.tokenStart)}${input.slice(ctx.tokenEnd)}`;
    cleaned = cleanupEmptyWrappers(cleaned, ctx.tokenStart).nextInput;
  }

  const sSec = findSectionByKind(cleaned, "sorts");
  if (sSec) {
    const existingWrapper = cleaned.slice(sSec.start, sSec.contentStart);
    const before = cleaned.slice(0, sSec.start);
    const after = cleaned.slice(sSec.end);
    const nextInput = `${before}${existingWrapper}${token})${after}`;
    return {
      nextInput,
      caret: before.length + existingWrapper.length + token.length,
    };
  }

  const trimmed = cleaned.trim();
  if (!trimmed) {
    const nextInput = `${sortWrap}:(${token})`;
    return {
      nextInput,
      caret: `${sortWrap}:(${token}`.length,
    };
  }
  const nextInput = `${trimmed} AND ${sortWrap}:(${token})`;
  return {
    nextInput,
    caret: nextInput.length - 1,
  };
}

export function buildSortDirectionEdit(
  input: string,
  caret: number,
  locale: Locale,
  field: ActiveSortField,
  dir: SortDir,
  rawKey?: string,
): { nextInput: string; caret: number } {
  const key = rawKey ?? sortFieldLabel(locale, field);
  const dirText = sortDirectionLabel(locale, dir);
  const clause = `${key}:${dirText}`;
  const sortWrap = sectionWrapperLabel(locale, "sorts");
  const sSec = findSectionByKind(input, "sorts");

  if (sSec) {
    const existingWrapper = input.slice(sSec.start, sSec.contentStart);
    const before = input.slice(0, sSec.start);
    const after = input.slice(sSec.end);
    const nextInput = `${before}${existingWrapper}${clause})${after}`;
    return {
      nextInput,
      caret: before.length + existingWrapper.length + clause.length,
    };
  }

  // Standalone root `Name:as` replacement.
  const ctx = analyzeEditContext(input, caret);
  const cleaned =
    ctx.section === null
      ? cleanupEmptyWrappers(
          `${input.slice(0, ctx.clauseStart)}${input.slice(ctx.tokenEnd)}`,
          ctx.clauseStart,
        ).nextInput.trim()
      : input.trim();
  if (!cleaned) {
    const nextInput = `${sortWrap}:(${clause})`;
    return {
      nextInput,
      caret: nextInput.length - 1,
    };
  }
  const nextInput = `${cleaned} AND ${sortWrap}:(${clause})`;
  return {
    nextInput,
    caret: nextInput.length - 1,
  };
}

export function buildFacetValueEdit(
  ctx: PaletteContextInput,
  editCtx: EditContext,
  facet: FilterFacet,
  rawValue: string,
  isWildcard: boolean,
): { nextInput: string; caret: number } {
  const input = ctx.inputValue;
  const formattedVal = isWildcard ? "*" : formatQuotedValue(rawValue);
  const key = editCtx.rawKey ?? facetLabel(ctx.locale, facet);
  const clause = `${key}:${formattedVal}`;
  const filterWrap = sectionWrapperLabel(ctx.locale, "filters");

  // Root mod row completion wraps immediately into `Filters:(Mod:"...")` / `筛选:(模组:"...")`.
  if (editCtx.mode === "root") {
    const trimmedLeft = input.slice(0, editCtx.tokenStart).trimEnd();
    const hasNot = /(?:^|[\s(])not$/i.test(trimmedLeft);
    const finalClause = hasNot ? `NOT ${clause}` : clause;
    const sSec = findSectionByKind(input, "sorts");
    const nextInput = sSec
      ? `${filterWrap}:(${finalClause}) AND ${input.slice(sSec.start)}`
      : `${filterWrap}:(${finalClause})`;
    return {
      nextInput,
      caret: `${filterWrap}:(${finalClause}`.length,
    };
  }

  const sec = editCtx.section;
  const beforeStart = sec ? sec.contentStart : 0;
  const afterEnd = sec ? sec.contentEnd : input.length;
  const beforeClause = input.slice(beforeStart, editCtx.clauseStart);
  const afterClause = input.slice(editCtx.tokenEnd, afterEnd);

  // Re-entering existing completed quotes replaces ONLY that quoted value span.
  if (editCtx.quoted && editCtx.hasTrailingCompletedClause) {
    const nextInner = `${beforeClause}${clause}${afterClause}`;
    if (sec) {
      return {
        nextInput: `${input.slice(0, sec.contentStart)}${nextInner}${input.slice(sec.contentEnd)}`,
        caret: sec.contentStart + beforeClause.length + clause.length,
      };
    }
    const nextInput = `${filterWrap}:(${nextInner})`;
    return {
      nextInput,
      caret: filterWrap.length + 2 + beforeClause.length + clause.length,
    };
  }

  const prev = getPreviousClauseInfo(beforeClause);
  const explicitConnM = /(?:[\s"*)])(AND|OR)\s*$/i.exec(beforeClause);
  const hasExplicitOr = explicitConnM?.[1].toUpperCase() === "OR";
  const hasExplicitNot = /(?:^|[\s("*)])NOT\s*$/i.test(beforeClause);
  const trailingGap =
    afterClause.length > 0 && !/^\s/.test(afterClause) && !afterClause.startsWith(")") ? " " : "";

  let nextInner: string;
  let caretLocal: number;

  if (
    !hasExplicitNot &&
    !explicitConnM &&
    prev &&
    prev.field === "server" &&
    facet === "server" &&
    !prev.negated
  ) {
    const base = prev.isGroup ? (prev.rawInner ?? prev.rawFull) : prev.rawFull;
    const wrapped = `(${base} OR ${clause})`;
    nextInner = `${beforeClause.slice(0, prev.start)}${wrapped}${trailingGap}${afterClause}`;
    // Right after the closing quote of the new Server clause (inside the wrapping `)`).
    caretLocal = prev.start + wrapped.length - 1;
  } else if (!hasExplicitNot && !hasExplicitOr && prev?.negated) {
    const mid = `${prev.rawFull} AND ${clause}`;
    nextInner = `${beforeClause.slice(0, prev.start)}${mid}${trailingGap}${afterClause}`;
    caretLocal = prev.start + mid.length;
  } else if (
    !hasExplicitNot &&
    !hasExplicitOr &&
    prev &&
    prev.field === facet &&
    facet !== "server"
  ) {
    const mid = `${prev.rawFull} AND ${clause}`;
    nextInner = `${beforeClause.slice(0, prev.start)}${mid}${trailingGap}${afterClause}`;
    caretLocal = prev.start + mid.length;
  } else {
    let normBefore = ensureSpaceAroundOperators(beforeClause).replace(
      /(?:^|[\s"*)])(and|or|not)(\s*)$/i,
      (full, op: string, sp: string) =>
        full.replace(new RegExp(`${op}\\s*$`, "i"), `${op.toUpperCase()}${sp || " "}`),
    );
    if (normBefore.length > 0 && /["*)]$/.test(normBefore)) {
      normBefore = `${normBefore} AND `;
    }
    nextInner = `${normBefore}${clause}${trailingGap}${afterClause}`;
    caretLocal = normBefore.length + clause.length;
  }

  if (!sec) {
    const nextInput = `${filterWrap}:(${nextInner})`;
    return {
      nextInput,
      caret: filterWrap.length + 2 + caretLocal,
    };
  }

  const nextInput = `${input.slice(0, sec.contentStart)}${nextInner}${input.slice(sec.contentEnd)}`;
  return {
    nextInput,
    caret: sec.contentStart + caretLocal,
  };
}
