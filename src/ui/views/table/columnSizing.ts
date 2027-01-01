import type { ModItem } from "../../../domain/catalogSchema.js";
import type { Locale } from "../../../domain/locale.js";
import { getModDisplayNames } from "../../../domain/localize/catalog.js";
import { translateCategory } from "../../../i18n/messages.js";
import { shouldShowMissingZhBadge } from "../../shared/catalogPresentation.js";
import type { TableColumnId } from "./columns.js";

export const MIN_TABLE_WIDTH = 1040;

export type MeasureKind = "sans" | "mono" | "badge";

export interface TableColumnSizingInput {
  visibleColumnIds: readonly TableColumnId[];
  mods: readonly ModItem[];
  locale: Locale;
  showMissingZhBadge: boolean;
  containerWidth: number;
  measureText?: (text: string, kind: MeasureKind) => number;
}

export interface TableColumnSizingResult {
  widths: Record<TableColumnId, number>;
  totalWidth: number;
  maxVisibleCategoryPills: number;
}

interface ColumnSpec {
  min: number;
  base: number;
  fixed: boolean;
  maxIdeal: number;
}

const COLUMN_SPECS: Record<TableColumnId, ColumnSpec> = {
  icon: { min: 44, base: 44, fixed: true, maxIdeal: 44 },
  name: { min: 140, base: 198, fixed: false, maxIdeal: 560 },
  secondaryName: { min: 112, base: 176, fixed: false, maxIdeal: 460 },
  version: { min: 84, base: 104, fixed: false, maxIdeal: 240 },
  side: { min: 108, base: 176, fixed: false, maxIdeal: 184 },
  categories: { min: 136, base: 224, fixed: false, maxIdeal: 520 },
  filename: { min: 130, base: 156, fixed: false, maxIdeal: 880 },
  links: { min: 124, base: 124, fixed: true, maxIdeal: 124 },
};

const FONT_MAP: Record<MeasureKind, string> = {
  sans: '500 12.5px Inter, "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif',
  mono: '400 11.5px "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, monospace',
  badge: '400 11px Inter, "PingFang SC", "Noto Sans CJK SC", system-ui, sans-serif',
};

let cachedCtx: CanvasRenderingContext2D | null | undefined;

function getCanvasCtx(): CanvasRenderingContext2D | null {
  if (cachedCtx !== undefined) return cachedCtx;
  if (typeof document === "undefined") {
    cachedCtx = null;
    return null;
  }
  try {
    const canvas = document.createElement("canvas");
    cachedCtx = canvas.getContext("2d");
  } catch {
    cachedCtx = null;
  }
  return cachedCtx;
}

function isWideChar(code: number): boolean {
  return (
    (code >= 0x2e80 && code <= 0xa4cf) ||
    (code >= 0xac00 && code <= 0xd7a3) ||
    (code >= 0xf900 && code <= 0xfaff) ||
    (code >= 0xfe30 && code <= 0xfe6f) ||
    (code >= 0xff00 && code <= 0xff60) ||
    (code >= 0xffe0 && code <= 0xffe6)
  );
}

function estimateTextWidth(text: string, kind: MeasureKind): number {
  const unit = kind === "mono" ? 7.2 : kind === "badge" ? 6.6 : 7.0;
  let width = 0;
  for (let i = 0; i < text.length; i += 1) {
    const code = text.charCodeAt(i);
    width += isWideChar(code) ? unit * 1.85 : unit;
  }
  return width;
}

function createDefaultMeasurer(): (text: string, kind: MeasureKind) => number {
  const ctx = getCanvasCtx();
  const cache = new Map<string, number>();
  return (text: string, kind: MeasureKind): number => {
    if (!text) return 0;
    const key = `${kind}:${text}`;
    const hit = cache.get(key);
    if (hit !== undefined) return hit;
    let width: number;
    if (ctx) {
      ctx.font = FONT_MAP[kind];
      width = ctx.measureText(text).width;
    } else {
      width = estimateTextWidth(text, kind);
    }
    cache.set(key, width);
    return width;
  };
}

export function resolveMaxVisibleCategoryPills(categoriesColWidth: number): number {
  if (categoriesColWidth <= 230) return 2;
  if (categoriesColWidth <= 305) return 3;
  if (categoriesColWidth <= 380) return 4;
  if (categoriesColWidth <= 455) return 5;
  return 6;
}

function computeIdealWidths(
  mods: readonly ModItem[],
  locale: Locale,
  showMissingZhBadge: boolean,
  measure: (text: string, kind: MeasureKind) => number,
): Record<TableColumnId, number> {
  const ideals: Record<TableColumnId, number> = {
    icon: COLUMN_SPECS.icon.min,
    name: 100,
    secondaryName: 112,
    version: 84,
    side: 108,
    categories: 136,
    filename: 130,
    links: COLUMN_SPECS.links.min,
  };

  for (const mod of mods) {
    const names = getModDisplayNames(mod, locale);
    const missingZh = shouldShowMissingZhBadge(mod, locale, showMissingZhBadge);
    const nameW = Math.ceil(28 + 20 + measure(names.primary, "sans") + (missingZh ? 56 : 0) + 12);
    if (nameW > ideals.name) ideals.name = nameW;

    if (names.secondary) {
      const secW = Math.ceil(20 + measure(names.secondary, "sans") + 10);
      if (secW > ideals.secondaryName) ideals.secondaryName = secW;
    }

    const verW = Math.ceil(20 + measure(mod.version, "mono") + 10);
    if (verW > ideals.version) ideals.version = verW;

    if (mod.kind !== "plugin") {
      const sideW = mod.side === "both_required" ? 172 : mod.side === "unknown" ? 118 : 108;
      if (sideW > ideals.side) ideals.side = sideW;
    }

    if (mod.categories.length > 0) {
      let catsW = 20;
      for (let i = 0; i < mod.categories.length; i += 1) {
        if (i > 0) catsW += 4;
        const label = translateCategory(mod.categories[i], locale);
        catsW += Math.ceil(measure(label, "badge") + 22);
      }
      if (catsW > ideals.categories) ideals.categories = catsW;
    }

    const fileW = Math.ceil(20 + measure(mod.filename, "mono") + 10);
    if (fileW > ideals.filename) ideals.filename = fileW;
  }

  for (const colId of Object.keys(COLUMN_SPECS) as TableColumnId[]) {
    const spec = COLUMN_SPECS[colId];
    ideals[colId] = Math.min(spec.maxIdeal, Math.max(spec.min, ideals[colId]));
  }

  return ideals;
}

export function computeTableColumnWidths(input: TableColumnSizingInput): TableColumnSizingResult {
  const { visibleColumnIds, mods, locale, showMissingZhBadge, containerWidth } = input;
  const measure = input.measureText ?? createDefaultMeasurer();
  const ideals = computeIdealWidths(mods, locale, showMissingZhBadge, measure);

  const widths: Record<TableColumnId, number> = {
    icon: COLUMN_SPECS.icon.min,
    name: COLUMN_SPECS.name.base,
    secondaryName: COLUMN_SPECS.secondaryName.base,
    version: COLUMN_SPECS.version.base,
    side: COLUMN_SPECS.side.base,
    categories: COLUMN_SPECS.categories.base,
    filename: COLUMN_SPECS.filename.base,
    links: COLUMN_SPECS.links.min,
  };

  const targetWidth = Math.max(MIN_TABLE_WIDTH, Math.floor(containerWidth));
  const flexCols: TableColumnId[] = [];
  let sum = 0;

  for (const colId of visibleColumnIds) {
    const spec = COLUMN_SPECS[colId];
    if (spec.fixed) {
      widths[colId] = spec.min;
    } else {
      flexCols.push(colId);
      // Avoid hoarding whitespace in short columns while keeping wide columns capped at base initially.
      widths[colId] = Math.min(spec.base, Math.max(spec.min, ideals[colId]));
    }
    sum += widths[colId];
  }

  if (sum > targetWidth && flexCols.length > 0) {
    let excess = sum - targetWidth;
    for (let i = flexCols.length - 1; i >= 0 && excess > 0; i -= 1) {
      const colId = flexCols[i];
      const shrinkable = widths[colId] - COLUMN_SPECS[colId].min;
      const take = Math.min(excess, shrinkable);
      widths[colId] -= take;
      excess -= take;
    }
    sum = visibleColumnIds.reduce((acc, id) => acc + widths[id], 0);
  }

  // Pass 1: Strict left-to-right waterfall so every column shows its full content first.
  let surplus = Math.max(0, targetWidth - sum);
  for (const colId of flexCols) {
    if (surplus <= 0) break;
    const needed = Math.max(0, ideals[colId] - widths[colId]);
    if (needed <= 0) continue;
    const grant = Math.min(surplus, needed);
    widths[colId] += grant;
    surplus -= grant;
  }

  // Pass 2: Distribute any leftover surplus after every visible column fits its content.
  if (surplus > 0 && flexCols.length > 0) {
    const totalWeight = flexCols.reduce((acc, id) => acc + COLUMN_SPECS[id].base, 0);
    let distributed = 0;
    for (const colId of flexCols) {
      const share = Math.floor((surplus * COLUMN_SPECS[colId].base) / totalWeight);
      widths[colId] += share;
      distributed += share;
    }
    const remainder = surplus - distributed;
    if (remainder > 0) {
      widths[flexCols[0]] += remainder;
    }
  }

  const totalWidth = visibleColumnIds.reduce((acc, id) => acc + widths[id], 0);
  return {
    widths,
    totalWidth,
    maxVisibleCategoryPills: resolveMaxVisibleCategoryPills(widths.categories),
  };
}
