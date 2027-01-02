import { describe, expect, it } from "vitest";
import type { ModItem } from "../../../../src/domain/shared/catalogSchema.js";
import {
  computeTableColumnWidths,
  MIN_TABLE_WIDTH,
  resolveMaxVisibleCategoryPills,
} from "../../../../src/ui/views/table/columnSizing.js";
import type { TableColumnId } from "../../../../src/ui/views/table/columns.js";

const ALL_COLS: readonly TableColumnId[] = [
  "icon",
  "name",
  "secondaryName",
  "version",
  "side",
  "categories",
  "filename",
  "links",
];

function makeMod(overrides: Partial<ModItem> = {}): ModItem {
  const id = overrides.id ?? "custom-table-mod";
  return {
    id,
    modId: overrides.modId ?? id,
    filename: overrides.filename ?? "custom-table-mod-1.21.1-neoforge-1.0.0.jar",
    source: "server",
    kind: overrides.kind ?? "mod",
    nameZh: overrides.nameZh ?? "测试模组",
    nameEn: overrides.nameEn ?? "Custom Table Mod",
    version: overrides.version ?? "1.0",
    side: overrides.side ?? "server_only",
    sideDetail: "test",
    iconUrl: null,
    description: "Recipe viewer",
    categories: overrides.categories ?? ["utility"],
    links: { modrinth: null, curseforge: null, mcmod: null },
    searchFallbacks: {
      modrinth: "https://modrinth.com/mods?q=custom-table-mod",
      curseforge: "https://www.curseforge.com/minecraft/search?search=custom-table-mod",
      mcmod: "https://search.mcmod.cn/s?key=custom-table-mod",
    },
  };
}

// Deterministic 10px/char measurer for crystal-clear priority assertions
const fixedMeasure = (text: string) => text.length * 10;

describe("table column width priority sizing", () => {
  it("expands truncated columns strictly left-to-right before widening later columns", () => {
    const mod = makeMod({
      nameEn: "A".repeat(30), // ideal ~360px (> base 198)
      nameZh: "B".repeat(25), // ideal ~280px (> base 176)
      filename: "C".repeat(50), // ideal ~530px (> base 156)
      version: "1.0", // short (< base 104)
    });

    const res = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [mod],
      locale: "en",
      showMissingZhBadge: false,
      containerWidth: 1350,
      measureText: fixedMeasure,
    });

    // Leftmost flexible column (`name`) gets satisfied first!
    expect(res.widths.name).toBe(360);
    // `secondaryName` receives the remaining surplus before `filename`
    expect(res.widths.secondaryName).toBeGreaterThan(176);
    expect(res.widths.secondaryName).toBeLessThan(280);
    expect(res.widths.filename).toBe(156);
    expect(res.totalWidth).toBe(1350);
  });

  it("does not hoard whitespace in short columns while filename needs room", () => {
    const mod = makeMod({
      nameEn: "JEI", // short
      nameZh: "JEI", // short
      version: "1.0", // short
      side: "server_only", // 108px
      categories: ["utility"], // short
      filename: "very-long-mod-filename-with-loader-and-mc-version-1.21.1-neoforge-19.21.0.247.jar",
    });

    const res = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [mod],
      locale: "en",
      showMissingZhBadge: false,
      containerWidth: 1280,
      measureText: fixedMeasure,
    });

    expect(res.widths.version).toBe(84);
    expect(res.widths.secondaryName).toBe(112);
    expect(res.widths.filename).toBeGreaterThan(400);
    expect(res.totalWidth).toBe(1280);
  });

  it("distributes extra ultrawide space across flexible columns while keeping icon and links fixed", () => {
    const mod = makeMod({
      nameEn: "JEI",
      nameZh: "物品管理器",
      version: "1.0",
      filename: "jei.jar",
    });

    const res = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [mod],
      locale: "en",
      showMissingZhBadge: false,
      containerWidth: 2560,
      measureText: fixedMeasure,
    });

    expect(res.widths.icon).toBe(44);
    expect(res.widths.links).toBe(124);
    expect(res.totalWidth).toBe(2560);
    expect(res.widths.name).toBeGreaterThan(198);
    expect(res.widths.filename).toBeGreaterThan(156);
  });

  it("reserves missing-Chinese badge width only when the shared predicate applies", () => {
    const mod: ModItem = {
      ...makeMod({ nameEn: "A".repeat(20) }),
      modId: "sodium",
      nameZh: null,
      nameEn: "A".repeat(20),
    };

    const zhWithBadge = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [mod],
      locale: "zh-CN",
      showMissingZhBadge: true,
      containerWidth: 1400,
      measureText: fixedMeasure,
    });
    const zhWithoutBadge = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [mod],
      locale: "zh-CN",
      showMissingZhBadge: false,
      containerWidth: 1400,
      measureText: fixedMeasure,
    });
    const enWithBadge = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [mod],
      locale: "en",
      showMissingZhBadge: true,
      containerWidth: 1400,
      measureText: fixedMeasure,
    });

    expect(zhWithBadge.widths.name).toBe(316);
    expect(zhWithoutBadge.widths.name).toBe(260);
    expect(enWithBadge.widths.name).toBe(260);
  });

  it("keeps MIN_TABLE_WIDTH on narrow viewports so horizontal scroll remains intact", () => {
    const res = computeTableColumnWidths({
      visibleColumnIds: ALL_COLS,
      mods: [makeMod()],
      locale: "en",
      showMissingZhBadge: false,
      containerWidth: 390,
      measureText: fixedMeasure,
    });

    expect(res.totalWidth).toBe(MIN_TABLE_WIDTH);
  });

  it("scales visible category pills with allocated column width", () => {
    expect(resolveMaxVisibleCategoryPills(180)).toBe(2);
    expect(resolveMaxVisibleCategoryPills(260)).toBe(3);
    expect(resolveMaxVisibleCategoryPills(340)).toBe(4);
    expect(resolveMaxVisibleCategoryPills(420)).toBe(5);
    expect(resolveMaxVisibleCategoryPills(520)).toBe(6);
  });
});
