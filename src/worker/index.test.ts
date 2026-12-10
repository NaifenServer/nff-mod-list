import { describe, expect, it, vi } from "vitest";
import worker, { type WorkerEnv } from "./index.js";

class MemoryR2Bucket {
  private store = new Map<string, { body: string; contentType?: string; etag: string }>();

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
    const entry = this.store.get(key);
    if (!entry) return null;
    return this.makeObject(key, entry);
  }

  async put(
    key: string,
    value: string | ArrayBuffer | ArrayBufferView | ReadableStream,
    options?: R2PutOptions,
  ): Promise<R2Object> {
    const body = typeof value === "string" ? value : "";
    const meta = options?.httpMetadata as R2HTTPMetadata | undefined;
    const etag = `etag-${this.store.size + 1}-${body.length}`;
    const entry = { body, contentType: meta?.contentType, etag };
    this.store.set(key, entry);
    return this.makeObject(key, entry);
  }
}

function makeEnv(bucket: MemoryR2Bucket): WorkerEnv {
  return {
    MOD_CATALOG: bucket as unknown as R2Bucket,
    SYNC_TOKEN: "secret-sync-token",
    REBUILD_TOKEN: "secret-rebuild-token",
  };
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

  it("chunks >50 uncached mods into 202 partial then 200 updated and serves /catalog.json", async () => {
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

    const mods = Array.from({ length: 65 }, (_, i) => ({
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

    const fetchSpy = vi.spyOn(globalThis, "fetch").mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes("/v2/version_files")) {
        return new Response(JSON.stringify({}), { status: 200 });
      }
      return new Response(JSON.stringify([]), { status: 200 });
    });

    const payload = JSON.stringify({
      serverId: "s1",
      inventoryHash: "hash-0000000000000065",
      scannedAt: "2026-12-10T02:00:00Z",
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
    expect(first.status).toBe(202);
    expect(await first.json()).toEqual({
      status: "partial",
      serverId: "s1",
      processed: 50,
      remaining: 15,
    });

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
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    fetchSpy.mockRestore();

    const catResp = await worker.fetch(new Request("http://localhost/catalog.json"), env);
    expect(catResp.status).toBe(200);
    const catalog = (await catResp.json()) as {
      servers: Array<{ mods: Array<{ modId: string; nameZh: string | null; side: string }> }>;
    };
    expect(catalog.servers[0]?.mods).toHaveLength(65);
    expect(catalog.servers[0]?.mods[0]).toMatchObject({
      modId: "mod0",
      nameZh: "零号模组",
      side: "server_only",
    });

    const rebuild = await worker.fetch(
      new Request("http://localhost/api/rebuild", {
        method: "POST",
        headers: { authorization: "Bearer secret-rebuild-token" },
      }),
      env,
    );
    expect(rebuild.status).toBe(200);
  });
});
