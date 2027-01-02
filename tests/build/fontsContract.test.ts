import { createHash } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import fontsManifestRaw from "../../src/styles/fonts.manifest.json" with { type: "json" };

const ROOT = process.cwd();
const FONTS_DIR = join(ROOT, "public", "fonts");
const GENERATED_CSS_PATH = join(ROOT, "src", "styles", "fonts.generated.css");
const INDEX_HTML_PATH = join(ROOT, "index.html");
const HEADERS_PATH = join(ROOT, "public", "_headers");
const WRANGLER_PATH = join(ROOT, "wrangler.jsonc");
const LEVEL1_PATH = join(ROOT, "scripts", "fonts", "tongyong-level1-3500.txt");
const STYLE_CSS_PATH = join(ROOT, "src", "styles", "app.css");
const MINECRAFT_CSS_PATH = join(ROOT, "src", "ui", "views", "minecraft", "minecraft.css");

const MAX_CF_ASSET_BYTES = 25 * 1024 * 1024;
const BUDGET_BYTES: Record<string, number> = {
  "noto-sans-sc-latin": 60 * 1024,
  "jetbrains-mono": 80 * 1024,
  "noto-sans-sc-cjk": 2.5 * 1024 * 1024,
};

const FontEntrySchema = z.object({
  id: z.string(),
  family: z.string(),
  internalFamilyName: z.string().min(1),
  source: z.string(),
  file: z.string().regex(/^[a-z0-9-]+\.[a-f0-9]{8}\.woff2$/),
  url: z.string().regex(/^\/fonts\/[a-z0-9-]+\.[a-f0-9]{8}\.woff2$/),
  sha256: z.string().regex(/^[a-f0-9]{64}$/),
  hash8: z.string().regex(/^[a-f0-9]{8}$/),
  bytes: z.number().int().positive(),
  budgetBytes: z.number().int().positive(),
  preload: z.boolean(),
  weightRange: z.tuple([z.literal(350), z.literal(700)]),
  display: z.literal("swap"),
  unicodeRange: z.string().min(1),
});

const FontManifestSchema = z.object({
  schemaVersion: z.literal(1),
  fonts: z.array(FontEntrySchema).length(3),
  licenses: z.array(
    z.object({
      source: z.string(),
      file: z.string(),
      sha256: z.string().regex(/^[a-f0-9]{64}$/),
    }),
  ),
});

function sha256Hex(buffer: Buffer): string {
  return createHash("sha256").update(buffer).digest("hex");
}

function parseUnicodeRangeContainsAscii(unicodeRange: string): boolean {
  for (const rawPart of unicodeRange.split(",")) {
    const part = rawPart.trim();
    const match = /^U\+([0-9A-F]+)(?:-([0-9A-F]+))?$/i.exec(part);
    if (!match) continue;
    const start = Number.parseInt(match[1], 16);
    if (start <= 0x7f) return true;
  }
  return false;
}

describe("self-hosted font contract (SPEC-0011)", () => {
  const manifest = FontManifestSchema.parse(fontsManifestRaw);

  it("commits exact 3 hashed WOFF2 binaries within budgets and zero orphans", () => {
    const woff2Files = readdirSync(FONTS_DIR)
      .filter((name) => name.endsWith(".woff2"))
      .sort();
    const expectedFiles = manifest.fonts.map((entry) => entry.file).sort();
    expect(woff2Files).toEqual(expectedFiles);
    expect(manifest.fonts.map((entry) => entry.id).sort()).toEqual(
      Object.keys(BUDGET_BYTES).sort(),
    );

    for (const entry of manifest.fonts) {
      const data = readFileSync(join(FONTS_DIR, entry.file));
      const digest = sha256Hex(data);
      expect(data.subarray(0, 4).toString("ascii")).toBe("wOF2");
      expect(digest).toBe(entry.sha256);
      expect(digest.slice(0, 8)).toBe(entry.hash8);
      expect(entry.file).toBe(`${entry.id}.${entry.hash8}.woff2`);
      expect(entry.url).toBe(`/fonts/${entry.file}`);
      expect(data.byteLength).toBe(entry.bytes);
      const budget = BUDGET_BYTES[entry.id];
      expect(budget).toBeDefined();
      expect(entry.budgetBytes).toBe(budget);
      expect(data.byteLength).toBeLessThanOrEqual(budget ?? 0);
      expect(data.byteLength).toBeLessThan(MAX_CF_ASSET_BYTES);
      if (entry.source === "noto-sans-sc") {
        expect(entry.internalFamilyName.toLowerCase()).not.toContain("source");
      }
    }
  });

  it("syncs generated @font-face CSS with manifest, swap display, metric overrides, and CJK ASCII exclusion", () => {
    const css = readFileSync(GENERATED_CSS_PATH, "utf-8");
    const referencedUrls = Array.from(css.matchAll(/url\("([^"]+)"\)/g), (m) => m[1]).sort();
    const expectedUrls = manifest.fonts.map((entry) => entry.url).sort();
    expect(referencedUrls).toEqual(expectedUrls);

    const blocks = css.split("@font-face").slice(1);
    expect(blocks).toHaveLength(3);
    for (const block of blocks) {
      expect(block).toContain("font-weight: 350 700;");
      expect(block).toContain("font-display: swap;");
      expect(block).toContain("ascent-override:");
      expect(block).toContain("descent-override:");
      expect(block).toContain("line-gap-override:");
    }

    const cjkEntry = manifest.fonts.find((entry) => entry.id === "noto-sans-sc-cjk");
    expect(cjkEntry).toBeDefined();
    expect(parseUnicodeRangeContainsAscii(cjkEntry?.unicodeRange ?? "")).toBe(false);
  });

  it("syncs index.html Tier-1 preload tags and excludes Google Fonts and CJK preload", () => {
    const html = readFileSync(INDEX_HTML_PATH, "utf-8");
    expect(html).not.toContain("fonts.googleapis.com");
    expect(html).not.toContain("fonts.gstatic.com");
    expect(html).not.toContain("data-remote-fonts");

    const blockMatch = /<!-- fonts:preload:start -->([\s\S]*?)<!-- fonts:preload:end -->/.exec(
      html,
    );
    expect(blockMatch).not.toBeNull();
    const block = blockMatch?.[1] ?? "";
    const links = Array.from(block.matchAll(/<link\b[^>]*>/g), (m) => m[0]);
    const tier1Urls = manifest.fonts
      .filter((entry) => entry.preload)
      .map((entry) => entry.url)
      .sort();
    const cjkEntry = manifest.fonts.find((entry) => entry.id === "noto-sans-sc-cjk");

    expect(links).toHaveLength(tier1Urls.length);
    const linkUrls = links.map((tag) => {
      expect(tag).toContain('rel="preload"');
      expect(tag).toContain('as="font"');
      expect(tag).toContain('type="font/woff2"');
      expect(tag).toContain("crossorigin");
      const hrefMatch = /href="([^"]+)"/.exec(tag);
      return hrefMatch?.[1] ?? "";
    });
    expect(linkUrls.sort()).toEqual(tier1Urls);
    expect(html).not.toContain(cjkEntry?.file ?? "noto-sans-sc-cjk");
  });

  it("configures public/_headers strictly for /fonts/* immutable caching within Cloudflare limits", () => {
    const raw = readFileSync(HEADERS_PATH, "utf-8");
    const lines = raw.split(/\r?\n/);
    expect(lines.every((line) => line.length <= 2000)).toBe(true);

    const ruleLines = lines.filter((line) => line.trim() !== "" && !/^\s/.test(line));
    expect(ruleLines).toEqual(["/fonts/*"]);
    expect(ruleLines.length).toBeLessThanOrEqual(100);
    expect(raw).not.toContain("/assets/*");
    expect(raw).toContain("Cache-Control: public, max-age=31536000, immutable");
    expect(raw).toContain("Access-Control-Allow-Origin: *");
  });

  it("keeps /fonts/* outside wrangler.jsonc assets.run_worker_first", () => {
    const raw = readFileSync(WRANGLER_PATH, "utf-8");
    const stripped = raw.replace(/\/\*[\s\S]*?\*\//g, "").replace(/^\s*\/\/.*$/gm, "");
    const parsed = JSON.parse(stripped) as { assets?: { run_worker_first?: string[] } };
    const patterns = parsed.assets?.run_worker_first ?? [];
    for (const pattern of patterns) {
      expect(pattern.startsWith("/fonts")).toBe(false);
    }
  });

  it("commits exact 3,500 unique Han characters in tongyong-level1-3500.txt", () => {
    const raw = readFileSync(LEVEL1_PATH, "utf-8");
    const chars = raw
      .split(/\r?\n/)
      .filter((line) => !line.trimStart().startsWith("#"))
      .flatMap((line) => [...line].filter((ch) => !/\s/.test(ch)));
    expect(chars).toHaveLength(3500);
    expect(new Set(chars).size).toBe(3500);
    expect(chars.every((ch) => /\p{Script=Han}/u.test(ch))).toBe(true);
  });

  it("ships SIL OFL 1.1 license notices alongside public/fonts/", () => {
    const expectedNotices = ["OFL-Noto-Sans-SC.txt", "OFL-JetBrains-Mono.txt"];
    for (const name of expectedNotices) {
      const text = readFileSync(join(FONTS_DIR, name), "utf-8");
      expect(text).toContain("SIL OPEN FONT LICENSE Version 1.1");
    }
  });

  it("normalizes all font-weight: 800 rules out of core and Minecraft stylesheets", () => {
    for (const cssPath of [STYLE_CSS_PATH, MINECRAFT_CSS_PATH]) {
      const css = readFileSync(cssPath, "utf-8");
      expect(css).not.toMatch(/font-weight\s*:\s*800\b/);
    }
  });
});
