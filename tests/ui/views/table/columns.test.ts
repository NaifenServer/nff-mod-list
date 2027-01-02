import { createTable, type SortingState } from "@tanstack/svelte-table";
import { describe, expect, it } from "vitest";
import type { ModItem } from "../../../../src/domain/shared/catalogSchema.js";
import type { Locale } from "../../../../src/i18n/locale.js";
import {
  createTableColumns,
  TABLE_COLUMN_LABEL_KEYS,
  tableColumnFeatures,
} from "../../../../src/ui/views/table/columns.js";
import { FIXTURE_EN_MODS, FIXTURE_ZH_CN_MODS } from "../../../fixtures/i18nCatalogs.js";

function makeMod(overrides: Partial<ModItem> & { id: string; nameEn: string }): ModItem {
  return {
    modId: overrides.id,
    filename: `${overrides.id}.jar`,
    source: "server",
    kind: "mod",
    loader: "Fabric",
    nameZh: null,
    version: "1.0.0",
    side: "both_required",
    sideDetail: "Test",
    iconUrl: null,
    description: null,
    categories: [],
    links: {
      modrinth: null,
      curseforge: null,
      mcmod: null,
    },
    searchFallbacks: {
      modrinth: "https://modrinth.com/mods?q=test",
      curseforge: "https://www.curseforge.com/minecraft/search?search=test",
      mcmod: "https://search.mcmod.cn/s?key=test",
    },
    ...overrides,
  };
}

function getSortedIds(mods: readonly ModItem[], locale: Locale, sorting: SortingState): string[] {
  const table = createTable({
    features: tableColumnFeatures,
    columns: createTableColumns(() => locale),
    data: [...mods],
    getRowId: (row) => row.id,
    state: { sorting },
  });
  return table.getRowModel().rows.map((row) => row.id);
}

describe("Data Table View columns", () => {
  it("defines label keys for all 8 columns", () => {
    expect(Object.keys(TABLE_COLUMN_LABEL_KEYS)).toEqual([
      "icon",
      "name",
      "secondaryName",
      "version",
      "side",
      "categories",
      "filename",
      "links",
    ]);
  });

  it("exposes locale-aware name and secondaryName accessors", () => {
    const mods: ModItem[] = [
      makeMod({ id: "both", nameEn: "Alpha", nameZh: "甲" }),
      makeMod({ id: "en-only", nameEn: "Beta", nameZh: null }),
      makeMod({ id: "same", nameEn: "Gamma", nameZh: "Gamma" }),
    ];

    const enTable = createTable({
      features: tableColumnFeatures,
      columns: createTableColumns(() => "en"),
      data: mods,
      getRowId: (row) => row.id,
    });
    expect(enTable.getRow("both")?.getValue("name")).toBe("Alpha");
    expect(enTable.getRow("both")?.getValue("secondaryName")).toBe("甲");
    expect(enTable.getRow("en-only")?.getValue("secondaryName")).toBeUndefined();
    expect(enTable.getRow("same")?.getValue("secondaryName")).toBeUndefined();

    const zhTable = createTable({
      features: tableColumnFeatures,
      columns: createTableColumns(() => "zh-CN"),
      data: mods,
      getRowId: (row) => row.id,
    });
    expect(zhTable.getRow("both")?.getValue("name")).toBe("甲");
    expect(zhTable.getRow("both")?.getValue("secondaryName")).toBe("Alpha");
    expect(zhTable.getRow("en-only")?.getValue("name")).toBe("Beta");
    expect(zhTable.getRow("en-only")?.getValue("secondaryName")).toBeUndefined();
    expect(zhTable.getRow("same")?.getValue("secondaryName")).toBeUndefined();
  });

  it("uses locale file mod names ahead of catalog fallbacks", () => {
    const fallbackEnName = "Just Enough Items";
    const zhLocaleName = FIXTURE_ZH_CN_MODS.modNames.jei ?? "";
    const mods: ModItem[] = [
      makeMod({ id: "jei", modId: "jei", nameEn: fallbackEnName, nameZh: null }),
    ];

    const enTable = createTable({
      features: tableColumnFeatures,
      columns: createTableColumns(() => "en"),
      data: mods,
      getRowId: (row) => row.id,
    });
    expect(enTable.getRow("jei")?.getValue("name")).toBe(
      FIXTURE_EN_MODS.modNames.jei ?? fallbackEnName,
    );
    expect(enTable.getRow("jei")?.getValue("secondaryName")).toBe(zhLocaleName);

    const zhTable = createTable({
      features: tableColumnFeatures,
      columns: createTableColumns(() => "zh-CN"),
      data: mods,
      getRowId: (row) => row.id,
    });
    expect(zhTable.getRow("jei")?.getValue("name")).toBe(zhLocaleName);
    expect(zhTable.getRow("jei")?.getValue("secondaryName")).toBe(
      FIXTURE_EN_MODS.modNames.jei ?? fallbackEnName,
    );
  });

  it("keeps empty secondaryName rows last on both ascending and descending sort", () => {
    const mods: ModItem[] = [
      makeMod({ id: "missing", nameEn: "Missing", nameZh: null }),
      makeMod({ id: "b", nameEn: "B", nameZh: "Beta" }),
      makeMod({ id: "a", nameEn: "A", nameZh: "Alpha" }),
      makeMod({ id: "same", nameEn: "Same", nameZh: "Same" }),
    ];

    const asc = getSortedIds(mods, "en", [{ id: "secondaryName", desc: false }]);
    expect(asc.slice(0, 2)).toEqual(["a", "b"]);
    expect(asc.slice(2).sort()).toEqual(["missing", "same"]);

    const desc = getSortedIds(mods, "en", [{ id: "secondaryName", desc: true }]);
    expect(desc.slice(0, 2)).toEqual(["b", "a"]);
    expect(desc.slice(2).sort()).toEqual(["missing", "same"]);
  });

  it("sorts categories by localized label with primary-name tie-breaker and empties last", () => {
    const mods: ModItem[] = [
      makeMod({ id: "none", nameEn: "Zeta", categories: [] }),
      makeMod({ id: "util-b", nameEn: "Broom", categories: ["utility"] }),
      makeMod({ id: "misc", nameEn: "Misc", categories: ["misc"] }),
      makeMod({ id: "tech", nameEn: "Engine", categories: ["technology"] }),
      makeMod({ id: "util-a", nameEn: "Apple", categories: ["utility"] }),
    ];

    // en fixture labels start `en:` so they sort before the untranslated `misc`;
    // zh-CN fixture labels start `zh-CN:` so `misc` sorts before them.
    expect(getSortedIds(mods, "en", [{ id: "categories", desc: false }])).toEqual([
      "tech",
      "util-a",
      "util-b",
      "misc",
      "none",
    ]);
    expect(getSortedIds(mods, "en", [{ id: "categories", desc: true }])).toEqual([
      "misc",
      "util-b",
      "util-a",
      "tech",
      "none",
    ]);

    expect(getSortedIds(mods, "zh-CN", [{ id: "categories", desc: false }])).toEqual([
      "misc",
      "tech",
      "util-a",
      "util-b",
      "none",
    ]);
    expect(getSortedIds(mods, "zh-CN", [{ id: "categories", desc: true }])).toEqual([
      "util-b",
      "util-a",
      "tech",
      "misc",
      "none",
    ]);
  });

  it("uses numeric-aware sorting for version and filename", () => {
    const mods: ModItem[] = [
      makeMod({ id: "v10", nameEn: "Mod C", version: "1.10.0", filename: "mod-10.jar" }),
      makeMod({ id: "v2", nameEn: "Mod A", version: "1.2.0", filename: "mod-2.jar" }),
      makeMod({ id: "v1", nameEn: "Mod B", version: "1.1.0", filename: "mod-1.jar" }),
    ];

    expect(getSortedIds(mods, "en", [{ id: "version", desc: false }])).toEqual(["v1", "v2", "v10"]);
    expect(getSortedIds(mods, "en", [{ id: "filename", desc: false }])).toEqual([
      "v1",
      "v2",
      "v10",
    ]);
  });
});
