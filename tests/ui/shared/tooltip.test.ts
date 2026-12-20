import { afterEach, describe, expect, it, vi } from "vitest";

const computePositionMock = vi.hoisted(() => vi.fn());
vi.mock("@floating-ui/dom", () => ({
  computePosition: computePositionMock,
  flip: () => ({ name: "flip" }),
  offset: () => ({ name: "offset" }),
  shift: () => ({ name: "shift" }),
}));

import {
  installDelegatedTooltips,
  isElementOverflowing,
  shouldAttachDescribedBy,
} from "../../../src/ui/shared/tooltip.js";

describe("tooltip accessible description deduplication", () => {
  it("skips aria-describedby when tooltip matches trigger accessible name", () => {
    expect(shouldAttachDescribedBy("Light mode", "Light mode")).toBe(false);
    expect(shouldAttachDescribedBy("  Light   mode ", "Light mode\n")).toBe(false);
    expect(shouldAttachDescribedBy("浅色模式", "浅色模式")).toBe(false);
  });

  it("attaches aria-describedby when tooltip adds distinct supplemental text", () => {
    expect(shouldAttachDescribedBy("Server", "Manual override")).toBe(true);
    expect(shouldAttachDescribedBy("MCMOD", "Search on MCMOD")).toBe(true);
    expect(shouldAttachDescribedBy("Copy port 25565", "Copy port")).toBe(true);
    expect(shouldAttachDescribedBy("", "Copy port")).toBe(true);
    expect(shouldAttachDescribedBy(null, "Copy port")).toBe(true);
  });

  it("skips aria-describedby when tooltip text is empty", () => {
    expect(shouldAttachDescribedBy("Copy port", "")).toBe(false);
    expect(shouldAttachDescribedBy("Copy port", "   ")).toBe(false);
  });
});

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

function createFakeDom() {
  const winListeners = new Map<string, Set<EventListener>>();
  const docListeners = new Map<string, Set<EventListener>>();
  const timers = new Map<number, () => void>();
  let nextTimerId = 1;

  const makeTarget = (tooltip: string) => {
    const attrs = new Map<string, string>([["data-tooltip", tooltip]]);
    const target = {
      isConnected: true,
      scrollWidth: 100,
      clientWidth: 100,
      textContent: tooltip,
      getAttribute: (k: string) => attrs.get(k) ?? null,
      setAttribute: (k: string, v: string) => {
        attrs.set(k, v);
      },
      removeAttribute: (k: string) => {
        attrs.delete(k);
      },
      hasAttribute: (k: string) => attrs.has(k),
      matches: () => true,
      contains: (node: unknown) => node === target,
      closest: (sel: string) => (sel === "[data-tooltip]" ? target : null),
    };
    return target;
  };

  let createdTooltip: {
    id: string;
    className: string;
    textContent: string;
    isConnected: boolean;
    style: { left: string; top: string };
    showPopover: ReturnType<typeof vi.fn>;
    hidePopover: ReturnType<typeof vi.fn>;
    setAttribute: () => void;
    addEventListener: () => void;
    removeEventListener: () => void;
    remove: () => void;
    contains: () => boolean;
  } | null = null;

  const rootListeners = new Map<string, Set<EventListener>>();
  const win = {
    setTimeout: (fn: () => void, _ms: number) => {
      const id = nextTimerId++;
      timers.set(id, fn);
      return id;
    },
    clearTimeout: (id: number) => {
      timers.delete(id);
    },
    addEventListener: (type: string, fn: EventListener) => {
      let set = winListeners.get(type);
      if (!set) {
        set = new Set();
        winListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      winListeners.get(type)?.delete(fn);
    },
    matchMedia: () => ({ matches: false }),
    CSS: { supports: () => true },
  };

  const doc = {
    defaultView: win,
    body: {
      appendChild: (el: typeof createdTooltip) => {
        createdTooltip = el;
        if (el) el.isConnected = true;
      },
    },
    getElementById: (id: string) =>
      createdTooltip && createdTooltip.id === id ? createdTooltip : null,
    createElement: () => ({
      id: "",
      className: "",
      textContent: "",
      isConnected: false,
      style: { left: "999px", top: "999px" },
      showPopover: vi.fn(),
      hidePopover: vi.fn(),
      setAttribute: () => {},
      addEventListener: () => {},
      removeEventListener: () => {},
      remove: () => {
        createdTooltip = null;
      },
      contains: () => false,
    }),
    addEventListener: (type: string, fn: EventListener) => {
      let set = docListeners.get(type);
      if (!set) {
        set = new Set();
        docListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      docListeners.get(type)?.delete(fn);
    },
    querySelectorAll: () => [],
    querySelector: () => null,
  };

  const root = {
    ownerDocument: doc,
    contains: (node: unknown) => Boolean(node),
    addEventListener: (type: string, fn: EventListener) => {
      let set = rootListeners.get(type);
      if (!set) {
        set = new Set();
        rootListeners.set(type, set);
      }
      set.add(fn);
    },
    removeEventListener: (type: string, fn: EventListener) => {
      rootListeners.get(type)?.delete(fn);
    },
  };

  const dispatchRoot = (type: string, target: unknown, relatedTarget: unknown = null) => {
    rootListeners.get(type)?.forEach((fn) => {
      fn({ target, relatedTarget } as unknown as Event);
    });
  };

  return {
    root: root as unknown as HTMLElement,
    makeTarget,
    dispatchRoot,
    getTooltip: () => createdTooltip,
  };
}

class FakeMutationObserver {
  observe() {}
  disconnect() {}
}

describe("delegated tooltip rapid hover positioning", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    computePositionMock.mockReset();
  });

  it("resets position before measuring, keeps popover open, and ignores stale async results", async () => {
    vi.stubGlobal("MutationObserver", FakeMutationObserver);
    vi.stubGlobal("HTMLElement", class {});
    const dom = createFakeDom();
    const first = createDeferred<{ x: number; y: number }>();
    const second = createDeferred<{ x: number; y: number }>();
    const observedStyles: Array<{ left: string; top: string }> = [];

    computePositionMock.mockImplementation((_target: unknown, floating: HTMLElement) => {
      observedStyles.push({ left: floating.style.left, top: floating.style.top });
      return observedStyles.length === 1 ? first.promise : second.promise;
    });

    const cleanup = installDelegatedTooltips(dom.root);
    const btnA = dom.makeTarget("Open on CurseForge");
    const btnB = dom.makeTarget("Search on Modrinth");

    dom.dispatchRoot("focusin", btnA);
    const tooltip = dom.getTooltip();
    expect(tooltip).not.toBeNull();
    expect(observedStyles[0]).toEqual({ left: "0px", top: "0px" });
    expect(tooltip?.showPopover).toHaveBeenCalledTimes(1);

    // Move rapidly to second target before first computePosition resolves.
    dom.dispatchRoot("focusin", btnB);
    expect(observedStyles[1]).toEqual({ left: "0px", top: "0px" });
    // Reuses open popover without hiding first.
    expect(tooltip?.hidePopover).not.toHaveBeenCalled();

    // Resolve second first, then stale first.
    second.resolve({ x: 120, y: 240 });
    await second.promise;
    await Promise.resolve();
    expect(tooltip?.style).toEqual({ left: "120px", top: "240px" });

    first.resolve({ x: 999, y: 12 });
    await first.promise;
    await Promise.resolve();
    expect(tooltip?.style).toEqual({ left: "120px", top: "240px" });

    cleanup();
  });
});

function createMeasurableTarget({
  scrollWidth,
  clientWidth,
  rectWidth,
  rangeWidth,
  paddingLeft = "0px",
  paddingRight = "0px",
  borderLeftWidth = "0px",
  borderRightWidth = "0px",
  overflowOnly = false,
  tooltip = "1.20.1-4.12.3-beta",
}: {
  scrollWidth: number;
  clientWidth: number;
  rectWidth: number;
  rangeWidth: number;
  paddingLeft?: string;
  paddingRight?: string;
  borderLeftWidth?: string;
  borderRightWidth?: string;
  overflowOnly?: boolean;
  tooltip?: string;
}) {
  const attrs = new Map<string, string>([["data-tooltip", tooltip]]);
  if (overflowOnly) attrs.set("data-tooltip-overflow", "");
  const doc = {
    defaultView: {
      getComputedStyle: () => ({
        paddingLeft,
        paddingRight,
        borderLeftWidth,
        borderRightWidth,
      }),
    },
    createRange: () => ({
      selectNodeContents: () => {},
      getBoundingClientRect: () => ({ width: rangeWidth }),
    }),
  };
  const target = {
    isConnected: true,
    ownerDocument: doc,
    scrollWidth,
    clientWidth,
    textContent: tooltip,
    getBoundingClientRect: () => ({ width: rectWidth }),
    getAttribute: (k: string) => attrs.get(k) ?? null,
    setAttribute: (k: string, v: string) => {
      attrs.set(k, v);
    },
    removeAttribute: (k: string) => {
      attrs.delete(k);
    },
    hasAttribute: (k: string) => attrs.has(k),
    matches: () => true,
    contains: (node: unknown) => node === target,
    closest: (sel: string) => (sel === "[data-tooltip]" ? target : null),
  };
  return target;
}

describe("isElementOverflowing", () => {
  it("returns true for integer scrollWidth overflow", () => {
    const el = createMeasurableTarget({
      scrollWidth: 120,
      clientWidth: 96,
      rectWidth: 96,
      rangeWidth: 96,
    });
    expect(isElementOverflowing(el as unknown as HTMLElement)).toBe(true);
  });

  it("returns true for sub-pixel overflow when scrollWidth equals clientWidth", () => {
    const el = createMeasurableTarget({
      scrollWidth: 96,
      clientWidth: 96,
      rectWidth: 95.72,
      rangeWidth: 96.2,
    });
    expect(isElementOverflowing(el as unknown as HTMLElement)).toBe(true);
  });

  it("returns true for padded box overflow when range exceeds content width", () => {
    const el = createMeasurableTarget({
      scrollWidth: 103,
      clientWidth: 103,
      rectWidth: 103,
      rangeWidth: 84.1,
      paddingLeft: "10px",
      paddingRight: "10px",
      borderLeftWidth: "0px",
      borderRightWidth: "0px",
    });
    expect(isElementOverflowing(el as unknown as HTMLElement)).toBe(true);
  });

  it("returns false when content fits within the inner content box", () => {
    const el = createMeasurableTarget({
      scrollWidth: 103,
      clientWidth: 103,
      rectWidth: 103,
      rangeWidth: 82.8,
      paddingLeft: "10px",
      paddingRight: "10px",
    });
    expect(isElementOverflowing(el as unknown as HTMLElement)).toBe(false);
  });

  it("shows delegated overflow tooltip for sub-pixel overflow and suppresses non-overflowing text", () => {
    vi.stubGlobal("MutationObserver", FakeMutationObserver);
    vi.stubGlobal("HTMLElement", class {});
    computePositionMock.mockResolvedValue({ x: 10, y: 20 });
    const dom = createFakeDom();
    const cleanup = installDelegatedTooltips(dom.root);

    const fits = createMeasurableTarget({
      scrollWidth: 103,
      clientWidth: 103,
      rectWidth: 103,
      rangeWidth: 82.8,
      paddingLeft: "10px",
      paddingRight: "10px",
      overflowOnly: true,
      tooltip: "1.20.1-12345",
    });
    dom.dispatchRoot("focusin", fits);
    expect(dom.getTooltip()).toBeNull();

    const subPixel = createMeasurableTarget({
      scrollWidth: 96,
      clientWidth: 96,
      rectWidth: 95.72,
      rangeWidth: 96.2,
      overflowOnly: true,
      tooltip: "1.20.1-1234567",
    });
    dom.dispatchRoot("focusin", subPixel);
    const tooltip = dom.getTooltip();
    expect(tooltip).not.toBeNull();
    expect(tooltip?.textContent).toBe("1.20.1-1234567");
    expect(tooltip?.showPopover).toHaveBeenCalledTimes(1);

    cleanup();
    vi.unstubAllGlobals();
    computePositionMock.mockReset();
  });
});
