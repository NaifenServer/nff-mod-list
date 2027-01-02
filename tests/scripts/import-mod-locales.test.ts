import { describe, expect, it } from "vitest";
import { mergeModLocales, serializeLocaleJson } from "../../scripts/ci/import-mod-locales.js";

describe("import-mod-locales merge", () => {
  it("refreshes changed en names/descriptions and appends missing ones in catalog order", () => {
    const en = {
      modNames: { alpha: "Alpha", beta: "Old Beta" },
      modDescriptions: { alpha: "Alpha desc", beta: "Old beta desc" },
    };
    const zh = {
      modNames: { alpha: "阿尔法", beta: "贝塔" },
      modDescriptions: { alpha: "阿尔法描述", beta: "贝塔描述" },
    };
    const catalog = {
      servers: [
        {
          mods: [
            { modId: "beta", nameEn: "Beta", nameZh: "贝塔", description: "Beta desc" },
            { modId: "gamma", nameEn: "Gamma", nameZh: "伽马", description: "Gamma desc" },
            { modId: "delta", nameEn: "", nameZh: "", description: "" },
          ],
        },
      ],
    };

    const result = mergeModLocales(en, zh, catalog);

    expect(result.changed.en).toBe(true);
    expect(result.en.modNames).toEqual({ alpha: "Alpha", beta: "Beta", gamma: "Gamma" });
    expect(result.en.modDescriptions).toEqual({
      alpha: "Alpha desc",
      beta: "Beta desc",
      gamma: "Gamma desc",
    });
    expect(Object.keys(result.en.modNames)).toEqual(["alpha", "beta", "gamma"]);
    expect(Object.keys(result.en.modDescriptions)).toEqual(["alpha", "beta", "gamma"]);
    expect(result.en.modNames.delta).toBeUndefined();
  });

  it("is a no-op when en values match and zh names exist", () => {
    const en = {
      modNames: { alpha: "Alpha" },
      modDescriptions: { alpha: "Alpha desc" },
    };
    const zh = {
      modNames: { alpha: "阿尔法" },
      modDescriptions: { alpha: "阿尔法描述" },
    };
    const catalog = {
      servers: [
        {
          mods: [{ modId: "alpha", nameEn: "Alpha", nameZh: "阿尔法", description: "Alpha desc" }],
        },
      ],
    };

    const result = mergeModLocales(en, zh, catalog);

    expect(result.changed).toEqual({ en: false, zh: false });
    expect(result.en).toEqual(en);
    expect(result.zh).toEqual(zh);
  });

  it("only fills missing zh names from catalog nameZh and never overwrites existing zh entries", () => {
    const en = {
      modNames: {},
      modDescriptions: {},
    };
    const zh = {
      modNames: { alpha: "已有阿尔法" },
      modDescriptions: { alpha: "已有描述" },
    };
    const catalog = {
      servers: [
        {
          mods: [
            { modId: "alpha", nameEn: "Alpha", nameZh: "新阿尔法", description: "Alpha desc" },
            { modId: "beta", nameEn: "Beta", nameZh: "贝塔", description: "Beta desc" },
            { modId: "gamma", nameEn: "Gamma", nameZh: "  ", description: "Gamma desc" },
          ],
        },
      ],
    };

    const result = mergeModLocales(en, zh, catalog);

    expect(result.changed.zh).toBe(true);
    expect(result.zh.modNames).toEqual({ alpha: "已有阿尔法", beta: "贝塔" });
    expect(result.zh.modDescriptions).toEqual({ alpha: "已有描述" });
    expect(Object.keys(result.zh.modNames)).toEqual(["alpha", "beta"]);
  });

  it("resolves duplicate modIds deterministically to the first nonempty observed field", () => {
    const catalog = {
      servers: [
        { mods: [{ modId: "dup", nameEn: "", nameZh: "", description: "" }] },
        {
          mods: [
            { modId: "dup", nameEn: "First", nameZh: "先", description: "First desc" },
            { modId: "dup", nameEn: "Second", nameZh: "再", description: "Second desc" },
          ],
        },
      ],
    };
    const empty = { modNames: {}, modDescriptions: {} };

    const result = mergeModLocales(empty, empty, catalog);

    expect(result.en.modNames).toEqual({ dup: "First" });
    expect(result.en.modDescriptions).toEqual({ dup: "First desc" });
    expect(result.zh.modNames).toEqual({ dup: "先" });
    expect(result.en).toEqual(mergeModLocales(empty, empty, catalog).en);
  });

  it("serializes deterministically with preserved key order and trailing newline", () => {
    const en = {
      modNames: { zeta: "Zeta", alpha: "Alpha" },
      modDescriptions: { zeta: "Zeta desc" },
    };
    const zh = { modNames: {}, modDescriptions: {} };
    const catalog = {
      servers: [
        {
          mods: [
            { modId: "newB", nameEn: "New B", nameZh: "新B", description: "New B desc" },
            { modId: "newA", nameEn: "New A", nameZh: "新A", description: "New A desc" },
            { modId: "newB", nameEn: "New B", nameZh: "新B", description: "New B desc" },
          ],
        },
      ],
    };

    const result = mergeModLocales(en, zh, catalog);
    const text = serializeLocaleJson(result.en);

    expect(Object.keys(result.en.modNames)).toEqual(["zeta", "alpha", "newB", "newA"]);
    expect(Object.keys(result.en.modDescriptions)).toEqual(["zeta", "newB", "newA"]);
    expect(text).toBe(`${JSON.stringify(result.en, null, 2)}\n`);
    expect(serializeLocaleJson(mergeModLocales(en, zh, catalog).en)).toBe(text);
  });
});
