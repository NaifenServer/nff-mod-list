import { describe, expect, it, vi } from "vitest";
import { MOD_CACHE_KEY } from "../../src/worker/enrichment.js";
import worker, { type WorkerEnv } from "../../src/worker/index.js";

class MemoryR2Bucket {
  private store = new Map<string, { body: string; contentType?: string; etag: string }>();
  getCount = 0;
  headCount = 0;
  putCount = 0;

  resetCounts(): void {
    this.getCount = 0;
    this.headCount = 0;
    this.putCount = 0;
  }

  private makeObject(
    key: string,
    entry: { body: string; contentType?: string; etag: string },
  ): R2Object {
    return {
      key,
      version: "1",
      size: entry.body.length,
      etag: entry.etag,
      httpEtag: `"${entry.etag}"`,
      checksums: { toJSON: () => ({}) },
      uploaded: new Date("2026-12-10T00:00:00Z"),
      httpMetadata: entry.contentType ? { contentType: entry.contentType } : {},
      customMetadata: {},
      storageClass: "Standard",
      writeHttpMetadata(headers: Headers) {
        if (entry.contentType) headers.set("content-type", entry.contentType);
      },
    };
  }

  async get(key: string, options?: R2GetOptions): Promise<R2ObjectBody | null> {
    this.getCount += 1;
    const entry = this.store.get(key);
    if (!entry) return null;
    const onlyIf = options?.onlyIf as { etagDoesNotMatch?: string } | undefined;
    const base = this.makeObject(key, entry);
    if (onlyIf?.etagDoesNotMatch && onlyIf.etagDoesNotMatch === `"${entry.etag}"`) {
      return base as unknown as R2ObjectBody;
    }
    return {
      ...base,
      body: new ReadableStream({
        start(controller) {
          controller.enqueue(new TextEncoder().encode(entry.body));
          controller.close();
        },
      }),
      bodyUsed: false,
      arrayBuffer: async () => new TextEncoder().encode(entry.body).buffer,
      bytes: async () => new TextEncoder().encode(entry.body),
      text: async () => entry.body,
      json: async <T>() => JSON.parse(entry.body) as T,
      blob: async () => new Blob([entry.body]),
      writeHttpMetadata(headers: Headers) {
        base.writeHttpMetadata(headers);
      },
    };
  }

  async head(key: string): Promise<R2Object | null> {
    this.headCount += 1;
    const entry = this.store.get(key);
    if (!entry) return null;
    return this.makeObject(key, entry);
  }

  async list(options?: R2ListOptions): Promise<R2Objects> {
    const prefix = options?.prefix ?? "";
    const all = [...this.store.entries()]
      .filter(([key]) => key.startsWith(prefix))
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
    const limit = options?.limit ?? 1000;
    const start = options?.cursor ? Number.parseInt(options.cursor, 10) : 0;
    const page = all.slice(start, start + limit);
    const next = start + page.length;
    const truncated = next < all.length;
    return {
      objects: page.map(([key, entry]) => this.makeObject(key, entry)),
      truncated,
      cursor: truncated ? String(next) : "",
      delimitedPrefixes: [],
    };
  }

  async put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: R2PutOptions,
  ): Promise<R2Object> {
    this.putCount += 1;
    const body = typeof value === "string" ? value : "";
    const meta = options?.httpMetadata as R2HTTPMetadata | undefined;
    const etag = `etag-${this.store.size + 1}-${body.length}`;
    const entry = { body, contentType: meta?.contentType, etag };
    this.store.set(key, entry);
    return this.makeObject(key, entry);
  }
}

function makeEnv(bucket: MemoryR2Bucket, extra?: Partial<WorkerEnv>): WorkerEnv {
  return {
    MOD_CATALOG: bucket as unknown as R2Bucket,
    SYNC_TOKEN: "secret-sync-token",
    REBUILD_TOKEN: "secret-rebuild-token",
    ...extra,
  };
}

function makeMods(count: number) {
  return Array.from({ length: count }, (_, i) => ({
    filename: `mod${i}.jar`,
    sizeBytes: 100 + i,
    sha512: i.toString(16).padStart(128, "0"),
    murmur2: 1000 + i,
    jarMeta: {
      loaderHint: "neoforge" as const,
      modId: `mod${i}`,
      displayName: `Mod ${i}`,
      version: "1.0.0",
      description: null,
      sideHint: "unknown" as const,
    },
  }));
}

describe("Cloudflare Worker routes", () => {
  it("serves /health and rejects unauthorized /api/sync", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);

    const health = await worker.fetch(new Request("http://localhost/health"), env);
    expect(health.status).toBe(200);
    expect(await health.json()).toEqual({ ok: true });

    const unauth = await worker.fetch(
      new Request("http://localhost/api/sync", { method: "POST", body: "{}" }),
      env,
    );
    expect(unauth.status).toBe(401);
  });

  it("returns unchanged immediately without external fetches when inventoryHash matches", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);
    const sha = "a".repeat(128);

    await bucket.put(
      "config/servers.json",
      JSON.stringify({
        servers: [
          { id: "s1", name: "测试服", loader: "NeoForge", mcVersion: "1.21.1", port: 25565 },
        ],
      }),
    );
    await bucket.put(
      "raw/s1.json",
      JSON.stringify({
        serverId: "s1",
        inventoryHash: "hash-0000000000000001",
        scannedAt: "2026-12-10T00:00:00Z",
        mods: [{ filename: "mod.jar", sizeBytes: 10, sha512: sha, murmur2: 1 }],
      }),
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch");
    const resp = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "s1",
          inventoryHash: "hash-0000000000000001",
          scannedAt: "2026-12-10T01:00:00Z",
          mods: [{ filename: "mod.jar", sizeBytes: 10, sha512: sha, murmur2: 1 }],
        }),
      }),
      env,
    );

    expect(resp.status).toBe(200);
    expect(await resp.json()).toEqual({ status: "unchanged", serverId: "s1" });
    expect(fetchSpy).not.toHaveBeenCalled();
    fetchSpy.mockRestore();
  });

  it("chunks >100 uncached mods into 202 partial then 200 updated using O(1) cache index", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);

    await bucket.put(
      "config/servers.json",
      JSON.stringify({
        servers: [
          { id: "s1", name: "测试服", loader: "NeoForge", mcVersion: "1.21.1", port: 25565 },
        ],
      }),
    );
    await bucket.put(
      "config/overrides.json",
      JSON.stringify({
        overrides: {
          mod0: { nameZh: "零号模组", side: "server_only" },
        },
      }),
    );

    const mods = makeMods(130);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v2/version_files")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const payload = JSON.stringify({
      serverId: "s1",
      inventoryHash: "hash-0000000000000130",
      scannedAt: "2026-12-10T02:00:00Z",
      mods,
    });

    bucket.resetCounts();
    const first = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: payload,
      }),
      env,
    );
    expect(first.status).toBe(202);
    expect(await first.json()).toEqual({
      status: "partial",
      serverId: "s1",
      processed: 100,
      remaining: 30,
    });
    expect(bucket.headCount).toBe(0);
    expect(bucket.getCount).toBe(2); // raw/s1.json + cache/mods/index.json
    expect(bucket.putCount).toBe(1); // cache/mods/index.json

    bucket.resetCounts();
    const second = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: payload,
      }),
      env,
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      status: "updated",
      serverId: "s1",
      serverCount: 1,
    });
    expect(bucket.headCount).toBe(0);
    expect(fetchSpy).toHaveBeenCalledTimes(2); // 1 Modrinth version_files call per batch (no project hits)
    fetchSpy.mockRestore();

    const cacheObj = await bucket.get(MOD_CACHE_KEY);
    expect(cacheObj).not.toBeNull();
    const cacheJson = (await cacheObj?.json()) as {
      records: Record<string, { incomplete?: boolean }>;
    };
    expect(Object.keys(cacheJson.records)).toHaveLength(130);
    expect(cacheJson.records[mods[0].sha512]?.incomplete).toBe(false);

    const catResp = await worker.fetch(new Request("http://localhost/catalog.json"), env);
    expect(catResp.status).toBe(200);
    const catalog = (await catResp.json()) as {
      servers: Array<{ mods: Array<{ modId: string; nameZh: string | null; side: string }> }>;
    };
    expect(catalog.servers[0]?.mods).toHaveLength(130);
    expect(catalog.servers[0]?.mods[0]).toMatchObject({
      modId: "mod0",
      nameZh: "零号模组",
      side: "server_only",
    });

    // Confirmed misses were cached as complete -> immediate resync is unchanged with 0 fetches
    const fetchSpy2 = vi.spyOn(globalThis, "fetch");
    const third = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: payload,
      }),
      env,
    );
    expect(third.status).toBe(200);
    expect(await third.json()).toEqual({ status: "unchanged", serverId: "s1" });
    expect(fetchSpy2).not.toHaveBeenCalled();
    fetchSpy2.mockRestore();

    const rebuild = await worker.fetch(
      new Request("http://localhost/api/rebuild", {
        method: "POST",
        headers: { authorization: "Bearer secret-rebuild-token" },
      }),
      env,
    );
    expect(rebuild.status).toBe(200);
  });

  it("enriches 500 new mods across 5 incremental batches with CurseForge categories", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket, { CURSEFORGE_API_KEY: "cf-test-key" });

    await bucket.put(
      "config/servers.json",
      JSON.stringify({
        servers: [{ id: "s1", name: "大服", loader: "NeoForge", mcVersion: "1.21.1", port: 25565 }],
      }),
    );

    const mods = makeMods(500);
    const mrChunkSizes: number[] = [];
    const cfChunkSizes: number[] = [];

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input, init) => {
      const url = String(input);
      if (url.includes("api.modrinth.com/v2/version_files")) {
        const body = JSON.parse(String(init?.body)) as { hashes: string[] };
        mrChunkSizes.push(body.hashes.length);
        return new Response(JSON.stringify({}), { status: 200 });
      }
      if (url.includes("api.curseforge.com/v1/fingerprints/432")) {
        const body = JSON.parse(String(init?.body)) as { fingerprints: number[] };
        cfChunkSizes.push(body.fingerprints.length);
        return new Response(
          JSON.stringify({
            data: {
              exactMatches: body.fingerprints.map((fp) => ({
                id: fp,
                file: { fileFingerprint: fp },
              })),
            },
          }),
          { status: 200 },
        );
      }
      if (url.includes("api.curseforge.com/v1/mods")) {
        const body = JSON.parse(String(init?.body)) as { modIds: number[] };
        return new Response(
          JSON.stringify({
            data: body.modIds.map((id) => ({
              id,
              slug: `cf-mod-${id}`,
              name: `CF Mod ${id}`,
              summary: "CF description",
              links: { websiteUrl: `https://www.curseforge.com/minecraft/mc-mods/cf-mod-${id}` },
              categories: [{ slug: "technology-automation" }, { slug: "library-api" }],
            })),
          }),
          { status: 200 },
        );
      }
      return new Response("not found", { status: 404 });
    });

    const payload = JSON.stringify({
      serverId: "s1",
      inventoryHash: "hash-0000000000000500",
      scannedAt: "2026-12-10T03:00:00Z",
      mods,
    });

    for (let round = 1; round <= 4; round += 1) {
      const resp = await worker.fetch(
        new Request("http://localhost/api/sync", {
          method: "POST",
          headers: {
            authorization: "Bearer secret-sync-token",
            "content-type": "application/json",
          },
          body: payload,
        }),
        env,
      );
      expect(resp.status).toBe(202);
      expect(await resp.json()).toEqual({
        status: "partial",
        serverId: "s1",
        processed: 100,
        remaining: 500 - round * 100,
      });
    }

    const finalResp = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: payload,
      }),
      env,
    );
    expect(finalResp.status).toBe(200);
    expect(await finalResp.json()).toEqual({
      status: "updated",
      serverId: "s1",
      serverCount: 1,
    });

    expect(mrChunkSizes).toEqual([100, 100, 100, 100, 100]);
    expect(cfChunkSizes).toEqual([50, 50, 50, 50, 50, 50, 50, 50, 50, 50]);
    fetchSpy.mockRestore();

    const catResp = await worker.fetch(new Request("http://localhost/catalog.json"), env);
    const catalog = (await catResp.json()) as {
      servers: Array<{
        mods: Array<{ categories: string[]; links: { curseforge: string | null } }>;
      }>;
    };
    expect(catalog.servers[0]?.mods).toHaveLength(500);
    expect(catalog.servers[0]?.mods[0]?.categories).toEqual(["technology", "library"]);
    expect(catalog.servers[0]?.mods[499]?.links.curseforge).toBe(
      "https://www.curseforge.com/minecraft/mc-mods/cf-mod-1499",
    );
  });

  it("does not permanently cache null on transient upstream error and retries on same inventoryHash", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);

    await bucket.put(
      "config/servers.json",
      JSON.stringify({
        servers: [
          { id: "s1", name: "测试服", loader: "NeoForge", mcVersion: "1.21.1", port: 25565 },
        ],
      }),
    );

    const mods = makeMods(5);
    let modrinthHealthy = false;

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (!modrinthHealthy) {
        return new Response("upstream error", { status: 503 });
      }
      if (url.includes("/v2/version_files")) {
        return new Response(
          JSON.stringify({
            [mods[0].sha512]: { project_id: "proj0", version_number: "1.0.0" },
          }),
          { status: 200 },
        );
      }
      if (url.includes("/v2/projects")) {
        return new Response(
          JSON.stringify([
            {
              id: "proj0",
              slug: "recovered-mod",
              title: "Recovered Mod",
              description: "Now recovered",
              icon_url: null,
              categories: ["utility"],
              client_side: "required",
              server_side: "required",
            },
          ]),
          { status: 200 },
        );
      }
      return new Response(JSON.stringify({}), { status: 200 });
    });

    const payload = JSON.stringify({
      serverId: "s1",
      inventoryHash: "hash-0000000000000503",
      scannedAt: "2026-12-10T04:00:00Z",
      mods,
    });

    const first = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: payload,
      }),
      env,
    );
    expect(first.status).toBe(200);
    expect(await first.json()).toEqual({
      status: "updated",
      serverId: "s1",
      serverCount: 1,
      partialEnrichment: true,
      failedCount: 5,
    });

    // Transient failure must not write null cache entries
    const cacheAfterFail = await bucket.get(MOD_CACHE_KEY);
    expect(cacheAfterFail).toBeNull();

    // Recover Modrinth and re-send the exact same inventoryHash
    modrinthHealthy = true;
    const second = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: payload,
      }),
      env,
    );
    expect(second.status).toBe(200);
    expect(await second.json()).toEqual({
      status: "updated",
      serverId: "s1",
      serverCount: 1,
    });

    const catResp = await worker.fetch(new Request("http://localhost/catalog.json"), env);
    const catalog = (await catResp.json()) as {
      servers: Array<{
        mods: Array<{ nameEn: string; categories: string[]; links: { modrinth: string | null } }>;
      }>;
    };
    expect(catalog.servers[0]?.mods[0]).toMatchObject({
      nameEn: "Recovered Mod",
      categories: ["utility"],
      links: { modrinth: "https://modrinth.com/mod/recovered-mod" },
    });

    fetchSpy.mockRestore();
  });

  it("returns 502 on multi-batch sync when upstream fails with zero progress", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);
    const mods = makeMods(120);

    const fetchSpy = vi
      .spyOn(globalThis, "fetch")
      .mockResolvedValue(new Response("down", { status: 503 }));

    const resp = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "s1",
          inventoryHash: "hash-0000000000000120",
          scannedAt: "2026-12-10T05:00:00Z",
          mods,
        }),
      }),
      env,
    );

    expect(resp.status).toBe(502);
    expect(await resp.json()).toEqual({
      status: "error",
      error: "enrichment_upstream_failed",
      serverId: "s1",
      failed: 100,
      remaining: 20,
    });
    fetchSpy.mockRestore();
  });

  it("auto-discovers new servers from raw inventories and applies config overrides on top", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);

    await bucket.put(
      "config/servers.json",
      JSON.stringify({
        servers: [
          { id: "s1", name: "自定义 S1", mcVersion: "1.20.1", port: 25565 },
          { id: "hidden-srv", hidden: true },
        ],
      }),
    );
    await bucket.put(
      "raw/s1.json",
      JSON.stringify({
        serverId: "s1",
        inventoryHash: "hash-s1-000000000001",
        scannedAt: "2026-12-10T00:00:00Z",
        mods: [
          {
            filename: "forge-mod.jar",
            sizeBytes: 10,
            sha512: "1".repeat(128),
            murmur2: 11,
            jarMeta: {
              loaderHint: "forge",
              modId: "forge-mod",
              displayName: "Forge Mod",
              version: "1.0.0",
              description: null,
              sideHint: "unknown",
            },
          },
        ],
      }),
    );
    await bucket.put(
      "raw/hidden-srv.json",
      JSON.stringify({
        serverId: "hidden-srv",
        inventoryHash: "hash-hidden-00000001",
        scannedAt: "2026-12-10T00:00:00Z",
        mods: [],
      }),
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v2/version_files")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const newMod = makeMods(1)[0];
    const syncResp = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "new-auto",
          inventoryHash: "hash-new-auto-000001",
          scannedAt: "2026-12-10T01:00:00Z",
          mods: [newMod],
        }),
      }),
      env,
    );
    expect(syncResp.status).toBe(200);
    expect(await syncResp.json()).toEqual({
      status: "updated",
      serverId: "new-auto",
      serverCount: 2,
    });
    fetchSpy.mockRestore();

    const catAfterSync = (await (
      await worker.fetch(new Request("http://localhost/catalog.json"), env)
    ).json()) as {
      servers: Array<{
        id: string;
        name: string;
        loader: string;
        loaders: Array<{ kind: string; name: string }>;
        mcVersion: string;
        port: number | null;
        mods: Array<{ modId: string }>;
      }>;
    };
    expect(catAfterSync.servers.map((srv) => srv.id)).toEqual(["s1", "new-auto"]);
    expect(catAfterSync.servers[0]).toMatchObject({
      id: "s1",
      name: "自定义 S1",
      loader: "Forge",
      loaders: [{ kind: "mod", name: "Forge" }],
      mcVersion: "1.20.1",
      port: 25565,
    });
    expect(catAfterSync.servers[1]).toMatchObject({
      id: "new-auto",
      name: "new-auto",
      loader: "NeoForge",
      loaders: [{ kind: "mod", name: "NeoForge" }],
      mcVersion: "Unknown",
      port: null,
    });
    expect(catAfterSync.servers[1]?.mods.map((m) => m.modId)).toEqual(["mod0"]);

    // A raw inventory appearing without a sync is picked up by /api/rebuild too.
    await bucket.put(
      "raw/third.json",
      JSON.stringify({
        serverId: "third",
        inventoryHash: "hash-third-0000000001",
        scannedAt: "2026-12-10T02:00:00Z",
        mods: [],
      }),
    );
    const rebuild = await worker.fetch(
      new Request("http://localhost/api/rebuild", {
        method: "POST",
        headers: { authorization: "Bearer secret-rebuild-token" },
      }),
      env,
    );
    expect(rebuild.status).toBe(200);
    expect(await rebuild.json()).toMatchObject({ status: "rebuilt", serverCount: 3 });
  });

  it("reads one raw inventory with per-item kinds as a hybrid server and ignores stale split files", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v2/version_files")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    await bucket.put(
      "raw/HybridOne-mods.json",
      JSON.stringify({
        serverId: "HybridOne-mods",
        inventoryHash: "legacy-hybrid-mods-0001",
        scannedAt: "2026-12-09T00:00:00Z",
        mods: [
          {
            filename: "stale-mod.jar",
            sizeBytes: 10,
            sha512: "5".repeat(128),
            murmur2: 50,
            jarMeta: {
              loaderHint: "forge",
              modId: "stale-mod",
              displayName: "Stale Mod",
              version: "0.1.0",
              description: null,
              sideHint: "unknown",
            },
          },
        ],
      }),
    );
    await bucket.put(
      "raw/HybridOne-plugins.json",
      JSON.stringify({
        serverId: "HybridOne-plugins",
        inventoryHash: "legacy-hybrid-plugins-0001",
        scannedAt: "2026-12-09T01:00:00Z",
        mods: [
          {
            filename: "StalePlugin.jar",
            sizeBytes: 20,
            sha512: "4".repeat(128),
            murmur2: 40,
            jarMeta: {
              loaderHint: "paper",
              modId: "staleplugin",
              displayName: "Stale Plugin",
              version: "0.1.0",
              description: null,
              sideHint: "unknown",
            },
          },
        ],
      }),
    );

    const modFile = {
      kind: "mod" as const,
      filename: "forge-mod.jar",
      sizeBytes: 100,
      sha512: "6".repeat(128),
      murmur2: 61,
      jarMeta: {
        loaderHint: "forge" as const,
        modId: "forge-mod",
        displayName: "Forge Mod",
        version: "1.0.0",
        description: null,
        sideHint: "unknown" as const,
      },
    };
    const pluginFile = {
      kind: "plugin" as const,
      filename: "EssentialsX.jar",
      sizeBytes: 200,
      sha512: "7".repeat(128),
      murmur2: 71,
      jarMeta: {
        loaderHint: "paper" as const,
        modId: "essentialsx",
        displayName: "EssentialsX",
        version: "2.19.7",
        description: null,
        sideHint: "unknown" as const,
      },
    };
    const syncResp = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "HybridOne",
          inventoryHash: "hybrid-one-0000000001",
          scannedAt: "2026-12-10T01:00:00Z",
          mods: [modFile, pluginFile],
        }),
      }),
      env,
    );
    expect(syncResp.status).toBe(200);
    expect(await syncResp.json()).toEqual({
      status: "updated",
      serverId: "HybridOne",
      serverCount: 1,
    });
    fetchSpy.mockRestore();

    const catalog = (await (
      await worker.fetch(new Request("http://localhost/catalog.json"), env)
    ).json()) as {
      servers: Array<{
        id: string;
        loader: string;
        loaders: Array<{ kind: string; name: string }>;
        lastSyncedAt: string;
        mods: Array<{ modId: string; kind: string; loader: string; side: string }>;
      }>;
    };
    expect(catalog.servers).toHaveLength(1);
    expect(catalog.servers[0]).toMatchObject({
      id: "HybridOne",
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
      lastSyncedAt: "2026-12-10T01:00:00Z",
    });
    expect(catalog.servers[0]?.mods.map((m) => [m.kind, m.loader, m.side, m.modId])).toEqual([
      ["mod", "Forge", "unknown", "forge-mod"],
      ["plugin", "Paper", "server_only", "essentialsx"],
    ]);
  });

  it("auto-composes hybrid servers from -mods and -plugins inventories without config", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);
    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v2/version_files")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const modFile = {
      filename: "forge-mod.jar",
      sizeBytes: 10,
      sha512: "a".repeat(128),
      murmur2: 42,
      jarMeta: {
        loaderHint: "forge" as const,
        modId: "forge-mod",
        displayName: "Forge Mod",
        version: "1.0.0",
        description: null,
        sideHint: "unknown" as const,
      },
    };
    const modSync = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "AutoHybrid-mods",
          inventoryHash: "hash-auto-hybrid-mods",
          scannedAt: "2026-12-10T00:00:00Z",
          mods: [modFile],
        }),
      }),
      env,
    );
    expect(modSync.status).toBe(200);

    const pluginFile = {
      filename: "plugin.jar",
      sizeBytes: 20,
      sha512: "b".repeat(128),
      murmur2: 43,
      jarMeta: {
        loaderHint: "paper" as const,
        modId: "plugin",
        displayName: "Plugin",
        version: "2.0.0",
        description: null,
        sideHint: "unknown" as const,
      },
    };
    const pluginSync = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "AutoHybrid-plugins",
          inventoryHash: "hash-auto-hybrid-plugins",
          scannedAt: "2026-12-10T01:00:00Z",
          mods: [pluginFile],
        }),
      }),
      env,
    );
    expect(pluginSync.status).toBe(200);
    fetchSpy.mockRestore();

    const catalog = (await (
      await worker.fetch(new Request("http://localhost/catalog.json"), env)
    ).json()) as {
      servers: Array<{
        id: string;
        loader: string;
        loaders: Array<{ kind: string; name: string }>;
        mods: Array<{ kind: string; side: string }>;
      }>;
    };
    expect(catalog.servers).toHaveLength(1);
    expect(catalog.servers[0]).toMatchObject({
      id: "AutoHybrid",
      loader: "Forge + Paper",
      loaders: [
        { kind: "mod", name: "Forge" },
        { kind: "plugin", name: "Paper" },
      ],
    });
    expect(catalog.servers[0]?.mods.map((m) => [m.kind, m.side])).toEqual([
      ["mod", "unknown"],
      ["plugin", "server_only"],
    ]);
  });

  it("composes multi-source hybrid server from independent raw inventories", async () => {
    const bucket = new MemoryR2Bucket();
    const env = makeEnv(bucket);

    await bucket.put(
      "config/servers.json",
      JSON.stringify({
        servers: [
          {
            id: "ISG1.3",
            name: "ISG 1.3",
            mcVersion: "1.16.5",
            port: null,
            sources: [
              { inventoryId: "ISG1.3-mods", kind: "mod", loader: "Forge" },
              { inventoryId: "ISG1.3-plugins", kind: "plugin", loader: "Paper" },
            ],
          },
        ],
      }),
    );

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v2/version_files")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const modFile = makeMods(1)[0];
    const modSync = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "ISG1.3-mods",
          inventoryHash: "hash-isg-mods-0001",
          scannedAt: "2026-12-10T01:00:00Z",
          mods: [modFile],
        }),
      }),
      env,
    );
    expect(modSync.status).toBe(200);

    // Partial availability: server appears with its mod source even before plugins sync
    const catAfterMods = (await (
      await worker.fetch(new Request("http://localhost/catalog.json"), env)
    ).json()) as {
      servers: Array<{ id: string; loader: string; mods: Array<{ kind: string }> }>;
    };
    expect(catAfterMods.servers).toHaveLength(1);
    expect(catAfterMods.servers[0]?.id).toBe("ISG1.3");
    expect(catAfterMods.servers[0]?.mods).toHaveLength(1);

    const pluginFile = {
      filename: "EssentialsX.jar",
      sizeBytes: 250,
      sha512: "e".repeat(128),
      murmur2: 9999,
      jarMeta: {
        loaderHint: "paper" as const,
        modId: "essentialsx",
        displayName: "EssentialsX",
        version: "2.19.7",
        description: null,
        sideHint: "unknown" as const,
      },
    };
    const pluginSync = await worker.fetch(
      new Request("http://localhost/api/sync", {
        method: "POST",
        headers: {
          authorization: "Bearer secret-sync-token",
          "content-type": "application/json",
        },
        body: JSON.stringify({
          serverId: "ISG1.3-plugins",
          inventoryHash: "hash-isg-plugins-0001",
          scannedAt: "2026-12-10T02:00:00Z",
          mods: [pluginFile],
        }),
      }),
      env,
    );
    expect(pluginSync.status).toBe(200);
    fetchSpy.mockRestore();

    const catAfterPlugins = (await (
      await worker.fetch(new Request("http://localhost/catalog.json"), env)
    ).json()) as {
      servers: Array<{
        id: string;
        loader: string;
        loaders: Array<{ kind: string; name: string }>;
        lastSyncedAt: string;
        mods: Array<{ kind: string; loader: string; side: string }>;
      }>;
    };
    expect(catAfterPlugins.servers).toHaveLength(1);
    const srv = catAfterPlugins.servers[0];
    expect(srv?.loader).toBe("Forge + Paper");
    expect(srv?.loaders).toEqual([
      { kind: "mod", name: "Forge" },
      { kind: "plugin", name: "Paper" },
    ]);
    expect(srv?.lastSyncedAt).toBe("2026-12-10T02:00:00Z");
    expect(srv?.mods.map((m) => [m.kind, m.loader, m.side])).toEqual([
      ["mod", "Forge", "unknown"],
      ["plugin", "Paper", "server_only"],
    ]);
  });
});
