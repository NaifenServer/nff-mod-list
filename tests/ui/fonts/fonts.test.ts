import { describe, expect, it, vi } from "vitest";
import type { ModItem, PublishedCatalog } from "../../../src/domain/shared/catalogSchema.js";
import {
  CJK_FONTS_READY_CLASS,
  FONTS_READY_CLASS,
  type FontDocumentLike,
  preloadCjkFonts,
  preloadLatinFonts,
} from "../../../src/ui/fonts/fontsPreload.js";
import { catalogNeedsCjkFont } from "../../../src/ui/fonts/fontsSample.js";

function makeCatalog(overrides?: Partial<PublishedCatalog>): PublishedCatalog {
  return {
    schemaVersion: 1,
    generatedAt: "2026-12-11T12:00:00Z",
    servers: [
      {
        id: "srv-en",
        name: "Pure English Server",
        loader: "NeoForge",
        loaders: [{ kind: "mod", name: "NeoForge" }],
        mcVersion: "1.21.1",
        port: 25565,
        lastSyncedAt: "2026-12-11T12:00:00Z",
        mods: [
          {
            id: "srv-en:mod:demo:1",
            modId: "demo-mod",
            filename: "demo-mod-1.0.0.jar",
            source: "server",
            kind: "mod",
            loader: "NeoForge",
            nameZh: "演示模组",
            nameEn: "Demo Mod",
            version: "1.0.0",
            side: "both_required",
            sideDetail: "Modrinth",
            iconUrl: null,
            description: "Adds compact storage terminals.",
            categories: ["storage", "utility"],
            links: { modrinth: null, curseforge: null, mcmod: null },
            searchFallbacks: {
              modrinth: "https://modrinth.com/mods?q=demo",
              curseforge: "https://www.curseforge.com/minecraft/search?search=demo",
              mcmod: "https://search.mcmod.cn/s?key=demo",
            },
          },
        ],
      },
    ],
    ...overrides,
  };
}

function makeCatalogWithMod(
  modPatch: Partial<ModItem>,
  serverPatch?: { id?: string; name?: string },
) {
  const base = makeCatalog();
  const server = base.servers[0];
  const mod = server?.mods[0];
  if (!server || !mod) throw new Error("missing fixture server/mod");
  return makeCatalog({
    servers: [
      {
        ...server,
        ...serverPatch,
        mods: [{ ...mod, ...modPatch }],
      },
    ],
  });
}

function createFakeFontDoc(options?: {
  loadImpl?: (spec: string, text?: string) => Promise<Array<{ status: string }>>;
}) {
  const classes = new Set<string>();
  const load = vi.fn(options?.loadImpl ?? (async () => [{ status: "loaded" }]));

  const doc: FontDocumentLike = {
    documentElement: {
      classList: {
        add(cls: string) {
          classes.add(cls);
        },
        contains(cls: string) {
          return classes.has(cls);
        },
      },
    },
    fonts: { load },
  };

  return { doc, classes, load };
}

describe("catalogNeedsCjkFont", () => {
  it("returns false for null or empty catalogs", () => {
    expect(catalogNeedsCjkFont(null, "en")).toBe(false);
    expect(catalogNeedsCjkFont(null, "zh-CN")).toBe(false);
    expect(catalogNeedsCjkFont(makeCatalog({ servers: [] }), "en")).toBe(false);
    expect(catalogNeedsCjkFont(makeCatalog({ servers: [] }), "zh-CN")).toBe(false);
  });

  it("returns false for pure-en catalog even when non-rendered nameZh contains CJK", () => {
    const catalog = makeCatalog();
    expect(catalogNeedsCjkFont(catalog, "en")).toBe(false);
  });

  it("returns true in en locale when server display name contains CJK", () => {
    const catalog = makeCatalogWithMod({}, { id: "custom-srv", name: "生存服" });
    expect(catalogNeedsCjkFont(catalog, "en")).toBe(true);
  });

  it("returns true in en locale when mod name, description, or category contains CJK", () => {
    expect(catalogNeedsCjkFont(makeCatalogWithMod({ nameEn: "应用能源2" }), "en")).toBe(true);
    expect(catalogNeedsCjkFont(makeCatalogWithMod({ description: "自动化仓储系统。" }), "en")).toBe(
      true,
    );
    expect(catalogNeedsCjkFont(makeCatalogWithMod({ categories: ["自定义分类"] }), "en")).toBe(
      true,
    );
  });

  it("returns true in zh-CN locale when localized fields render CJK while en stays false", () => {
    const catalog = makeCatalogWithMod(
      { nameEn: "Demo Mod", nameZh: "演示模组", categories: ["storage"] },
      { id: "pure-en-srv", name: "Pure English Server" },
    );
    expect(catalogNeedsCjkFont(catalog, "en")).toBe(false);
    expect(catalogNeedsCjkFont(catalog, "zh-CN")).toBe(true);
  });
});

describe("preloadLatinFonts and preloadCjkFonts", () => {
  it("loads Tier 1 Latin and mono fonts with Aa0 and makes zero CJK calls", async () => {
    let resolveLoad!: (faces: Array<{ status: string }>) => void;
    const pending = new Promise<Array<{ status: string }>>((resolve) => {
      resolveLoad = resolve;
    });
    const { doc, classes, load } = createFakeFontDoc({
      loadImpl: () => pending,
    });

    const promise = preloadLatinFonts(doc);
    await Promise.resolve();
    expect(classes.has(FONTS_READY_CLASS)).toBe(false);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(false);
    expect(load).toHaveBeenCalledTimes(2);
    expect(load).toHaveBeenNthCalledWith(1, '400 12px "Noto Sans SC Latin"', "Aa0");
    expect(load).toHaveBeenNthCalledWith(2, '400 12px "JetBrains Mono"', "Aa0");

    resolveLoad([{ status: "loaded" }]);
    expect(await promise).toBe(true);
    expect(classes.has(FONTS_READY_CLASS)).toBe(true);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(false);
  });

  it("loads Tier 2 CJK font with sample 中 without touching Tier 1", async () => {
    const { doc, classes, load } = createFakeFontDoc();

    expect(await preloadCjkFonts(doc)).toBe(true);
    expect(load).toHaveBeenCalledTimes(1);
    expect(load).toHaveBeenCalledWith('400 12px "Noto Sans SC"', "中");
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(true);
    expect(classes.has(FONTS_READY_CLASS)).toBe(false);
  });

  it("isolates Tier 1 and Tier 2 failures bidirectionally in parallel zh-CN load", async () => {
    const tier2Fails = createFakeFontDoc({
      loadImpl: async (spec) => {
        if (spec.includes('"Noto Sans SC"')) throw new Error("cjk failed");
        return [{ status: "loaded" }];
      },
    });
    const [lat1, cjk1] = await Promise.all([
      preloadLatinFonts(tier2Fails.doc),
      preloadCjkFonts(tier2Fails.doc),
    ]);
    expect(lat1).toBe(true);
    expect(cjk1).toBe(false);
    expect(tier2Fails.classes.has(FONTS_READY_CLASS)).toBe(true);
    expect(tier2Fails.classes.has(CJK_FONTS_READY_CLASS)).toBe(false);

    const tier1Fails = createFakeFontDoc({
      loadImpl: async (spec) => {
        if (spec.includes('"JetBrains Mono"')) return [{ status: "unloaded" }];
        return [{ status: "loaded" }];
      },
    });
    const [lat2, cjk2] = await Promise.all([
      preloadLatinFonts(tier1Fails.doc),
      preloadCjkFonts(tier1Fails.doc),
    ]);
    expect(lat2).toBe(false);
    expect(cjk2).toBe(true);
    expect(tier1Fails.classes.has(FONTS_READY_CLASS)).toBe(false);
    expect(tier1Fails.classes.has(CJK_FONTS_READY_CLASS)).toBe(true);
  });

  it("deduplicates concurrent calls per document and tier", async () => {
    let resolveLoad!: (faces: Array<{ status: string }>) => void;
    const pending = new Promise<Array<{ status: string }>>((resolve) => {
      resolveLoad = resolve;
    });
    const first = createFakeFontDoc({ loadImpl: () => pending });
    const second = createFakeFontDoc();

    const p1 = preloadCjkFonts(first.doc);
    const p2 = preloadCjkFonts(first.doc);
    const pOther = preloadCjkFonts(second.doc);
    expect(first.load).toHaveBeenCalledTimes(1);
    expect(second.load).toHaveBeenCalledTimes(1);

    resolveLoad([{ status: "loaded" }]);
    expect(await Promise.all([p1, p2, pOther])).toEqual([true, true, true]);
  });

  it("short-circuits to true when the ready class is already present on html", async () => {
    const { doc, classes, load } = createFakeFontDoc();
    classes.add(FONTS_READY_CLASS);
    classes.add(CJK_FONTS_READY_CLASS);

    expect(await preloadLatinFonts(doc)).toBe(true);
    expect(await preloadCjkFonts(doc)).toBe(true);
    expect(load).not.toHaveBeenCalled();
  });

  it("clears failed in-flight cache entries so a subsequent call retries cleanly", async () => {
    let attempt = 0;
    const { doc, classes, load } = createFakeFontDoc({
      loadImpl: async () => {
        attempt += 1;
        if (attempt === 1) throw new Error("transient offline");
        if (attempt === 2) return [];
        return [{ status: "loaded" }];
      },
    });

    expect(await preloadCjkFonts(doc)).toBe(false);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(false);

    expect(await preloadCjkFonts(doc)).toBe(false);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(false);

    expect(await preloadCjkFonts(doc)).toBe(true);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(true);
    expect(load).toHaveBeenCalledTimes(3);
  });

  it("supports sequential en -> zh-CN on-demand loading on the same document", async () => {
    const { doc, classes, load } = createFakeFontDoc();

    expect(await preloadLatinFonts(doc)).toBe(true);
    expect(classes.has(FONTS_READY_CLASS)).toBe(true);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(false);
    expect(load).toHaveBeenCalledTimes(2);

    expect(await preloadCjkFonts(doc)).toBe(true);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(true);
    expect(load).toHaveBeenCalledTimes(3);
    expect(load).toHaveBeenLastCalledWith('400 12px "Noto Sans SC"', "中");
  });

  it("does not poison cache when doc.fonts.load throws synchronously", async () => {
    let attempt = 0;
    const { doc, classes, load } = createFakeFontDoc({
      loadImpl: () => {
        attempt += 1;
        if (attempt === 1) throw new Error("sync boom");
        return Promise.resolve([{ status: "loaded" }]);
      },
    });

    expect(await preloadCjkFonts(doc)).toBe(false);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(false);

    expect(await preloadCjkFonts(doc)).toBe(true);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(true);
    expect(load).toHaveBeenCalledTimes(2);
  });

  it("works with zero link[data-remote-fonts] or querySelector dependency", async () => {
    const { doc, classes } = createFakeFontDoc();
    expect("querySelector" in doc).toBe(false);
    expect(await preloadLatinFonts(doc)).toBe(true);
    expect(await preloadCjkFonts(doc)).toBe(true);
    expect(classes.has(FONTS_READY_CLASS)).toBe(true);
    expect(classes.has(CJK_FONTS_READY_CLASS)).toBe(true);
  });
});
