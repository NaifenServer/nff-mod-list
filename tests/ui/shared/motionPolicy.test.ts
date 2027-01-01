import { describe, expect, it } from "vitest";
import {
  isReducedMotion,
  resolveReducedMotion,
  resolveScrollBehavior,
} from "../../../src/ui/shared/motionPolicy.js";

function makeWindow(matches: boolean): Window {
  return {
    matchMedia: (query: string) => ({ matches, media: query }),
  } as unknown as Window;
}

function makeDocument(motion?: string, win: Window | null = null): Document {
  return {
    documentElement: { dataset: motion === undefined ? {} : { motion } },
    defaultView: win,
  } as unknown as Document;
}

describe("resolveReducedMotion", () => {
  it("prefers explicit motion modes over the OS preference", () => {
    expect(resolveReducedMotion("reduce", false)).toBe(true);
    expect(resolveReducedMotion("reduce", true)).toBe(true);
    expect(resolveReducedMotion("standard", true)).toBe(false);
    expect(resolveReducedMotion("standard", false)).toBe(false);
    expect(resolveReducedMotion("system", true)).toBe(true);
    expect(resolveReducedMotion("system", false)).toBe(false);
  });
});

describe("isReducedMotion", () => {
  it("lets explicit reduce or standard win over an explicit OS preference", () => {
    expect(isReducedMotion({ motionMode: "reduce", systemPrefersReducedMotion: false })).toBe(true);
    expect(isReducedMotion({ motionMode: "standard", systemPrefersReducedMotion: true })).toBe(
      false,
    );
  });

  it("uses explicit system mode over the document attribute and OS preference", () => {
    expect(
      isReducedMotion({
        motionMode: "system",
        doc: makeDocument("standard"),
        win: makeWindow(true),
      }),
    ).toBe(true);
    expect(
      isReducedMotion({
        motionMode: "system",
        doc: makeDocument("reduce"),
        win: makeWindow(false),
      }),
    ).toBe(false);
  });

  it("reads documentElement.dataset.motion when motionMode is omitted and falls back to OS", () => {
    expect(isReducedMotion({ doc: makeDocument("reduce"), win: makeWindow(false) })).toBe(true);
    expect(isReducedMotion({ doc: makeDocument("standard"), win: makeWindow(true) })).toBe(false);
    expect(isReducedMotion({ doc: makeDocument(), win: makeWindow(true) })).toBe(true);
    expect(isReducedMotion({ doc: makeDocument(), win: makeWindow(false) })).toBe(false);
  });

  it("uses documentElement.dataset.motion even when no window is available", () => {
    expect(isReducedMotion({ doc: makeDocument("reduce"), win: null })).toBe(true);
    expect(isReducedMotion({ doc: makeDocument("standard"), win: null })).toBe(false);
    expect(isReducedMotion({ doc: makeDocument(), win: null })).toBe(false);
  });
});

describe("resolveScrollBehavior", () => {
  it("returns auto for reduced motion and smooth for standard motion", () => {
    expect(resolveScrollBehavior({ motionMode: "reduce", systemPrefersReducedMotion: false })).toBe(
      "auto",
    );
    expect(
      resolveScrollBehavior({ motionMode: "standard", systemPrefersReducedMotion: true }),
    ).toBe("smooth");
    expect(resolveScrollBehavior({ motionMode: "system", systemPrefersReducedMotion: true })).toBe(
      "auto",
    );
    expect(resolveScrollBehavior({ motionMode: "system", systemPrefersReducedMotion: false })).toBe(
      "smooth",
    );
  });

  it("honors explicit standard mode even when the document attribute or OS prefers reduced motion", () => {
    expect(
      resolveScrollBehavior({
        motionMode: "standard",
        doc: makeDocument("reduce"),
        win: makeWindow(true),
      }),
    ).toBe("smooth");
  });
});
