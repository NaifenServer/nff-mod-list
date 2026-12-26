import type { Locale } from "../../domain/locale.js";
import { canonicalizeQueryForApply } from "../../domain/query/apply.js";
import { t } from "../../i18n/messages.js";
import type {
  ActiveVariantRing,
  PaletteItem,
  PaletteModelResult,
  VariantFormulaToken,
  VariantMeaningPart,
} from "./types.js";

export interface PalettePlaceholderParts {
  before: string;
  hasKey: boolean;
  after: string;
}

const PLACEHOLDER_TOKEN = "__KEY__";

export function resolveActiveVariants(
  model: PaletteModelResult,
  caret: number,
  selectionEnd: number,
): ActiveVariantRing | null {
  return caret === selectionEnd && !model.hasHardErrors && model.mode === "query"
    ? model.variantRing
    : null;
}

export function resolveVariantKey(activeVariants: ActiveVariantRing | null): string {
  return activeVariants
    ? `${activeVariants.blockStart}:${activeVariants.blockEnd}:${activeVariants.variants[activeVariants.activeIdx]?.id ?? ""}`
    : "";
}

export function buildVariantPaletteItems(activeVariants: ActiveVariantRing | null): PaletteItem[] {
  if (!activeVariants) return [];
  return activeVariants.variants.map((variant, idx) => ({
    id: variant.id,
    groupId: "query-variants",
    kind: "variant" as const,
    primaryText: variant.query,
    active: idx === activeVariants.activeIdx,
    iconKey: "query" as const,
    fillRule: "query" as const,
    fillValue: variant.query,
    fillCaret: variant.caret,
    execute: {
      type: "apply-query" as const,
      query: canonicalizeQueryForApply(variant.query),
    },
  }));
}

export function resolveEnabledItems(
  model: PaletteModelResult,
  showVariantRing: boolean,
  variantItems: PaletteItem[],
): PaletteItem[] {
  if (showVariantRing) {
    const previewMods = model.items.filter((item) => item.kind === "mod" && !item.disabled);
    return [...variantItems, ...previewMods];
  }
  return model.items.filter((item) => !item.disabled);
}

export function resolveSelectedItem(
  enabledItems: readonly PaletteItem[],
  selectedId: string,
): PaletteItem | null {
  return enabledItems.find((item) => item.id === selectedId) ?? enabledItems[0] ?? null;
}

export function resolveSelectedDomId(selectedItem: PaletteItem | null): string | undefined {
  return selectedItem ? `cmd-opt-${selectedItem.id}` : undefined;
}

export function resolveSelectionMove(
  enabledItems: readonly PaletteItem[],
  selectedItem: PaletteItem | null,
  delta: number,
): PaletteItem | null {
  if (enabledItems.length === 0) return null;
  const currentIdx = enabledItems.findIndex((item) => item.id === (selectedItem?.id ?? ""));
  const baseIdx = currentIdx === -1 ? 0 : currentIdx;
  const nextIdx = (baseIdx + delta + enabledItems.length) % enabledItems.length;
  return enabledItems[nextIdx] ?? null;
}

export function buildPlaceholderParts(locale: Locale): PalettePlaceholderParts {
  const template = t(locale, "palette.inputPlaceholder", { key: PLACEHOLDER_TOKEN });
  const idx = template.indexOf(PLACEHOLDER_TOKEN);
  if (idx === -1) return { before: template, hasKey: false, after: "" };
  return {
    before: template.slice(0, idx),
    hasKey: true,
    after: template.slice(idx + PLACEHOLDER_TOKEN.length),
  };
}

export function formulaTokenClass(token: VariantFormulaToken): string {
  const base =
    token.kind === "paren"
      ? "vt vtParen"
      : token.kind === "slot"
        ? "vt vtSlot"
        : token.text === "NOT"
          ? "vt vtNot"
          : token.text === "OR"
            ? "vt vtOr"
            : "vt vtAnd";
  return token.diff ? `${base} vtDiff` : base;
}

export function meaningPartClass(part: VariantMeaningPart): string {
  switch (part.kind) {
    case "exclude":
      return "mpExclude";
    case "include":
      return "mpInclude";
    case "and":
      return "mpAnd";
    case "or":
      return "mpOr";
    case "paren":
      return "mpParen";
    case "val":
      return "mpVal";
    case "punct":
      return "mpPunct";
  }
}
