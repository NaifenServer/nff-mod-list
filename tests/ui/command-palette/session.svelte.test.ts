import { afterEach, describe, expect, it, vi } from "vitest";
import type { ModItem, ServerCatalog } from "../../../src/domain/shared/catalogSchema.js";
import type { Locale } from "../../../src/i18n/locale.js";
import * as analyzeModule from "../../../src/domain/query/analyze.js";
import { buildSearchFallbacks } from "../../../src/domain/shared/searchFallbacks.js";
import {
  createPaletteSession,
  type PaletteCaretLineInfo,
  type PaletteKeyEventLike,
  type PaletteSessionHost,
  type PaletteSessionStateInput,
} from "../../../src/ui/command-palette/session.svelte.js";
import { FIXTURE_EN_UI, FIXTURE_ZH_CN_UI } from "../../fixtures/i18nCatalogs.js";

function makeMod(overrides: Partial<ModItem> & { id: string; nameEn: string }): ModItem {
  const { id, nameEn, ...rest } = overrides;
  return {
    id,
    modId: id,
    filename: `${id}.jar`,
    source: "server",
    kind: "mod",
    nameZh: null,
    nameEn,
    version: "1.0.0",
    side: "both_required",
    sideDetail: "Modrinth",
    iconUrl: null,
    description: null,
    categories: [],
    links: { modrinth: null, curseforge: null, mcmod: null },
    searchFallbacks: buildSearchFallbacks(nameEn, rest.nameZh ?? null, rest.kind ?? "mod"),
    ...rest,
  };
}

const sampleMods: ModItem[] = [
  makeMod({
    id: "lithium",
    nameZh: "锂",
    nameEn: "Lithium",
    side: "server_only",
    categories: ["性能优化"],
    links: {
      modrinth: "https://modrinth.com/mod/lithium",
      curseforge: null,
      mcmod: null,
    },
  }),
  makeMod({
    id: "twilight",
    nameZh: "暮色森林",
    nameEn: "The Twilight Forest",
    side: "both_required",
    categories: ["冒险"],
  }),
  makeMod({
    id: "essentialsx",
    nameZh: "基础插件",
    nameEn: "EssentialsX",
    kind: "plugin",
    side: "server_only",
    categories: ["管理"],
  }),
];

const sampleServers: ServerCatalog[] = [
  {
    id: "isg",
    name: "ISG 1.3",
    loader: "Forge + Paper",
    mcVersion: "1.16.5",
    port: 25565,
    lastSyncedAt: "2026-12-10T00:00:00Z",
    mods: sampleMods,
  },
  {
    id: "ncraft",
    name: "NCraft",
    loader: "Forge",
    mcVersion: "1.20.1",
    port: null,
    lastSyncedAt: "2026-12-10T00:00:00Z",
    mods: [sampleMods[0]],
  },
];

function makeState(overrides: Partial<PaletteSessionStateInput> = {}): PaletteSessionStateInput {
  const locale: Locale = overrides.locale ?? "en";
  const ui = locale === "zh-CN" ? FIXTURE_ZH_CN_UI : FIXTURE_EN_UI;
  return {
    paletteQuery: "",
    locale,
    servers: sampleServers,
    activeServer: sampleServers[0],
    sideFilters: [],
    sideCounts: { server: 3, client: 1, unknown: 0 },
    categoryFilters: [],
    availableCategories: [
      { id: "optimization", label: ui.category.optimization, count: 1 },
      { id: "adventure", label: ui.category.adventure, count: 1 },
      { id: "management", label: ui.category.management, count: 1 },
    ],
    sortBy: "name",
    sortDir: "asc",
    theme: "auto",
    allowThemeToggle: true,
    filteredCount: sampleMods.length,
    ...overrides,
  };
}

function makeKeyEvent(
  key: string,
  overrides: Partial<Omit<PaletteKeyEventLike, "key" | "preventDefault">> = {},
): PaletteKeyEventLike & { prevented: boolean } {
  const evt = {
    key,
    ctrlKey: false,
    metaKey: false,
    altKey: false,
    shiftKey: false,
    prevented: false,
    preventDefault() {
      evt.prevented = true;
    },
    ...overrides,
  };
  return evt;
}

function createTestHarness(options?: {
  isMac?: boolean;
  state?: Partial<PaletteSessionStateInput>;
  deferFrames?: boolean;
}) {
  const state = $state<PaletteSessionStateInput>(makeState(options?.state));
  let selStart = 0;
  let selEnd = 0;
  let caretLineInfo: PaletteCaretLineInfo | null = { line: 0, total: 1 };
  let closedCount = 0;
  const pendingFrames: Array<() => void> = [];

  const host: PaletteSessionHost = {
    isMac: options?.isMac ?? false,
    getState: () => state,
    onClose: () => {
      closedCount += 1;
    },
    resetFilters: vi.fn(),
    copyServerPort: vi.fn(),
    exportFiltered: vi.fn(),
    cycleTheme: vi.fn(),
    applyQuery: vi.fn(),
    openSettings: vi.fn(),
    openExternal: vi.fn(),
    getInputSelection: () => ({ start: selStart, end: selEnd }),
    focusInputSelection: vi.fn((start: number, end: number) => {
      selStart = start;
      selEnd = end;
    }),
    positionInputCaret: vi.fn((position: number, maxLength: number) => {
      const clamped = Math.min(Math.max(position, 0), maxLength);
      selStart = clamped;
      selEnd = clamped;
      return clamped;
    }),
    resizeInput: vi.fn(),
    syncMirrorScroll: vi.fn(),
    getCaretLineInfo: () => caretLineInfo,
    scrollItemIntoView: vi.fn(),
    measureVariantOverflow: vi.fn(() => false),
    afterRender: (fn) => {
      fn();
    },
    scheduleFrame: (fn) => {
      if (options?.deferFrames) {
        pendingFrames.push(fn);
      } else {
        fn();
      }
    },
  };

  const session = createPaletteSession(host);

  return {
    session,
    host,
    state,
    get closedCount() {
      return closedCount;
    },
    get selection() {
      return { start: selStart, end: selEnd };
    },
    setSelection(start: number, end = start) {
      selStart = start;
      selEnd = end;
      session.syncCaretState();
    },
    setCaretLineInfo(info: PaletteCaretLineInfo | null) {
      caretLineInfo = info;
    },
    flushFrames() {
      while (pendingFrames.length > 0) {
        const next = pendingFrames.shift();
        next?.();
      }
    },
    type(value: string, caret = value.length) {
      selStart = caret;
      selEnd = caret;
      session.handleTextInput(value, caret);
    },
    press(key: string, overrides?: Partial<Omit<PaletteKeyEventLike, "key" | "preventDefault">>) {
      const evt = makeKeyEvent(key, overrides);
      session.handleKeydown(evt);
      return evt;
    },
  };
}

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("createPaletteSession lifecycle and hints", () => {
  it("opens with select-all for an existing query, opens empty, and resets on close", () => {
    const h = createTestHarness({ state: { paletteQuery: 'Filters:(Side:"Server")' } });
    expect(h.session.isOpen).toBe(false);
    expect(h.session.stableHints).toEqual([]);

    h.session.open();
    expect(h.session.isOpen).toBe(true);
    expect(h.session.searchValue).toBe('Filters:(Side:"Server")');
    expect(h.selection).toEqual({ start: 0, end: 'Filters:(Side:"Server")'.length });
    expect(h.session.stableHints.length).toBeGreaterThan(0);

    h.session.close();
    expect(h.session.isOpen).toBe(false);
    expect(h.session.stableHints).toEqual([]);
    expect(h.session.diagPulse).toBe(false);
    expect(h.session.compactMeanings).toBe(false);

    h.state.paletteQuery = "";
    h.session.open();
    expect(h.session.searchValue).toBe("");
    expect(h.selection).toEqual({ start: 0, end: 0 });
    expect(h.session.model.mode).toBe("root");
  });

  it("updates model and stableHints across typing, value pickers, zero-match, blocked apply, and OS unit-delete labels", () => {
    const h = createTestHarness({ isMac: false });
    h.session.open();

    // Typing `:` exposes facet fill hints and preserves array identity when hints don't change.
    h.type(":");
    const firstHints = h.session.stableHints;
    expect(firstHints.map((item) => item.id)).toEqual([
      "navigate",
      "autocomplete",
      "execute",
      "close",
    ]);
    expect(firstHints.find((item) => item.id === "autocomplete")?.keys).toEqual(["Tab"]);
    expect(firstHints.find((item) => item.id === "execute")?.label).toBe(
      FIXTURE_EN_UI.palette.hintOpen,
    );

    h.press("ArrowDown");
    expect(h.session.stableHints).toBe(firstHints);

    // Tab fills the selected facet and opens value picker.
    const tabEvt = h.press("Tab");
    expect(tabEvt.prevented).toBe(true);
    expect(h.session.model.mode).toBe("filter-values");
    expect(h.session.stableHints.find((item) => item.id === "delete-unit")?.keys).toEqual([
      "Ctrl+⌫",
    ]);

    // Zero-match inside quotes -> Exit quotes hint + Enter Apply.
    const quoted = 'Filters:(Mod:"customlib")';
    h.type(quoted, 'Filters:(Mod:"customlib'.length);
    expect(h.session.model.zeroMatchAction?.kind).toBe("exit-quotes");
    expect(h.session.stableHints.find((item) => item.id === "autocomplete")?.label).toBe(
      FIXTURE_EN_UI.palette.hintExitQuotes,
    );
    expect(h.session.stableHints.find((item) => item.id === "execute")?.label).toBe(
      FIXTURE_EN_UI.palette.hintApply,
    );

    // Zero-match unquoted -> auto-quote fill hint + Enter Apply.
    h.type("Mod:customlib");
    expect(h.session.model.zeroMatchAction?.kind).toBe("auto-quote");
    expect(h.session.stableHints.find((item) => item.id === "autocomplete")?.label).toBe(
      FIXTURE_EN_UI.palette.hintFill,
    );

    // Hard syntax error -> jump to error hint.
    h.type('Filters:(Side:"Server" && Category:"A")', 5);
    expect(h.session.model.isBlockedApply).toBe(true);
    expect(h.session.stableHints.find((item) => item.id === "execute")?.label).toBe(
      FIXTURE_EN_UI.palette.hintJumpToError,
    );

    // macOS shows Option+Backspace symbol.
    const mac = createTestHarness({ isMac: true, state: { locale: "zh-CN" } });
    mac.session.open();
    mac.type('筛选:(端侧:"服务端")', '筛选:(端侧:"服务端"'.length);
    expect(mac.session.stableHints.find((item) => item.id === "delete-unit")?.keys).toEqual(["⌥⌫"]);
  });
});

describe("createPaletteSession variant ring and keyboard editing", () => {
  it("cycles Query Variants forward and backward with Tab and Shift+Tab, and applies active variant on Enter", () => {
    const h = createTestHarness();
    h.session.open();

    const start = 'Filters:(NOT Server:"NCraft" AND Server:"ISG 1.3")';
    h.type(start, start.indexOf("AND"));
    expect(h.session.showVariantRing).toBe(true);
    expect(h.session.activeVariants?.variants).toHaveLength(3);
    expect(h.session.activeVariants?.activeIdx).toBe(0);
    expect(h.session.selectedItem?.id).toBe("variant:not-and");
    expect(h.session.stableHints.find((item) => item.id === "autocomplete")?.keys).toEqual([
      "Tab",
      "⇧Tab",
    ]);

    // Explicitly move selection down inside the ring; next Tab still snaps to the newly active variant.
    h.press("ArrowDown");
    expect(h.session.selectedItem?.id).toBe("variant:not-or-group");

    expect(h.press("Tab").prevented).toBe(true);
    expect(h.session.activeVariants?.activeIdx).toBe(1);
    expect(h.session.selectedItem?.id).toBe("variant:not-or-group");
    expect(h.session.searchValue).toBe('Filters:(NOT (Server:"NCraft" OR Server:"ISG 1.3"))');

    expect(h.press("Tab").prevented).toBe(true);
    expect(h.session.activeVariants?.activeIdx).toBe(2);
    expect(h.session.searchValue).toBe('Filters:(NOT Server:"NCraft" OR Server:"ISG 1.3")');

    // Shift+Tab cycles backward.
    expect(h.press("Tab", { shiftKey: true }).prevented).toBe(true);
    expect(h.session.activeVariants?.activeIdx).toBe(1);
    expect(h.session.selectedItem?.id).toBe("variant:not-or-group");

    // Enter applies canonical active variant and closes.
    expect(h.press("Enter").prevented).toBe(true);
    expect(h.host.applyQuery).toHaveBeenCalledWith(
      'Filters:(NOT (Server:"NCraft" OR Server:"ISG 1.3"))',
    );
    expect(h.closedCount).toBe(1);
    expect(h.session.isOpen).toBe(false);
  });

  it("handles quote overtype and operator auto-capitalization on Space", () => {
    const h = createTestHarness();
    h.session.open();

    h.type('Filters:(Mod:"lib")', 17);
    const quoteEvt = h.press('"');
    expect(quoteEvt.prevented).toBe(true);
    expect(h.session.caretIndex).toBe(18);
    expect(h.selection).toEqual({ start: 18, end: 18 });

    h.type("Filters:(not", 12);
    const spaceEvt = h.press(" ");
    expect(spaceEvt.prevented).toBe(true);
    expect(h.session.searchValue).toBe("Filters:(NOT ");
    expect(h.session.caretIndex).toBe(13);

    h.type('Filters:(Side:"Server" and', 26);
    expect(h.press(" ").prevented).toBe(true);
    expect(h.session.searchValue).toBe('Filters:(Side:"Server" AND ');

    h.type('Filters:(Side:"Server"or', 24);
    expect(h.press(" ").prevented).toBe(true);
    expect(h.session.searchValue).toBe('Filters:(Side:"Server" OR ');

    // Unmatched root `not` supports Tab auto-capitalization.
    h.type("not", 3);
    expect(h.press("Tab").prevented).toBe(true);
    expect(h.session.searchValue).toBe("NOT ");
    expect(h.session.caretIndex).toBe(4);
  });

  it("performs structured unit delete on Ctrl+Backspace (non-Mac) and Option+Backspace (Mac), leaving plain Backspace alone", () => {
    const win = createTestHarness({ isMac: false });
    win.session.open();
    win.type('Filters:(Server:"NCraft")', 24);

    // Plain Backspace is not intercepted.
    expect(win.press("Backspace").prevented).toBe(false);
    // Option+Backspace is not intercepted on non-Mac.
    expect(win.press("Backspace", { altKey: true }).prevented).toBe(false);

    // Ctrl+Backspace deletes value -> empty quotes -> removes empty clause & wrapper.
    expect(win.press("Backspace", { ctrlKey: true }).prevented).toBe(true);
    expect(win.session.searchValue).toBe('Filters:(Server:"")');
    expect(win.session.caretIndex).toBe(17);

    expect(win.press("Backspace", { ctrlKey: true }).prevented).toBe(true);
    expect(win.session.searchValue).toBe("");
    expect(win.session.caretIndex).toBe(0);

    // macOS uses Option+Backspace instead of Ctrl+Backspace.
    const mac = createTestHarness({ isMac: true });
    mac.session.open();
    mac.type('Filters:(Server:"NCraft")', 24);
    expect(mac.press("Backspace", { ctrlKey: true }).prevented).toBe(false);
    expect(mac.press("Backspace", { altKey: true }).prevented).toBe(true);
    expect(mac.session.searchValue).toBe('Filters:(Server:"")');
    expect(mac.session.caretIndex).toBe(17);
  });

  it("restores searchValue and exact caretIndex across undo and redo for completions, variant cycles, and unit deletes", () => {
    const h = createTestHarness({ isMac: false });
    h.session.open();

    h.type(":");
    const colonCaret = h.session.caretIndex;
    h.press("Tab"); // fills first facet (Server:"")
    const filledValue = h.session.searchValue;
    const filledCaret = h.session.caretIndex;
    expect(filledValue).toBe(`Filters:(${FIXTURE_EN_UI.palette.facetServer}:"")`);

    // Delete the empty facet via Ctrl+Backspace.
    h.press("Backspace", { ctrlKey: true });
    expect(h.session.searchValue).toBe("");

    // Undo restores facet fill and caret.
    expect(h.press("z", { ctrlKey: true }).prevented).toBe(true);
    expect(h.session.searchValue).toBe(filledValue);
    expect(h.session.caretIndex).toBe(filledCaret);

    // Undo again restores `:`.
    expect(h.press("z", { ctrlKey: true }).prevented).toBe(true);
    expect(h.session.searchValue).toBe(":");
    expect(h.session.caretIndex).toBe(colonCaret);

    // Redo via Ctrl+Y and Ctrl+Shift+Z.
    expect(h.press("y", { ctrlKey: true }).prevented).toBe(true);
    expect(h.session.searchValue).toBe(filledValue);
    expect(h.session.caretIndex).toBe(filledCaret);

    expect(h.press("z", { ctrlKey: true }).prevented).toBe(true);
    expect(h.press("Z", { ctrlKey: true, shiftKey: true }).prevented).toBe(true);
    expect(h.session.searchValue).toBe(filledValue);
    expect(h.session.caretIndex).toBe(filledCaret);

    // macOS Cmd+Z / Cmd+Shift+Z across variant cycle.
    const mac = createTestHarness({ isMac: true });
    mac.session.open();
    const initial = 'Filters:(NOT Server:"NCraft" AND Server:"ISG 1.3")';
    const initialCaret = initial.indexOf("AND");
    mac.type(initial, initialCaret);
    mac.press("Tab");
    const cycled = mac.session.searchValue;
    const cycledCaret = mac.session.caretIndex;
    expect(cycled).toBe('Filters:(NOT (Server:"NCraft" OR Server:"ISG 1.3"))');

    mac.press("z", { metaKey: true });
    expect(mac.session.searchValue).toBe(initial);
    expect(mac.session.caretIndex).toBe(initialCaret);

    mac.press("z", { metaKey: true, shiftKey: true });
    expect(mac.session.searchValue).toBe(cycled);
    expect(mac.session.caretIndex).toBe(cycledCaret);
  });
});

describe("createPaletteSession apply, blocked errors, actions, and edge guards", () => {
  it("blocks Enter on hard syntax errors, pulses diagPulse, jumps to primaryError.start, and cancels timer on close", () => {
    vi.useFakeTimers();
    const h = createTestHarness();
    h.session.open();

    const broken = 'Filters:(Side:"Server" && Category:"A")';
    h.type(broken, 2);
    const err = h.session.model.analysis.primaryError;
    expect(err).not.toBeNull();

    expect(h.press("Enter").prevented).toBe(true);
    expect(h.host.applyQuery).not.toHaveBeenCalled();
    expect(h.closedCount).toBe(0);
    expect(h.session.isOpen).toBe(true);
    expect(h.session.diagPulse).toBe(true);
    expect(h.session.caretIndex).toBe(err?.start);

    vi.advanceTimersByTime(320);
    expect(h.session.diagPulse).toBe(false);

    // Trigger again and close early — timer does not crash or leak state.
    h.press("Enter");
    expect(h.session.diagPulse).toBe(true);
    h.session.close();
    expect(h.session.diagPulse).toBe(false);
    vi.advanceTimersByTime(500);
    expect(h.session.diagPulse).toBe(false);
  });

  it("blocks Enter when another clause has a hard error even while picking a valid facet value", () => {
    const h = createTestHarness();
    h.session.open();
    h.type('Filters:(Foo:"x" AND Side:"")', 27);
    expect(h.session.model.isBlockedApply).toBe(true);
    expect(h.session.enabledItems.length).toBeGreaterThan(0);

    h.press("Enter");
    expect(h.host.applyQuery).not.toHaveBeenCalled();
    expect(h.closedCount).toBe(0);
    expect(h.session.caretIndex).toBe(h.session.model.analysis.primaryError?.start);
  });

  it("applies valid queries, zero-match queries, actions, and external mod links", () => {
    const h = createTestHarness();
    h.session.open();

    // Zero-match Enter applies auto-quoted query and closes.
    h.type("Mod:customlib");
    h.press("Enter");
    expect(h.host.applyQuery).toHaveBeenCalledWith('Filters:(Mod:"customlib")');
    expect(h.closedCount).toBe(1);

    // Root actions.
    const actionExpectations: Array<[string, () => void]> = [
      ["action:reset-filters", () => expect(h.host.resetFilters).toHaveBeenCalledTimes(1)],
      ["action:copy-port", () => expect(h.host.copyServerPort).toHaveBeenCalledTimes(1)],
      ["action:export-txt", () => expect(h.host.exportFiltered).toHaveBeenCalledWith("text")],
      [
        "action:export-markdown",
        () => expect(h.host.exportFiltered).toHaveBeenCalledWith("markdown"),
      ],
      ["action:open-settings", () => expect(h.host.openSettings).toHaveBeenCalledTimes(1)],
      ["action:cycle-theme", () => expect(h.host.cycleTheme).toHaveBeenCalledTimes(1)],
    ];
    for (const [id, verify] of actionExpectations) {
      h.session.open();
      h.type("");
      const item = h.session.enabledItems.find((entry) => entry.id === id);
      expect(item, id).toBeDefined();
      if (!item) continue;
      h.session.executeItem(item);
      verify();
    }

    // Open mod external link.
    h.session.open();
    h.type("lithium");
    const modItem = h.session.enabledItems.find((entry) => entry.id === "mod:lithium");
    expect(modItem).toBeDefined();
    if (modItem) {
      h.session.executeItem(modItem);
      expect(h.host.openExternal).toHaveBeenCalledWith("https://modrinth.com/mod/lithium");
    }
  });

  it("respects multi-line ArrowUp/ArrowDown edges, defers ArrowLeft/Right caret sync, ignores IME composition, and dedups pointer hover", () => {
    const h = createTestHarness({ deferFrames: true });
    h.session.open();
    h.type(":");
    const firstId = h.session.selectedItem?.id;

    // Middle line: ArrowDown/ArrowUp let native caret movement proceed.
    h.setCaretLineInfo({ line: 1, total: 3 });
    expect(h.press("ArrowDown").prevented).toBe(false);
    expect(h.press("ArrowUp").prevented).toBe(false);
    expect(h.session.selectedItem?.id).toBe(firstId);

    // Bottom line: ArrowDown moves selection.
    h.setCaretLineInfo({ line: 2, total: 3 });
    expect(h.press("ArrowDown").prevented).toBe(true);
    expect(h.session.selectedItem?.id).not.toBe(firstId);

    // Top line: ArrowUp wraps selection back.
    h.setCaretLineInfo({ line: 0, total: 3 });
    expect(h.press("ArrowUp").prevented).toBe(true);
    expect(h.session.selectedItem?.id).toBe(firstId);

    // IME composing / keyCode 229 ignored.
    expect(h.press("Enter", { isComposing: true }).prevented).toBe(false);
    expect(h.press("Tab", { keyCode: 229 }).prevented).toBe(false);
    expect(h.host.applyQuery).not.toHaveBeenCalled();

    // ArrowLeft syncs caret on next frame.
    expect(h.press("ArrowLeft").prevented).toBe(false);
    h.setSelection(0, 0);
    h.flushFrames();
    expect(h.session.caretIndex).toBe(0);

    // Pointer hover selects item and ignores duplicate coordinates.
    const second = h.session.enabledItems[1];
    const third = h.session.enabledItems[2];
    expect(second && third).toBeTruthy();
    if (second && third) {
      h.session.handleRowPointerMove({ clientX: 10, clientY: 20 }, second);
      expect(h.session.selectedItem?.id).toBe(second.id);
      h.session.handleRowPointerMove({ clientX: 10, clientY: 20 }, third);
      expect(h.session.selectedItem?.id).toBe(second.id);
      h.session.handleRowPointerMove({ clientX: 11, clientY: 20 }, third);
      expect(h.session.selectedItem?.id).toBe(third.id);
    }
  });

  it("analyzes a single session keystroke exactly once across model, hints, and keydown guards", () => {
    const cleanup = $effect.root(() => {
      const h = createTestHarness();
      h.session.open();
      const spy = vi.spyOn(analyzeModule, "analyzeQuery");
      try {
        const cases: Array<[string, number]> = [
          ['Filters:(Server:"ISG 1.3" AND Side:"Client")', 40],
          ['Filters:(Server:"ISG 1.3" AND Mod:"lit")', 38],
          ['Filters:(Side:"Server") AND Sorts:(Name:ASC)', 44],
          ['Filters:(Mod:"")', 14],
        ];
        for (const [value, caret] of cases) {
          spy.mockClear();
          h.type(value, caret);
          void h.session.model;
          void h.session.stableHints;
          h.press("a");
          h.press(" ");
          h.press('"');
          expect(spy, value).toHaveBeenCalledTimes(1);
        }

        // Case 3 trigger reuses precomputed filter section analysis across all facet menu items.
        spy.mockClear();
        const case3 = 'Filters:(Side:"Client") :';
        h.type(case3, case3.length);
        void h.session.model;
        expect(spy.mock.calls.length).toBeLessThanOrEqual(3);
      } finally {
        spy.mockRestore();
      }
    });
    cleanup();
  });

  it("reconciles hidden selection without resurrection and preserves variant pick on intra-block caret moves", () => {
    const cleanup = $effect.root(() => {
      const h = createTestHarness();
      h.session.open();

      const firstId = h.session.enabledItems[0]?.id;
      const target = h.session.enabledItems[2];
      expect(firstId && target && target.id !== firstId).toBe(true);
      if (target) {
        h.session.select(target.id);
        expect(h.session.selectedItem?.id).toBe(target.id);

        // Hide previously selected item by typing a non-matching query, then clear back.
        h.type('Filters:(Mod:"zzzz_no_match")', 28);
        expect(h.session.enabledItems.some((item) => item.id === target.id)).toBe(false);
        h.type("", 0);
        expect(h.session.selectedItem?.id).toBe(firstId);
      }

      // Variant ring: moving caret 1 char inside the same variant block preserves manual pick.
      const q = 'Filters:(Server:"ISG 1.3" AND Side:"Client")';
      h.type(q, q.indexOf("ISG 1.3") + 1);
      expect(h.session.showVariantRing).toBe(true);
      const otherVariant = h.session.variantItems.find((item) => !item.active);
      expect(otherVariant).toBeTruthy();
      if (otherVariant) {
        h.session.select(otherVariant.id);
        expect(h.session.selectedItem?.id).toBe(otherVariant.id);
        const nextCaret = q.indexOf("ISG 1.3") + 2;
        h.setSelection(nextCaret, nextCaret);
        h.press("ArrowRight");
        h.flushFrames();
        expect(h.session.selectedItem?.id).toBe(otherVariant.id);
      }
    });
    cleanup();
  });
});
