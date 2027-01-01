import { afterEach, describe, expect, it, vi } from "vitest";

const { autoUpdateMock, computePositionMock } = vi.hoisted(() => ({
  autoUpdateMock: vi.fn(),
  computePositionMock: vi.fn(),
}));

vi.mock("@floating-ui/dom", () => ({
  autoUpdate: autoUpdateMock,
  computePosition: computePositionMock,
  flip: () => ({ name: "flip" }),
  offset: (px: number) => ({ name: "offset", options: px }),
  shift: (opts: { padding: number }) => ({ name: "shift", options: opts }),
}));

import { syncModalDialog } from "../../../src/ui/shared/modalDialog.js";
import { attachAnchoredPopover } from "../../../src/ui/shared/popover.js";

interface Deferred<T> {
  promise: Promise<T>;
  resolve: (value: T) => void;
}

function createDeferred<T>(): Deferred<T> {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((r) => {
    resolve = r;
  });
  return { promise, resolve };
}

function createFakeWindow() {
  const listeners = new Map<string, Set<{ fn: EventListener; capture: boolean }>>();

  const win = {
    addEventListener: (
      type: string,
      fn: EventListener,
      capture?: boolean | AddEventListenerOptions,
    ) => {
      const cap = typeof capture === "boolean" ? capture : Boolean(capture?.capture);
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add({ fn, capture: cap });
    },
    removeEventListener: (
      type: string,
      fn: EventListener,
      capture?: boolean | EventListenerOptions,
    ) => {
      const cap = typeof capture === "boolean" ? capture : Boolean(capture?.capture);
      const set = listeners.get(type);
      if (!set) return;
      for (const entry of set) {
        if (entry.fn === fn && entry.capture === cap) {
          set.delete(entry);
        }
      }
    },
    dispatch: (type: string, event: unknown) => {
      listeners.get(type)?.forEach((entry) => {
        entry.fn(event as Event);
      });
    },
    listenerCount: (type: string) => listeners.get(type)?.size ?? 0,
  };

  return win;
}

function createFakeElement(
  win: ReturnType<typeof createFakeWindow>,
  options?: { width?: number; height?: number },
) {
  let open = false;
  const el = {
    ownerDocument: { defaultView: win },
    style: { width: "" },
    children: new Set<unknown>(),
    showPopover: vi.fn(() => {
      open = true;
    }),
    hidePopover: vi.fn(() => {
      open = false;
    }),
    matches: vi.fn((selector: string) => selector === ":popover-open" && open),
    focus: vi.fn(),
    contains: vi.fn((node: unknown) => node === el || el.children.has(node)),
    getBoundingClientRect: () => ({
      left: 0,
      top: 0,
      right: options?.width ?? 100,
      bottom: options?.height ?? 40,
      width: options?.width ?? 100,
      height: options?.height ?? 40,
    }),
  };
  return el;
}

function createFakeDialog(rect = { left: 100, top: 100, right: 300, bottom: 250 }) {
  const listeners = new Map<string, Set<EventListener>>();
  const dialog = {
    open: false,
    showModal: vi.fn(() => {
      dialog.open = true;
    }),
    close: vi.fn(() => {
      if (!dialog.open) return;
      dialog.open = false;
      dialog.dispatch("close", {});
    }),
    addEventListener: (type: string, fn: EventListener) => {
      let set = listeners.get(type);
      if (!set) {
        set = new Set();
        listeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      listeners.get(type)?.delete(fn);
    },
    dispatch: (type: string, event: unknown) => {
      listeners.get(type)?.forEach((fn) => {
        fn(event as Event);
      });
    },
    listenerCount: (type: string) => listeners.get(type)?.size ?? 0,
    getBoundingClientRect: () => rect,
  };
  return dialog;
}

afterEach(() => {
  vi.unstubAllGlobals();
  autoUpdateMock.mockReset();
  computePositionMock.mockReset();
});

describe("attachAnchoredPopover", () => {
  it("opens, focuses initially, syncs width before computePosition, and cleans up", async () => {
    const win = createFakeWindow();
    const popoverEl = createFakeElement(win);
    const referenceEl = createFakeElement(win, { width: 120 });
    const observeEl = createFakeElement(win, { width: 240 });
    const stopAutoUpdate = vi.fn();
    const onPosition = vi.fn();
    const onClose = vi.fn();
    const focusInitial = vi.fn();
    let observedWidthAtCompute = "";
    let updateCallback: (() => void) | null = null;

    autoUpdateMock.mockImplementation((_ref, _pop, cb: () => void) => {
      updateCallback = cb;
      cb();
      return stopAutoUpdate;
    });
    computePositionMock.mockImplementation(async (_ref, pop: { style: { width: string } }) => {
      observedWidthAtCompute = pop.style.width;
      return { x: 42, y: 84 };
    });

    const cleanup = attachAnchoredPopover({
      popoverEl: popoverEl as unknown as HTMLElement,
      referenceEl: referenceEl as unknown as HTMLElement,
      observeEl: observeEl as unknown as HTMLElement,
      placement: "bottom-end",
      offsetPx: 4,
      shiftPadding: 8,
      measureWidth: (_ref, obs) => obs.getBoundingClientRect().width - 4,
      onPosition,
      onClose,
      focusInitial,
    });

    expect(popoverEl.showPopover).toHaveBeenCalledTimes(1);
    expect(focusInitial).toHaveBeenCalledWith(popoverEl);
    expect(autoUpdateMock).toHaveBeenCalledWith(observeEl, popoverEl, expect.any(Function));
    expect(updateCallback).not.toBeNull();

    await Promise.resolve();
    await Promise.resolve();

    expect(observedWidthAtCompute).toBe("236px");
    expect(popoverEl.style.width).toBe("236px");
    expect(onPosition).toHaveBeenCalledWith({ x: 42, y: 84, width: 236 });

    cleanup();
    expect(stopAutoUpdate).toHaveBeenCalledTimes(1);
    expect(popoverEl.hidePopover).toHaveBeenCalledTimes(1);
    expect(win.listenerCount("pointerdown")).toBe(0);
    expect(win.listenerCount("keydown")).toBe(0);
  });

  it("ignores stale async computePosition results after cleanup", async () => {
    const win = createFakeWindow();
    const popoverEl = createFakeElement(win);
    const referenceEl = createFakeElement(win);
    const deferred = createDeferred<{ x: number; y: number }>();
    const onPosition = vi.fn();

    autoUpdateMock.mockImplementation((_ref, _pop, cb: () => void) => {
      cb();
      return () => {};
    });
    computePositionMock.mockReturnValue(deferred.promise);

    const cleanup = attachAnchoredPopover({
      popoverEl: popoverEl as unknown as HTMLElement,
      referenceEl: referenceEl as unknown as HTMLElement,
      placement: "bottom-start",
      offsetPx: 6,
      shiftPadding: 8,
      onPosition,
      onClose: vi.fn(),
    });

    cleanup();
    deferred.resolve({ x: 100, y: 200 });
    await deferred.promise;
    await Promise.resolve();

    expect(onPosition).not.toHaveBeenCalled();
  });

  it("handles outside pointerdown, Escape focus return, and non-Escape key delegation", () => {
    const win = createFakeWindow();
    const popoverEl = createFakeElement(win);
    const referenceEl = createFakeElement(win);
    const ignoredEl = createFakeElement(win);
    const focusReturnEl = createFakeElement(win);
    const outsideEl = createFakeElement(win);
    const onClose = vi.fn();
    const onKeyDown = vi.fn();

    autoUpdateMock.mockReturnValue(() => {});
    computePositionMock.mockResolvedValue({ x: 0, y: 0 });

    const cleanup = attachAnchoredPopover({
      popoverEl: popoverEl as unknown as HTMLElement,
      referenceEl: referenceEl as unknown as HTMLElement,
      focusReturnEl: focusReturnEl as unknown as HTMLElement,
      ignoreOutsideEls: [ignoredEl as unknown as HTMLElement, null],
      placement: "bottom-start",
      offsetPx: 6,
      shiftPadding: 8,
      onPosition: vi.fn(),
      onClose,
      onKeyDown,
    });

    win.dispatch("pointerdown", { target: popoverEl });
    win.dispatch("pointerdown", { target: referenceEl });
    win.dispatch("pointerdown", { target: ignoredEl });
    expect(onClose).not.toHaveBeenCalled();

    win.dispatch("pointerdown", { target: outsideEl });
    expect(onClose).toHaveBeenCalledTimes(1);

    const tabEvent = {
      key: "Tab",
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    };
    win.dispatch("keydown", tabEvent);
    expect(onKeyDown).toHaveBeenCalledWith(tabEvent, popoverEl);
    expect(onClose).toHaveBeenCalledTimes(1);

    const escEvent = {
      key: "Escape",
      preventDefault: vi.fn(),
      stopPropagation: vi.fn(),
    };
    win.dispatch("keydown", escEvent);
    expect(escEvent.preventDefault).toHaveBeenCalledTimes(1);
    expect(escEvent.stopPropagation).toHaveBeenCalledTimes(1);
    expect(onClose).toHaveBeenCalledTimes(2);
    expect(focusReturnEl.focus).toHaveBeenCalledTimes(1);

    cleanup();
  });

  it("closes on referenceEl pointerdown when ignoreReferenceEl is false while honoring ignoreOutsideEls", () => {
    const win = createFakeWindow();
    const popoverEl = createFakeElement(win);
    const referenceEl = createFakeElement(win);
    const toggleBtnEl = createFakeElement(win);
    const onClose = vi.fn();

    autoUpdateMock.mockReturnValue(() => {});
    computePositionMock.mockResolvedValue({ x: 0, y: 0 });

    const cleanup = attachAnchoredPopover({
      popoverEl: popoverEl as unknown as HTMLElement,
      referenceEl: referenceEl as unknown as HTMLElement,
      ignoreReferenceEl: false,
      ignoreOutsideEls: [toggleBtnEl as unknown as HTMLElement],
      placement: "bottom-start",
      offsetPx: 6,
      shiftPadding: 8,
      onPosition: vi.fn(),
      onClose,
    });

    win.dispatch("pointerdown", { target: toggleBtnEl });
    expect(onClose).not.toHaveBeenCalled();

    win.dispatch("pointerdown", { target: referenceEl });
    expect(onClose).toHaveBeenCalledTimes(1);

    cleanup();
  });
});

describe("syncModalDialog", () => {
  it("opens, notifies onOpen/onClose, and closes on open: false or cleanup", () => {
    vi.stubGlobal(
      "HTMLDialogElement",
      class {
        get closedBy() {
          return "any";
        }
      },
    );
    const dialog = createFakeDialog();
    const onOpen = vi.fn();
    const onClose = vi.fn();

    const cleanup = syncModalDialog({
      dialog: dialog as unknown as HTMLDialogElement,
      open: true,
      onOpen,
      onClose,
    });

    expect(onOpen).toHaveBeenCalledTimes(1);
    expect(dialog.showModal).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(true);
    // Native closedBy exists, so fallback pointer listeners are skipped.
    expect(dialog.listenerCount("pointerdown")).toBe(0);
    expect(dialog.listenerCount("pointerup")).toBe(0);

    dialog.dispatch("close", {});
    expect(onClose).toHaveBeenCalledTimes(1);

    cleanup();
    expect(dialog.close).toHaveBeenCalledTimes(1);
    expect(dialog.open).toBe(false);
    // Cleanup removes close listener before closing so onClose is not re-fired.
    expect(onClose).toHaveBeenCalledTimes(1);
    expect(dialog.listenerCount("close")).toBe(0);

    dialog.open = true;
    syncModalDialog({
      dialog: dialog as unknown as HTMLDialogElement,
      open: false,
      onClose,
    });
    expect(dialog.open).toBe(false);
  });

  it("uses light-dismiss fallback with drag-out guard when closedBy is missing", () => {
    vi.stubGlobal("HTMLDialogElement", class {});
    const dialog = createFakeDialog({ left: 100, top: 100, right: 300, bottom: 250 });
    const onClose = vi.fn();

    const cleanup = syncModalDialog({
      dialog: dialog as unknown as HTMLDialogElement,
      open: true,
      onClose,
    });

    expect(dialog.listenerCount("pointerdown")).toBe(1);
    expect(dialog.listenerCount("pointerup")).toBe(1);

    // Drag starting inside and ending outside must NOT dismiss.
    dialog.dispatch("pointerdown", { clientX: 150, clientY: 150 });
    dialog.dispatch("pointerup", { clientX: 20, clientY: 20 });
    expect(dialog.open).toBe(true);
    expect(onClose).not.toHaveBeenCalled();

    // Pointer down and up both outside MUST dismiss.
    dialog.dispatch("pointerdown", { clientX: 20, clientY: 20 });
    dialog.dispatch("pointerup", { clientX: 25, clientY: 25 });
    expect(dialog.open).toBe(false);
    expect(onClose).toHaveBeenCalledTimes(1);

    cleanup();
    expect(dialog.listenerCount("pointerdown")).toBe(0);
    expect(dialog.listenerCount("pointerup")).toBe(0);
  });
});
