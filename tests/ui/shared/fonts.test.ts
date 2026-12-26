import { describe, expect, it, vi } from "vitest";
import type { ModItem, PublishedCatalog } from "../../../src/domain/catalogSchema.js";
import { FONTS_READY_CLASS, preloadRemoteFonts } from "../../../src/ui/shared/fontsPreload.js";
import { collectLatinFontSample } from "../../../src/ui/shared/fontsSample.js";
import {
  FIXTURE_EN_SERVERS,
  FIXTURE_ZH_CN_MODS,
  FIXTURE_ZH_CN_SERVERS,
} from "../../fixtures/i18nCatalogs.js";

function makeCatalog(overrides?: Partial<PublishedCatalog>): PublishedCatalog {
  return {
    schemaVersion: 1,
    generatedAt: "2026-12-11T12:00:00Z",
    servers: [
      {
        id: "srv-1",
        name: "HI NeoJournarutics 1.8",
        loader: "NeoForge",
        loaders: [{ kind: "mod", name: "NeoForge" }],
        mcVersion: "1.21.1",
        port: 25565,
        lastSyncedAt: "2026-12-11T12:00:00Z",
        mods: [
          {
            id: "srv-1:mod:ae2:1",
            modId: "ae2",
            filename: "appliedenergistics2-1.jar",
            source: "server",
            kind: "mod",
            loader: "NeoForge",
            nameZh: "应用能源2",
            nameEn: "Applied Energistics™ — Café Ω",
            version: "1.0.0-ö",
            side: "both_required",
            sideDetail: "Modrinth",
            iconUrl: null,
            description: "叶间穿行，自动化仓储。",
            categories: ["科技", "bug-fixes"],
            links: { modrinth: null, curseforge: null, mcmod: null },
            searchFallbacks: {
              modrinth: "https://modrinth.com/mods?q=ae2",
              curseforge: "https://www.curseforge.com/minecraft/search?search=ae2",
              mcmod: "https://search.mcmod.cn/s?key=ae2",
            },
          },
        ],
      },
    ],
    ...overrides,
  };
}

function createFakeFontDoc(options?: {
  linkSheet?: object | null;
  hasLink?: boolean;
  loadImpl?: (spec: string, text?: string) => Promise<Array<{ status: string }>>;
}) {
  const classes = new Set<string>();
  const listeners = new Map<string, Set<() => void>>();

  const link =
    options?.hasLink === false
      ? null
      : {
          sheet: options?.linkSheet === undefined ? {} : options.linkSheet,
          addEventListener(event: string, fn: () => void) {
            if (!listeners.has(event)) listeners.set(event, new Set());
            listeners.get(event)?.add(fn);
          },
          removeEventListener(event: string, fn: () => void) {
            listeners.get(event)?.delete(fn);
          },
        };

  const doc = {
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
    fonts: {
      load: vi.fn(options?.loadImpl ?? (async () => [{ status: "loaded" }])),
    },
    querySelector: vi.fn((selector: string) =>
      selector === "link[data-remote-fonts]" ? link : null,
    ),
  };

  const emitLinkEvent = (event: string) => {
    for (const fn of listeners.get(event) ?? []) {
      fn();
    }
  };

  return { doc, classes, emitLinkEvent };
}

describe("collectLatinFontSample", () => {
  it("returns baseline Aa0 for null or empty servers", () => {
    expect(collectLatinFontSample(null)).toBe("Aa0");
    expect(collectLatinFontSample(makeCatalog({ servers: [] }))).toBe("Aa0");
  });

  it("collects localized server and mod text from locale files", () => {
    const [base] = makeCatalog().servers;
    if (!base) throw new Error("missing sample server");
    const [baseMod] = base.mods;
    if (!baseMod) throw new Error("missing sample mod");
    const mod: ModItem = {
      ...baseMod,
      modId: "webdisplays",
      nameEn: "WYP",
      nameZh: null,
      description: null,
      filename: "x.jar",
      version: "1",
      categories: [],
    };
    const server = {
      ...base,
      id: "RLC",
      name: "Old",
      loader: "Fabric",
      loaders: [{ kind: "mod" as const, name: "Fabric" }],
      mcVersion: "1",
      mods: [mod],
    };
    const sample = collectLatinFontSample(makeCatalog({ servers: [server] }));
    const localizedTexts = [
      FIXTURE_EN_SERVERS.servers.RLC ?? "",
      FIXTURE_ZH_CN_SERVERS.servers.RLC ?? "",
      FIXTURE_ZH_CN_MODS.modNames.webdisplays ?? "",
      FIXTURE_ZH_CN_MODS.modDescriptions.webdisplays ?? "",
    ];
    for (const ch of new Set(localizedTexts.join(""))) {
      expect(sample).toContain(ch);
    }
  });

  it("collects unique non-CJK characters across servers and mods while excluding CJK and whitespace", () => {
    const [base] = makeCatalog().servers;
    if (!base) throw new Error("missing sample server");
    const [baseMod] = base.mods;
    if (!baseMod) throw new Error("missing sample mod");
    const sample = collectLatinFontSample(makeCatalog());
    expect(sample.startsWith("Aa0")).toBe(true);
    for (const ch of ["é", "ö", "Ω", "™", "—", "b", "g", "-"]) {
      expect(sample).toContain(ch);
    }
    const excludedChars = new Set(
      [
        ...(baseMod.nameZh ?? ""),
        ...(baseMod.description ?? ""),
        ...baseMod.categories.flatMap((category) => [...category]),
        " ",
      ].filter((ch) => /\p{Script=Han}/u.test(ch) || /\s/.test(ch)),
    );
    for (const excluded of excludedChars) {
      expect(sample).not.toContain(excluded);
    }
    expect(new Set(sample).size).toBe([...sample].length);
  });
});

describe("preloadRemoteFonts", () => {
  it("keeps fonts-ready off while loading and adds it only once all fonts resolve loaded", async () => {
    let resolveLoad!: (faces: Array<{ status: string }>) => void;
    const pending = new Promise<Array<{ status: string }>>((resolve) => {
      resolveLoad = resolve;
    });
    const { doc, classes } = createFakeFontDoc({
      loadImpl: () => pending,
    });

    const promise = preloadRemoteFonts(makeCatalog(), doc);
    await Promise.resolve();
    expect(classes.has(FONTS_READY_CLASS)).toBe(false);

    resolveLoad([{ status: "loaded" }]);
    const ok = await promise;
    expect(ok).toBe(true);
    expect(classes.has(FONTS_READY_CLASS)).toBe(true);
    expect(doc.fonts.load).toHaveBeenCalledTimes(6);
  });

  it("does not add fonts-ready when fonts.load resolves empty, unloaded, or rejects", async () => {
    const emptyCase = createFakeFontDoc({ loadImpl: async () => [] });
    expect(await preloadRemoteFonts(makeCatalog(), emptyCase.doc)).toBe(false);
    expect(emptyCase.classes.has(FONTS_READY_CLASS)).toBe(false);

    const unloadedCase = createFakeFontDoc({
      loadImpl: async () => [{ status: "loading" }],
    });
    expect(await preloadRemoteFonts(makeCatalog(), unloadedCase.doc)).toBe(false);
    expect(unloadedCase.classes.has(FONTS_READY_CLASS)).toBe(false);

    const rejectedCase = createFakeFontDoc({
      loadImpl: async () => {
        throw new Error("network error");
      },
    });
    expect(await preloadRemoteFonts(makeCatalog(), rejectedCase.doc)).toBe(false);
    expect(rejectedCase.classes.has(FONTS_READY_CLASS)).toBe(false);
  });

  it("waits for an unloaded remote font stylesheet link before loading fonts and aborts on error", async () => {
    const waiting = createFakeFontDoc({ linkSheet: null });
    const p1 = preloadRemoteFonts(makeCatalog(), waiting.doc);
    await Promise.resolve();
    expect(waiting.doc.fonts.load).not.toHaveBeenCalled();
    expect(waiting.classes.has(FONTS_READY_CLASS)).toBe(false);

    waiting.emitLinkEvent("load");
    expect(await p1).toBe(true);
    expect(waiting.doc.fonts.load).toHaveBeenCalledTimes(6);
    expect(waiting.classes.has(FONTS_READY_CLASS)).toBe(true);

    const errored = createFakeFontDoc({ linkSheet: null });
    const p2 = preloadRemoteFonts(makeCatalog(), errored.doc);
    await Promise.resolve();
    errored.emitLinkEvent("error");
    expect(await p2).toBe(false);
    expect(errored.doc.fonts.load).not.toHaveBeenCalled();
    expect(errored.classes.has(FONTS_READY_CLASS)).toBe(false);
  });
});
