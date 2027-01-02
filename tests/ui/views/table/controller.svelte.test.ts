import { afterEach, describe, expect, it, vi } from "vitest";
import type { SortDir, SortField } from "../../../../src/domain/ordering.js";
import type { SideTag } from "../../../../src/domain/shared/side.js";
import { DEFAULT_USER_SETTINGS } from "../../../../src/domain/userSettings.js";
import type { ModDisplaySettings } from "../../../../src/ui/settings/modDisplaySettings.js";
import {
  buildCategoryFilterOptions,
  buildSideFilterOptions,
  COLLAPSED_ROW_SETTLE_MS,
  createDataTableController,
  createTableColumnVisibilityController,
  createTableRowExpansionController,
  getActiveFilterCount,
  type TableColumn,
} from "../../../../src/ui/views/table/controller.svelte.js";

function makeColumn(
  id: string,
  meta: { storeSort?: "name" | "side"; localSortable?: boolean },
): TableColumn {
  return {
    id,
    columnDef: { meta },
  } as unknown as TableColumn;
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("createTableColumnVisibilityController", () => {
  it("prunes overrides whose underlying settings changed", () => {
    let settings = $state<ModDisplaySettings>({
      ...DEFAULT_USER_SETTINGS,
      showFilenames: true,
      showVersion: true,
    });
    const controller = createTableColumnVisibilityController(() => settings);

    controller.reconcileSettings();
    controller.toggleColumn("filename");
    controller.toggleColumn("version");
    expect(controller.effectiveVisibility.filename).toBe(false);
    expect(controller.effectiveVisibility.version).toBe(false);

    settings.showFilenames = false;
    controller.reconcileSettings();

    expect(controller.overrides).not.toHaveProperty("filename");
    expect(controller.overrides).toHaveProperty("version", false);
    expect(controller.effectiveVisibility.filename).toBe(false);
    expect(controller.effectiveVisibility.version).toBe(false);
  });

  it("drops updater overrides that match settings and pins name in toggleColumn", () => {
    const settings: ModDisplaySettings = {
      ...DEFAULT_USER_SETTINGS,
      showFilenames: true,
      showModIcons: false,
    };
    const controller = createTableColumnVisibilityController(() => settings);

    controller.applyUpdater({ filename: false, icon: true });
    expect(controller.overrides).toEqual({ filename: false, icon: true });

    controller.applyUpdater((prev) => ({ ...prev, filename: true }));
    expect(controller.overrides).toEqual({ icon: true });

    controller.toggleColumn("name");
    expect(controller.overrides).not.toHaveProperty("name");
    expect(controller.effectiveVisibility.name).toBeUndefined();

    controller.showAll(["icon", "filename", "version"]);
    expect(controller.overrides).toEqual({ icon: true });
  });
});

describe("createDataTableController sort handoff", () => {
  it("cycles local columns, switches to store sort, and clears local sort on external store change", () => {
    let sortBy = $state<SortField>("name");
    let sortDir = $state<SortDir>("asc");
    const onStoreSort = vi.fn((field: "name" | "side") => {
      if (sortBy === field) {
        sortDir = sortDir === "asc" ? "desc" : "asc";
      } else {
        sortBy = field;
        sortDir = "asc";
      }
    });

    const controller = createDataTableController({
      getSettings: () => DEFAULT_USER_SETTINGS,
      getStoreSort: () => ({ sortBy, sortDir }),
      onStoreSort,
    });

    const nameCol = makeColumn("name", { storeSort: "name" });
    const versionCol = makeColumn("version", { localSortable: true });

    controller.syncStoreSort();
    expect(controller.getColumnSortState(nameCol)).toBe("asc");
    expect(controller.getColumnSortState(versionCol)).toBeNull();

    // Local column cycles asc -> desc -> null and takes priority over store sort.
    controller.handleHeaderSort(versionCol);
    expect(controller.getColumnSortState(versionCol)).toBe("asc");
    expect(controller.getColumnSortState(nameCol)).toBeNull();

    controller.handleHeaderSort(versionCol);
    expect(controller.getColumnSortState(versionCol)).toBe("desc");

    controller.handleHeaderSort(versionCol);
    expect(controller.getColumnSortState(versionCol)).toBeNull();
    expect(controller.getColumnSortState(nameCol)).toBe("asc");

    // Store-backed column clears local sort and invokes onStoreSort.
    controller.handleHeaderSort(versionCol);
    expect(controller.localSorting).toEqual([{ id: "version", desc: false }]);
    controller.handleHeaderSort(nameCol);
    expect(controller.localSorting).toEqual([]);
    expect(onStoreSort).toHaveBeenCalledWith("name");

    // External store sort change clears local sort via syncStoreSort().
    controller.syncStoreSort();
    controller.handleHeaderSort(versionCol);
    expect(controller.localSorting).toEqual([{ id: "version", desc: false }]);
    sortBy = "side";
    sortDir = "desc";
    controller.syncStoreSort();
    expect(controller.localSorting).toEqual([]);
    expect(controller.getColumnSortState(makeColumn("side", { storeSort: "side" }))).toBe("desc");
  });
});

describe("filter helpers", () => {
  it("builds side/category filter options and counts active filters", () => {
    const sideCounts: Record<SideTag, number> = {
      server: 2,
      client: 1,
      unknown: 0,
    };
    const sideOpts = buildSideFilterOptions(sideCounts, "en");
    expect(sideOpts.map((o) => [o.value, o.count])).toEqual([
      ["server", 2],
      ["client", 1],
      ["unknown", 0],
    ]);

    const catOpts = buildCategoryFilterOptions([
      { id: "tech", label: "Technology", count: 4 },
      { id: "magic", label: "Magic", count: 1 },
    ]);
    expect(catOpts).toEqual([
      { value: "tech", label: "Technology", count: 4 },
      { value: "magic", label: "Magic", count: 1 },
    ]);

    expect(getActiveFilterCount("side", ["server", "client"], ["tech"])).toBe(2);
    expect(getActiveFilterCount("categories", ["server"], ["tech", "magic", "util"])).toBe(3);
    expect(getActiveFilterCount(undefined, ["server"], ["tech"])).toBe(0);
  });
});

describe("createTableRowExpansionController", () => {
  it("tracks expand/collapse settle timer, categories, reset, and destroy", () => {
    vi.useFakeTimers();
    const expansion = createTableRowExpansionController();

    expansion.toggleRow("mod-1");
    expect(expansion.expandedRowIds.has("mod-1")).toBe(true);
    expect(expansion.collapsedRowIds.has("mod-1")).toBe(false);

    expansion.toggleRow("mod-1");
    expect(expansion.expandedRowIds.has("mod-1")).toBe(false);
    expect(expansion.collapsedRowIds.has("mod-1")).toBe(true);

    vi.advanceTimersByTime(COLLAPSED_ROW_SETTLE_MS - 1);
    expect(expansion.collapsedRowIds.has("mod-1")).toBe(true);

    vi.advanceTimersByTime(1);
    expect(expansion.collapsedRowIds.has("mod-1")).toBe(false);

    expansion.toggleCategory("mod-1");
    expect(expansion.expandedCategoryRowIds.has("mod-1")).toBe(true);
    expansion.toggleCategory("mod-1");
    expect(expansion.expandedCategoryRowIds.has("mod-1")).toBe(false);

    expansion.toggleRow("mod-2");
    expansion.toggleCategory("mod-2");
    expansion.toggleRow("mod-2");
    expect(expansion.collapsedRowIds.has("mod-2")).toBe(true);
    expansion.reset();
    expect(expansion.expandedRowIds.size).toBe(0);
    expect(expansion.expandedCategoryRowIds.size).toBe(0);
    expect(expansion.collapsedRowIds.size).toBe(0);

    expansion.toggleRow("mod-3");
    expansion.toggleRow("mod-3");
    expect(expansion.collapsedRowIds.has("mod-3")).toBe(true);
    expansion.destroy();
    expect(expansion.collapsedRowIds.size).toBe(0);
  });

  it("ignores interactive targets and active text selection in handleRowClick", () => {
    const selectionText = { value: "" };
    vi.stubGlobal("window", {
      getSelection: () => ({ toString: () => selectionText.value }),
    });

    const expansion = createTableRowExpansionController();
    const interactiveTarget = { closest: (sel: string) => (sel === "a, button" ? {} : null) };
    const plainTarget = { closest: () => null };

    expansion.handleRowClick("mod-1", { target: interactiveTarget } as unknown as MouseEvent);
    expect(expansion.expandedRowIds.has("mod-1")).toBe(false);

    selectionText.value = "selected text";
    expansion.handleRowClick("mod-1", { target: plainTarget } as unknown as MouseEvent);
    expect(expansion.expandedRowIds.has("mod-1")).toBe(false);

    selectionText.value = "   ";
    expansion.handleRowClick("mod-1", { target: plainTarget } as unknown as MouseEvent);
    expect(expansion.expandedRowIds.has("mod-1")).toBe(true);

    expansion.destroy();
  });
});
