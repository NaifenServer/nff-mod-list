import { describe, expect, it } from "vitest";
import { shouldAttachDescribedBy } from "../../../src/ui/shared/tooltip.js";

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
