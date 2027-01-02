import { describe, expect, it } from "vitest";
import { createDevCatalogFixture } from "../../scripts/dev/seed-dev-catalog.js";
import { PublishedCatalogSchema, SideRequirementSchema } from "../../src/domain/shared/catalogSchema.js";
import { CANONICAL_CATEGORY_KEYS } from "../../src/domain/shared/categories.js";

describe("createDevCatalogFixture", () => {
  it("produces a schema-valid catalog with 6 servers and over 100 entries each", () => {
    const catalog = PublishedCatalogSchema.parse(createDevCatalogFixture());
    expect(catalog.servers).toHaveLength(6);
    for (const server of catalog.servers) {
      expect(server.mods.length).toBeGreaterThan(100);
    }
  });

  it("covers mod-only, plugin-only, and hybrid server shapes", () => {
    const fixture = createDevCatalogFixture();
    const kindsByServer = fixture.servers.map((server) => ({
      mods: server.mods.some((entry) => entry.kind === "mod"),
      plugins: server.mods.some((entry) => entry.kind === "plugin"),
    }));
    expect(kindsByServer.some((kinds) => kinds.mods && !kinds.plugins)).toBe(true);
    expect(kindsByServer.some((kinds) => !kinds.mods && kinds.plugins)).toBe(true);
    expect(kindsByServer.some((kinds) => kinds.mods && kinds.plugins)).toBe(true);
  });

  it("is deterministic for the same timestamp", () => {
    const now = "2026-04-01T12:34:56.000Z";
    expect(createDevCatalogFixture(now)).toEqual(createDevCatalogFixture(now));
  });

  it("varies side requirements and canonical categories", () => {
    const fixture = createDevCatalogFixture();
    const entries = fixture.servers.flatMap((server) => server.mods);
    const sides = new Set(entries.map((entry) => entry.side));
    const categories = new Set(entries.flatMap((entry) => entry.categories));
    expect([...sides].sort()).toEqual([...SideRequirementSchema.options].sort());
    for (const category of categories) {
      expect(CANONICAL_CATEGORY_KEYS).toContain(category);
    }
    expect(categories.size).toBeGreaterThan(1);
  });

  it("uses the given timestamp for generatedAt and every server lastSyncedAt", () => {
    const now = "2026-04-01T12:34:56.000Z";
    const fixture = createDevCatalogFixture(now);
    expect(fixture.generatedAt).toBe(now);
    expect(fixture.servers.every((server) => server.lastSyncedAt === now)).toBe(true);
  });
});
