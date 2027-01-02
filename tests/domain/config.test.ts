import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { stripJsoncComments } from "../../src/domain/shared/jsonc.js";
import { resolveServerSources } from "../../src/domain/shared/serverConfig.js";
import { OverridesConfigSchema, ServersConfigSchema } from "../../src/domain/shared/workerSchema.js";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

function readJsonc(relativePath: string): unknown {
  const raw = readFileSync(resolve(REPO_ROOT, relativePath), "utf8");
  return JSON.parse(stripJsoncComments(raw));
}

describe("data/*.jsonc configuration", () => {
  it("validates data/servers.jsonc against ServersConfigSchema with unique server and inventory IDs", () => {
    const config = ServersConfigSchema.parse(readJsonc("data/servers.jsonc"));
    expect(config.servers.length).toBeGreaterThan(0);

    const serverIds = config.servers.map((server) => server.id);
    expect(new Set(serverIds).size).toBe(serverIds.length);

    const inventoryIds = config.servers.flatMap((server) =>
      resolveServerSources(server).map((source) => source.inventoryId),
    );
    expect(new Set(inventoryIds).size).toBe(inventoryIds.length);
  });

  it("validates data/overrides.jsonc against OverridesConfigSchema", () => {
    const config = OverridesConfigSchema.parse(readJsonc("data/overrides.jsonc"));
    expect(Object.keys(config.overrides).length).toBeGreaterThan(0);
  });

  it("accepts partial manual server overrides applied over auto-discovered servers", () => {
    const config = ServersConfigSchema.parse({
      servers: [{ id: "auto-server", hidden: true }],
    });
    expect(config.servers).toHaveLength(1);
    expect(config.servers[0]).toMatchObject({ id: "auto-server", hidden: true });
    expect(config.servers[0]).not.toHaveProperty("name");
  });
});
