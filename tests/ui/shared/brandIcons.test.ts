import { describe, expect, it } from "vitest";
import { getLoaderIconSvg } from "../../../src/ui/shared/loaderIcons.js";
import { getPlatformIconSvg } from "../../../src/ui/shared/platformIcons.js";

describe("brand icon registry", () => {
  it.each([
    ["NeoForge", "neoforge"],
    ["Forge", "forge"],
    ["Fabric", "fabric"],
    ["Quilt", "quilt"],
    ["Paper", "paper"],
    ["PaperMC", "paper"],
    ["Spigot", "spigot"],
    ["Bukkit", "bukkit"],
    ["Purpur", "purpur"],
    ["Velocity", "velocity"],
    ["BungeeCord", "bungeecord"],
    ["Vanilla", "vanilla"],
  ])("resolves %s loader glyph", (name) => {
    const svg = getLoaderIconSvg(name);
    expect(svg).toContain('viewBox="0 0 24 24"');
    expect(svg).toContain("currentColor");
    expect(svg).not.toMatch(/<script|on\w+=|(?:xlink:)?href=(?!["']#)/i);
  });

  it("returns null for unknown or empty loaders", () => {
    expect(getLoaderIconSvg("Unknown")).toBeNull();
    expect(getLoaderIconSvg("")).toBeNull();
  });

  it("switches platform glyphs between monochrome and brand colors", () => {
    for (const platform of ["modrinth", "curseforge", "mcmod"] as const) {
      const mono = getPlatformIconSvg(platform);
      const colorful = getPlatformIconSvg(platform, true);
      expect(mono).toContain('viewBox="0 0 24 24"');
      expect(colorful).toContain('viewBox="0 0 24 24"');
      expect(mono).not.toBe(colorful);
    }
    expect(getPlatformIconSvg("mcmod")).toContain("currentColor");
    expect(getPlatformIconSvg("mcmod", true)).toContain("#58b6d8");
    expect(getPlatformIconSvg("modrinth", true)).toContain("#1BD96A");
    expect(getPlatformIconSvg("curseforge", true)).toContain("#F16436");
  });

  it("contains only static markup", () => {
    for (const svg of [
      getLoaderIconSvg("Fabric"),
      getLoaderIconSvg("NeoForge"),
      getPlatformIconSvg("modrinth"),
      getPlatformIconSvg("curseforge"),
      getPlatformIconSvg("mcmod"),
      getPlatformIconSvg("mcmod", true),
    ]) {
      expect(svg).not.toMatch(/<script|on\w+=|(?:xlink:)?href=(?!["']#)/i);
    }
  });
});
