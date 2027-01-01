import { analyzeQuery } from "../../domain/query/analyze.js";
import type { QueryAnalysis } from "../../domain/query/types.js";
import {
  handleOperatorAutoCapOnSpace,
  handleQuoteOvertype,
  structuredUnitDelete,
} from "./editor.js";
import { applyTabCompletion } from "./operations.js";
import type { ActiveVariantRing, PaletteItem, PaletteModelResult } from "./types.js";

export interface PaletteKeyInput {
  selectionStart: number | null;
  selectionEnd: number | null;
}

export interface PaletteKeyContext {
  isMac: boolean;
  searchValue: string;
  analysis?: QueryAnalysis;
  caretIndex: number;
  selectionEnd: number;
  input: PaletteKeyInput | null;
  caretLineInfo: () => { line: number; total: number } | null;
}

export type PaletteKeyDecision =
  | { type: "none" }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "apply-draft"; nextInput: string; caret: number }
  | { type: "overtype-quote"; caret: number }
  | { type: "move-selection"; delta: number }
  | { type: "sync-caret" }
  | { type: "completion"; reverse: boolean }
  | { type: "enter" };

/** Maps a palette textarea keydown onto a palette-level decision. */
export function resolvePaletteKeydown(
  event: KeyboardEvent,
  ctx: PaletteKeyContext,
): PaletteKeyDecision {
  if (event.isComposing || event.keyCode === 229) return { type: "none" };

  const modPrimary = ctx.isMac ? event.metaKey && !event.ctrlKey : event.ctrlKey && !event.metaKey;
  const keyLower = event.key.toLowerCase();

  // Session Undo / Redo (Ctrl/Cmd+Z, Ctrl+Shift+Z / Cmd+Shift+Z / Ctrl+Y).
  if (modPrimary && !event.altKey && keyLower === "z") {
    return event.shiftKey ? { type: "redo" } : { type: "undo" };
  }
  if (!ctx.isMac && event.ctrlKey && !event.altKey && !event.shiftKey && keyLower === "y") {
    return { type: "redo" };
  }

  // Backspace modifier split: plain Backspace = native 1-char delete; Ctrl/Option+Backspace = unit delete.
  if (event.key === "Backspace") {
    const unitMod = ctx.isMac
      ? event.altKey && !event.metaKey && !event.ctrlKey
      : event.ctrlKey && !event.altKey && !event.metaKey;
    if (unitMod && ctx.input) {
      const result = structuredUnitDelete(
        ctx.analysis ?? ctx.searchValue,
        ctx.input.selectionStart ?? ctx.caretIndex,
        ctx.input.selectionEnd ?? ctx.selectionEnd,
      );
      return { type: "apply-draft", nextInput: result.nextInput, caret: result.caret };
    }
    return { type: "none" };
  }

  // Quote overtype: `"` right before closing `"` inside quotes advances past it.
  if (event.key === '"' && !event.ctrlKey && !event.metaKey && !event.altKey && ctx.input) {
    const overtype = handleQuoteOvertype(
      ctx.analysis ?? ctx.searchValue,
      ctx.input.selectionStart ?? ctx.caretIndex,
      ctx.input.selectionEnd ?? ctx.selectionEnd,
    );
    if (overtype) {
      return { type: "overtype-quote", caret: overtype.caret };
    }
  }

  // Operator auto-capitalization on Space (`not ` -> `NOT `).
  if (event.key === " " && !event.ctrlKey && !event.metaKey && !event.altKey && ctx.input) {
    const start = ctx.input.selectionStart ?? ctx.caretIndex;
    const end = ctx.input.selectionEnd ?? ctx.selectionEnd;
    if (start === end) {
      const autoCap = handleOperatorAutoCapOnSpace(ctx.analysis ?? ctx.searchValue, start);
      if (autoCap) {
        return { type: "apply-draft", nextInput: autoCap.nextInput, caret: autoCap.caret };
      }
    }
  }

  if (event.key === "ArrowDown" || event.key === "ArrowUp") {
    const delta = event.key === "ArrowDown" ? 1 : -1;
    const collapsed = ctx.input !== null && ctx.input.selectionStart === ctx.input.selectionEnd;
    const lines = collapsed ? ctx.caretLineInfo() : null;
    if (lines && lines.total > 1) {
      const atListEdge = delta > 0 ? lines.line === lines.total - 1 : lines.line === 0;
      if (!atListEdge) return { type: "none" };
    }
    return { type: "move-selection", delta };
  }

  // ArrowLeft/ArrowRight/Home/End are pure caret movement (never trigger completions).
  if (
    event.key === "ArrowLeft" ||
    event.key === "ArrowRight" ||
    event.key === "Home" ||
    event.key === "End"
  ) {
    return { type: "sync-caret" };
  }

  if (event.key === "Tab") {
    return { type: "completion", reverse: event.shiftKey };
  }

  if (event.key === "Enter") {
    return { type: "enter" };
  }

  return { type: "none" };
}

export interface PaletteCompletionContext {
  showVariantRing: boolean;
  activeVariants: ActiveVariantRing | null;
  model: PaletteModelResult;
  selectedItem: PaletteItem | null;
  searchValue: string;
  reverse: boolean;
}

export interface PaletteCompletionResult {
  handled: boolean;
  draft: { nextInput: string; caret: number } | null;
}

function resolveVariantCycleDraft(
  activeVariants: ActiveVariantRing | null,
  delta: number,
): { nextInput: string; caret: number } | null {
  if (!activeVariants || activeVariants.variants.length === 0) return null;
  const total = activeVariants.variants.length;
  const nextIdx = (activeVariants.activeIdx + delta + total) % total;
  const nextVariant = activeVariants.variants[nextIdx];
  if (!nextVariant) return null;
  return { nextInput: nextVariant.query, caret: nextVariant.caret };
}

/** Resolves Tab completion into a draft fill, or reports that the key is unhandled. */
export function resolvePaletteCompletion(ctx: PaletteCompletionContext): PaletteCompletionResult {
  if (ctx.showVariantRing && ctx.activeVariants) {
    return {
      handled: true,
      draft: resolveVariantCycleDraft(ctx.activeVariants, ctx.reverse ? -1 : 1),
    };
  }
  if (ctx.model.zeroMatchAction) {
    const { nextInput, caret } = ctx.model.zeroMatchAction.tabFill;
    return { handled: true, draft: { nextInput, caret } };
  }
  if (ctx.model.operatorTabFill && !ctx.reverse) {
    const { nextInput, caret } = ctx.model.operatorTabFill;
    return { handled: true, draft: { nextInput, caret } };
  }
  const item = ctx.selectedItem;
  if (!item || item.disabled) return { handled: false, draft: null };
  const next = applyTabCompletion(item);
  if (next === null) return { handled: false, draft: null };
  return { handled: true, draft: { nextInput: next, caret: item.fillCaret ?? next.length } };
}

export type PaletteEnterAction =
  | { type: "zero-match"; query: string }
  | { type: "execute"; item: PaletteItem }
  | { type: "jump-error" };

/** Resolves Enter against the current model and selection. */
export function resolvePaletteEnter(
  model: PaletteModelResult,
  selectedItem: PaletteItem | null,
): PaletteEnterAction | null {
  if (model.zeroMatchAction) {
    return { type: "zero-match", query: model.zeroMatchAction.enterApply };
  }
  if (selectedItem && !selectedItem.disabled) {
    return { type: "execute", item: selectedItem };
  }
  if (model.isBlockedApply) {
    return { type: "jump-error" };
  }
  return null;
}

export function isPaletteQueryApplyBlocked(model: PaletteModelResult, query: string): boolean {
  return model.isBlockedApply || analyzeQuery(query, undefined, { forApply: true }).hasHardErrors;
}
