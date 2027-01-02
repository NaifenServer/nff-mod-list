import type { Column } from "@tanstack/svelte-table";
import { describe, expect, it, vi } from "vitest";
import type { ModItem } from "../../../../src/domain/shared/catalogSchema.js";
import type { TableColumnFeatures, TableColumnId } from "../../../../src/ui/views/table/columns.js";
import {
  buildFilterColumnMenuItems,
  buildLeafColumnMenuItems,
  resolveNextMenuItemIndex,
  TABLE_NARROW_MEDIA_QUERY,
} from "../../../../src/ui/views/table/headerActions.js";
import { FIXTURE_EN_UI, FIXTURE_ZH_CN_UI } from "../../../fixtures/i18nCatalogs.js";

function makeFakeColumn(options: {
  id: TableColumnId | "custom";
  visible: boolean;
  canHide: boolean;
  withMeta?: boolean;
}): {
  column: Column<TableColumnFeatures, ModItem, unknown>;
  toggleVisibility: ReturnType<typeof vi.fn>;
} {
  const toggleVisibility = vi.fn();
  const column = {
    id: options.id,
    columnDef: options.withMeta === false ? {} : { meta: { id: options.id } },
    getIsVisible: () => options.visible,
    getCanHide: () => options.canHide,
    toggleVisibility,
  } as unknown as Column<TableColumnFeatures, ModItem, unknown>;
  return { column, toggleVisibility };
}

describe("table header action helpers", () => {
  it("exports the narrow-viewport media query matching Minecraft View", () => {
    expect(TABLE_NARROW_MEDIA_QUERY).toBe("(max-width: 51.25rem)");
  });

  it("builds leaf column menu items with localized labels and toggle delegation", () => {
    const nameCol = makeFakeColumn({ id: "name", visible: true, canHide: false });
    const versionCol = makeFakeColumn({ id: "version", visible: false, canHide: true });
    const customCol = makeFakeColumn({
      id: "custom",
      visible: true,
      canHide: true,
      withMeta: false,
    });

    const items = buildLeafColumnMenuItems(
      [nameCol.column, versionCol.column, customCol.column],
      "en",
    );

    expect(items).toHaveLength(3);
    expect(items[0]).toMatchObject({
      id: "name",
      label: FIXTURE_EN_UI.table.colName,
      visible: true,
      canHide: false,
    });
    expect(items[1]).toMatchObject({
      id: "version",
      label: FIXTURE_EN_UI.table.colVersion,
      visible: false,
      canHide: true,
    });
    expect(items[2]).toMatchObject({
      id: "custom",
      label: "custom",
      visible: true,
      canHide: true,
    });

    items[1].onToggle();
    expect(versionCol.toggleVisibility).toHaveBeenCalledTimes(1);
    expect(nameCol.toggleVisibility).not.toHaveBeenCalled();
  });

  it("builds filter column menu items with name pinned and localized labels", () => {
    const onToggle = vi.fn();
    const columnIds: readonly TableColumnId[] = ["icon", "name", "version", "links"];
    const visibility: Record<TableColumnId, boolean> = {
      icon: true,
      name: true,
      secondaryName: true,
      version: false,
      side: true,
      categories: true,
      filename: true,
      links: true,
    };

    const items = buildFilterColumnMenuItems(columnIds, visibility, "zh-CN", onToggle);

    expect(
      items.map((item) => ({ id: item.id, canHide: item.canHide, visible: item.visible })),
    ).toEqual([
      { id: "icon", canHide: true, visible: true },
      { id: "name", canHide: false, visible: true },
      { id: "version", canHide: true, visible: false },
      { id: "links", canHide: true, visible: true },
    ]);
    expect(items[1].label).toBe(FIXTURE_ZH_CN_UI.table.colName);
    expect(items[2].label).toBe(FIXTURE_ZH_CN_UI.table.colVersion);

    items[2].onToggle();
    expect(onToggle).toHaveBeenCalledWith("version");
  });

  it("resolves wrapped keyboard navigation indexes for menu items", () => {
    expect(resolveNextMenuItemIndex(0, "ArrowDown", 3)).toBe(1);
    expect(resolveNextMenuItemIndex(2, "ArrowDown", 3)).toBe(0);
    expect(resolveNextMenuItemIndex(-1, "ArrowDown", 3)).toBe(0);

    expect(resolveNextMenuItemIndex(0, "ArrowUp", 3)).toBe(2);
    expect(resolveNextMenuItemIndex(2, "ArrowUp", 3)).toBe(1);
    expect(resolveNextMenuItemIndex(-1, "ArrowUp", 3)).toBe(2);

    expect(resolveNextMenuItemIndex(2, "Home", 3)).toBe(0);
    expect(resolveNextMenuItemIndex(0, "End", 3)).toBe(2);

    expect(resolveNextMenuItemIndex(0, "ArrowDown", 0)).toBeNull();
    expect(resolveNextMenuItemIndex(0, "ArrowUp", 0)).toBeNull();
    expect(resolveNextMenuItemIndex(0, "Escape", 3)).toBeNull();
    expect(resolveNextMenuItemIndex(0, "Enter", 3)).toBeNull();
  });
});
