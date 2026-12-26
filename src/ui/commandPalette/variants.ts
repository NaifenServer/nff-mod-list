import type { FilterFacet } from "../../domain/ordering.js";
import { lexQuerySegment } from "../../domain/query/lexer.js";
import type { QueryAnalysis } from "../../domain/query/types.js";
import { t } from "../../i18n/messages.js";
import { findActiveSection, isInsideDoubleQuotes, unescapeQuoted } from "../query/text.js";
import { countFilteredCrossServer } from "./context.js";
import type {
  ActiveVariantRing,
  PaletteContextInput,
  QueryVariantOption,
  VariantFormulaToken,
  VariantMeaningPart,
} from "./types.js";

function parseMeaningTemplate(
  template: string,
  tokens: Record<string, { kind: VariantMeaningPart["kind"]; text: string; slot?: "A" | "B" }>,
): VariantMeaningPart[] {
  const parts: VariantMeaningPart[] = [];
  const regex = /(\{[a-zA-Z]+\}|[()（）])/g;
  let lastIndex = 0;
  let match = regex.exec(template);
  while (match !== null) {
    if (match.index > lastIndex) {
      parts.push({ kind: "punct", text: template.slice(lastIndex, match.index) });
    }
    const piece = match[0];
    if (piece.startsWith("{") && piece.endsWith("}")) {
      const key = piece.slice(1, -1);
      const token = tokens[key];
      if (token) parts.push(token);
      else parts.push({ kind: "punct", text: piece });
    } else {
      parts.push({ kind: "paren", text: piece });
    }
    lastIndex = match.index + piece.length;
    match = regex.exec(template);
  }
  if (lastIndex < template.length) {
    parts.push({ kind: "punct", text: template.slice(lastIndex) });
  }
  return parts;
}

type VariantId = "not-and" | "not-and-group" | "not-or-group" | "not-or" | "and" | "or";

interface VariantClauseRef {
  field: FilterFacet;
  rawValue: string;
  rawClause: string;
}

function buildVariantRingForPair(
  ctx: PaletteContextInput,
  input: string,
  blockStart: number,
  blockEnd: number,
  family: "not" | "same-field",
  clauseA: VariantClauseRef,
  clauseB: VariantClauseRef,
  activeId: VariantId,
): ActiveVariantRing | null {
  const locale = ctx.locale;
  const before = input.slice(0, blockStart);
  const after = input.slice(blockEnd);
  const shortA =
    clauseA.rawValue === "*" ? "*" : unescapeQuoted(clauseA.rawValue.replace(/^"|"$/g, ""));
  const shortB =
    clauseB.rawValue === "*" ? "*" : unescapeQuoted(clauseB.rawValue.replace(/^"|"$/g, ""));

  const kwExclude = { kind: "exclude" as const, text: t(locale, "palette.variantKwExclude") };
  const kwInclude = { kind: "include" as const, text: t(locale, "palette.variantKwInclude") };
  const kwAnd = { kind: "and" as const, text: t(locale, "palette.variantKwAnd") };
  const kwBoth = { kind: "and" as const, text: t(locale, "palette.variantKwBoth") };
  const kwOr = { kind: "or" as const, text: t(locale, "palette.variantKwOr") };
  const valA = { kind: "val" as const, text: shortA, slot: "A" as const };
  const valB = { kind: "val" as const, text: shortB, slot: "B" as const };

  const variants: QueryVariantOption[] = [];
  const seen = new Set<string>();

  const pushVariant = (cfg: {
    id: VariantId;
    mid: string;
    isDefault?: boolean;
    formula: VariantFormulaToken[];
    meaningParts: VariantMeaningPart[];
  }): void => {
    const query = `${before}${cfg.mid}${after}`;
    if (seen.has(query)) return;
    seen.add(query);
    variants.push({
      id: `variant:${cfg.id}`,
      query,
      caret: blockStart + cfg.mid.length,
      matches: countFilteredCrossServer(ctx, query),
      isDefault: Boolean(cfg.isDefault),
      formula: cfg.formula,
      meaningParts: cfg.meaningParts,
    });
  };

  if (family === "not") {
    pushVariant({
      id: "not-and",
      isDefault: true,
      mid: `NOT ${clauseA.rawClause} AND ${clauseB.rawClause}`,
      formula: [
        { kind: "op", text: "NOT" },
        { kind: "slot", text: "A" },
        { kind: "op", text: "AND" },
        { kind: "slot", text: "B" },
      ],
      meaningParts: parseMeaningTemplate(t(locale, "palette.variantNotAnd"), {
        exclude: kwExclude,
        a: valA,
        and: kwAnd,
        include: kwInclude,
        b: valB,
      }),
    });

    if (clauseA.field !== clauseB.field || activeId === "not-and-group") {
      pushVariant({
        id: "not-and-group",
        mid: `NOT (${clauseA.rawClause} AND ${clauseB.rawClause})`,
        formula: [
          { kind: "op", text: "NOT" },
          { kind: "paren", text: "(", diff: true },
          { kind: "slot", text: "A" },
          { kind: "op", text: "AND" },
          { kind: "slot", text: "B" },
          { kind: "paren", text: ")", diff: true },
        ],
        meaningParts: parseMeaningTemplate(t(locale, "palette.variantNotAndGroup"), {
          exclude: kwExclude,
          a: valA,
          and: kwAnd,
          b: valB,
        }),
      });
    }

    pushVariant({
      id: "not-or-group",
      mid: `NOT (${clauseA.rawClause} OR ${clauseB.rawClause})`,
      formula: [
        { kind: "op", text: "NOT" },
        { kind: "paren", text: "(", diff: true },
        { kind: "slot", text: "A" },
        { kind: "op", text: "OR", diff: true },
        { kind: "slot", text: "B" },
        { kind: "paren", text: ")", diff: true },
      ],
      meaningParts: parseMeaningTemplate(t(locale, "palette.variantNotOrGroup"), {
        exclude: kwExclude,
        a: valA,
        and: kwBoth,
        b: valB,
      }),
    });

    pushVariant({
      id: "not-or",
      mid: `NOT ${clauseA.rawClause} OR ${clauseB.rawClause}`,
      formula: [
        { kind: "op", text: "NOT" },
        { kind: "slot", text: "A" },
        { kind: "op", text: "OR", diff: true },
        { kind: "slot", text: "B" },
      ],
      meaningParts: parseMeaningTemplate(t(locale, "palette.variantNotOr"), {
        exclude: kwExclude,
        a: valA,
        or: kwOr,
        include: kwInclude,
        b: valB,
      }),
    });
  } else if (clauseA.field === clauseB.field && clauseB.field !== "server") {
    pushVariant({
      id: "and",
      isDefault: true,
      mid: `${clauseA.rawClause} AND ${clauseB.rawClause}`,
      formula: [
        { kind: "slot", text: "A" },
        { kind: "op", text: "AND" },
        { kind: "slot", text: "B" },
      ],
      meaningParts: parseMeaningTemplate(t(locale, "palette.variantAnd"), {
        include: kwInclude,
        a: valA,
        and: kwAnd,
        b: valB,
      }),
    });
    pushVariant({
      id: "or",
      mid: `${clauseA.rawClause} OR ${clauseB.rawClause}`,
      formula: [
        { kind: "slot", text: "A" },
        { kind: "op", text: "OR", diff: true },
        { kind: "slot", text: "B" },
      ],
      meaningParts: parseMeaningTemplate(t(locale, "palette.variantOr"), {
        include: kwInclude,
        a: valA,
        or: kwOr,
        b: valB,
      }),
    });
  }

  if (variants.length === 0) return null;
  const activeIdx = Math.max(
    0,
    variants.findIndex((v) => v.id === `variant:${activeId}`),
  );
  return { activeIdx, variants, blockStart, blockEnd };
}

type FilterInnerToken =
  | { type: "lparen"; start: number; end: number }
  | { type: "rparen"; start: number; end: number }
  | { type: "not"; start: number; end: number }
  | { type: "binop"; op: "AND" | "OR"; start: number; end: number }
  | {
      type: "clause";
      start: number;
      end: number;
      field: FilterFacet;
      rawValue: string;
      rawClause: string;
    }
  | { type: "other"; start: number; end: number };

function tokenizeFilterInner(inner: string): FilterInnerToken[] {
  return lexQuerySegment(inner, 0, inner.length).map((tok): FilterInnerToken => {
    if (tok.type === "lparen") return { type: "lparen", start: tok.start, end: tok.end };
    if (tok.type === "rparen") return { type: "rparen", start: tok.start, end: tok.end };
    if (tok.type === "not") return { type: "not", start: tok.start, end: tok.end };
    if (tok.type === "and" || tok.type === "or") {
      return {
        type: "binop",
        op: tok.type === "and" ? "AND" : "OR",
        start: tok.start,
        end: tok.end,
      };
    }
    if (
      tok.type === "facet" &&
      tok.field &&
      ((tok.wildcard && (tok.field === "mod" || tok.field === "plugin")) ||
        (tok.quoted && tok.quoteClosed && tok.value.length > 0))
    ) {
      return {
        type: "clause",
        start: tok.start,
        end: tok.end,
        field: tok.field,
        rawValue: inner.slice(tok.valueStart, tok.valueEnd),
        rawClause: inner.slice(tok.start, tok.end),
      };
    }
    return { type: "other", start: tok.start, end: tok.end };
  });
}

export function findVariantRingAtCaret(
  ctx: PaletteContextInput,
  input: string,
  caret: number,
  analysis: QueryAnalysis,
): ActiveVariantRing | null {
  if (analysis.hasHardErrors || isInsideDoubleQuotes(input, caret)) return null;
  const sec = findActiveSection(input, caret);
  if (sec?.kind !== "filters") return null;
  const inner = input.slice(sec.contentStart, sec.contentEnd);
  const tokens = tokenizeFilterInner(inner);
  if (tokens.length < 3) return null;

  const openToClose = new Map<number, number>();
  const stack: number[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const tok = tokens[idx];
    if (tok.type === "lparen") {
      stack.push(idx);
    } else if (tok.type === "rparen") {
      const openIdx = stack.pop();
      if (openIdx === undefined) return null;
      openToClose.set(openIdx, idx);
    }
  }
  if (stack.length > 0) return null;

  // Mark every token strictly inside any NOT (...) group so we never prompt variants
  // whose exclude/include meaning labels would be inverted by an outer negation.
  const insideOuterNot = new Array<boolean>(tokens.length).fill(false);
  const notParenStack: boolean[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    const tok = tokens[idx];
    const inNot = notParenStack.some(Boolean);
    if (tok.type === "lparen") {
      insideOuterNot[idx] = inNot;
      const precededByNot = idx > 0 && tokens[idx - 1].type === "not";
      notParenStack.push(precededByNot);
    } else if (tok.type === "rparen") {
      notParenStack.pop();
      insideOuterNot[idx] = notParenStack.some(Boolean);
    } else {
      insideOuterNot[idx] = inNot;
    }
  }

  interface Candidate {
    family: "not" | "same-field";
    grouped: boolean;
    activeId: VariantId;
    blockStart: number;
    blockEnd: number;
    opStart: number;
    opEnd: number;
    clauseA: VariantClauseRef;
    clauseB: VariantClauseRef;
  }

  const candidates: Candidate[] = [];
  for (let idx = 0; idx < tokens.length; idx += 1) {
    if (insideOuterNot[idx]) continue;
    const prevType = idx > 0 ? tokens[idx - 1].type : null;
    const t0 = tokens[idx];

    // 1. Parenthesized NOT pair: NOT ( A (AND|OR) B )
    if (
      t0.type === "not" &&
      prevType !== "not" &&
      idx + 5 < tokens.length &&
      tokens[idx + 1].type === "lparen" &&
      openToClose.get(idx + 1) === idx + 5 &&
      tokens[idx + 2].type === "clause" &&
      tokens[idx + 3].type === "binop" &&
      tokens[idx + 4].type === "clause" &&
      tokens[idx + 5].type === "rparen"
    ) {
      const a = tokens[idx + 2] as Extract<FilterInnerToken, { type: "clause" }>;
      const op = tokens[idx + 3] as Extract<FilterInnerToken, { type: "binop" }>;
      const b = tokens[idx + 4] as Extract<FilterInnerToken, { type: "clause" }>;
      candidates.push({
        family: "not",
        grouped: true,
        activeId: op.op === "AND" ? "not-and-group" : "not-or-group",
        blockStart: sec.contentStart + t0.start,
        blockEnd: sec.contentStart + tokens[idx + 5].end,
        opStart: sec.contentStart + op.start,
        opEnd: sec.contentStart + op.end,
        clauseA: a,
        clauseB: b,
      });
      continue;
    }

    // 2. Flat NOT pair: NOT A (AND|OR) B
    if (
      t0.type === "not" &&
      prevType !== "not" &&
      idx + 3 < tokens.length &&
      tokens[idx + 1].type === "clause" &&
      tokens[idx + 2].type === "binop" &&
      tokens[idx + 3].type === "clause"
    ) {
      const a = tokens[idx + 1] as Extract<FilterInnerToken, { type: "clause" }>;
      const op = tokens[idx + 2] as Extract<FilterInnerToken, { type: "binop" }>;
      const b = tokens[idx + 3] as Extract<FilterInnerToken, { type: "clause" }>;
      candidates.push({
        family: "not",
        grouped: false,
        activeId: op.op === "AND" ? "not-and" : "not-or",
        blockStart: sec.contentStart + t0.start,
        blockEnd: sec.contentStart + b.end,
        opStart: sec.contentStart + op.start,
        opEnd: sec.contentStart + op.end,
        clauseA: a,
        clauseB: b,
      });
      continue;
    }

    // 3. Flat positive same-field non-server pair: A (AND|OR) B
    if (
      t0.type === "clause" &&
      prevType !== "not" &&
      idx + 2 < tokens.length &&
      tokens[idx + 1].type === "binop" &&
      tokens[idx + 2].type === "clause"
    ) {
      const op = tokens[idx + 1] as Extract<FilterInnerToken, { type: "binop" }>;
      const b = tokens[idx + 2] as Extract<FilterInnerToken, { type: "clause" }>;
      if (t0.field === b.field && t0.field !== "server") {
        candidates.push({
          family: "same-field",
          grouped: false,
          activeId: op.op === "AND" ? "and" : "or",
          blockStart: sec.contentStart + t0.start,
          blockEnd: sec.contentStart + b.end,
          opStart: sec.contentStart + op.start,
          opEnd: sec.contentStart + op.end,
          clauseA: t0,
          clauseB: b,
        });
      }
    }
  }

  const hits = candidates.filter((c) => caret >= c.blockStart && caret <= c.blockEnd);
  if (hits.length === 0) return null;

  const opDist = (c: Candidate): number =>
    caret < c.opStart ? c.opStart - caret : caret > c.opEnd ? caret - c.opEnd : 0;
  hits.sort((a, b) => {
    const distDiff = opDist(a) - opDist(b);
    if (distDiff !== 0) return distDiff;
    if (a.grouped !== b.grouped) return a.grouped ? -1 : 1;
    if (a.family !== b.family) return a.family === "not" ? -1 : 1;
    return a.blockEnd - a.blockStart - (b.blockEnd - b.blockStart);
  });

  const best = hits[0];
  return buildVariantRingForPair(
    ctx,
    input,
    best.blockStart,
    best.blockEnd,
    best.family,
    best.clauseA,
    best.clauseB,
    best.activeId,
  );
}
