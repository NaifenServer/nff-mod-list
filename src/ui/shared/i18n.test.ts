import { describe, expect, it } from "vitest";
import { isPageLayout } from "../../domain/schema.js";
import { PAGE_LAYOUTS } from "../layouts/registry.js";
import { getCopy } from "./i18n.js";

describe("webpage i18n and layout registry", () => {
  it("provides distinct zh-CN and en UI copy", () => {
    const zh = getCopy("zh-CN");
    const en = getCopy("en");
    expect(zh.siteTitle).toBe("奶粉服模组目录");
    expect(en.siteTitle).toBe("NFF Mod Directory");
    expect(zh.settingsTitle).toBe("网页设置");
    expect(en.settingsTitle).toBe("Webpage Settings");
  });

  it("registers valid page layouts", () => {
    expect(PAGE_LAYOUTS.length).toBeGreaterThanOrEqual(1);
    for (const layout of PAGE_LAYOUTS) {
      expect(isPageLayout(layout.id)).toBe(true);
    }
    expect(isPageLayout("unknown-layout")).toBe(false);
  });
});
