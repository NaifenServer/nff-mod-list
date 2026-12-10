import { RawInventoryRequestSchema } from "../domain/schema.js";
import { enrichUncachedBatch, readR2Json, rebuildPublishedCatalog } from "./enrichment.js";

export interface WorkerEnv {
  MOD_CATALOG: R2Bucket;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  SYNC_TOKEN?: string;
  REBUILD_TOKEN?: string;
  CURSEFORGE_API_KEY?: string;
}

function jsonResponse(body: unknown, status = 200, extraHeaders?: HeadersInit): Response {
  const headers = new Headers(extraHeaders);
  headers.set("content-type", "application/json; charset=utf-8");
  if (!headers.has("cache-control")) {
    headers.set("cache-control", "no-store");
  }
  return new Response(JSON.stringify(body), { status, headers });
}

function constantTimeEquals(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function isAuthorized(request: Request, expectedToken: string | undefined): boolean {
  if (!expectedToken) return false;
  const auth = request.headers.get("authorization") ?? "";
  if (!auth.startsWith("Bearer ")) return false;
  const token = auth.slice("Bearer ".length);
  return constantTimeEquals(token, expectedToken);
}

function setCatalogHeaders(headers: Headers, obj: R2Object): void {
  obj.writeHttpMetadata(headers);
  headers.set("etag", obj.httpEtag);
  headers.set("last-modified", obj.uploaded.toUTCString());
  headers.set("content-type", "application/json; charset=utf-8");
  headers.set("cache-control", "public, max-age=60, stale-while-revalidate=300");
}

async function handleCatalogGet(request: Request, env: WorkerEnv): Promise<Response> {
  const key = "published/catalog.json";
  if (request.method === "HEAD") {
    const obj = await env.MOD_CATALOG.head(key);
    if (!obj) return jsonResponse({ error: "catalog_not_ready" }, 404);
    const headers = new Headers();
    setCatalogHeaders(headers, obj);
    return new Response(null, { status: 200, headers });
  }

  const obj = await env.MOD_CATALOG.get(key, { onlyIf: request.headers });
  if (!obj) return jsonResponse({ error: "catalog_not_ready" }, 404);

  const headers = new Headers();
  setCatalogHeaders(headers, obj);

  if (!("body" in obj) || obj.body === undefined) {
    return new Response(null, { status: 304, headers });
  }

  return new Response(obj.body, { status: 200, headers });
}

async function handleSync(request: Request, env: WorkerEnv): Promise<Response> {
  if (!isAuthorized(request, env.SYNC_TOKEN)) {
    return jsonResponse({ error: "unauthorized" }, 401);
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return jsonResponse({ error: "invalid_json" }, 400);
  }

  const parsed = RawInventoryRequestSchema.safeParse(body);
  if (!parsed.success) {
    return jsonResponse({ error: "invalid_payload", issues: parsed.error.issues }, 400);
  }

  const inventory = parsed.data;
  const rawKey = `raw/${inventory.serverId}.json`;

  // Fast path: unchanged inventoryHash -> 1 R2 read, 0 external calls
  const existing = await readR2Json(env.MOD_CATALOG, rawKey, (raw) =>
    RawInventoryRequestSchema.parse(raw),
  );
  if (existing && existing.inventoryHash === inventory.inventoryHash) {
    return jsonResponse({ status: "unchanged", serverId: inventory.serverId }, 200);
  }

  // Check which SHA-512 hashes already exist in R2 cache
  const uncached: typeof inventory.mods = [];
  await Promise.all(
    inventory.mods.map(async (mod) => {
      const head = await env.MOD_CATALOG.head(`cache/mods/${mod.sha512}.json`);
      if (!head) {
        uncached.push(mod);
      }
    }),
  );

  if (uncached.length > 0) {
    const records = await enrichUncachedBatch({
      uncachedMods: uncached,
      curseforgeApiKey: env.CURSEFORGE_API_KEY,
    });
    await Promise.all(
      records.map((rec) =>
        env.MOD_CATALOG.put(`cache/mods/${rec.sha512}.json`, JSON.stringify(rec), {
          httpMetadata: { contentType: "application/json; charset=utf-8" },
        }),
      ),
    );
    const remaining = uncached.length - records.length;
    if (remaining > 0) {
      return jsonResponse(
        {
          status: "partial",
          serverId: inventory.serverId,
          processed: records.length,
          remaining,
        },
        202,
      );
    }
  }

  await env.MOD_CATALOG.put(rawKey, JSON.stringify(inventory), {
    httpMetadata: { contentType: "application/json; charset=utf-8" },
  });

  const catalog = await rebuildPublishedCatalog(env.MOD_CATALOG);
  return jsonResponse({
    status: "updated",
    serverId: inventory.serverId,
    serverCount: catalog.servers.length,
  });
}

async function handleRebuild(request: Request, env: WorkerEnv): Promise<Response> {
  if (!isAuthorized(request, env.REBUILD_TOKEN ?? env.SYNC_TOKEN)) {
    return jsonResponse({ error: "unauthorized" }, 401);
  }
  const catalog = await rebuildPublishedCatalog(env.MOD_CATALOG);
  return jsonResponse({
    status: "rebuilt",
    generatedAt: catalog.generatedAt,
    serverCount: catalog.servers.length,
  });
}

export default {
  async fetch(request: Request, env: WorkerEnv): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname === "/health" && request.method === "GET") {
      return jsonResponse({ ok: true }, 200);
    }

    if (
      url.pathname === "/catalog.json" &&
      (request.method === "GET" || request.method === "HEAD")
    ) {
      return handleCatalogGet(request, env);
    }

    if (url.pathname === "/api/sync" && request.method === "POST") {
      return handleSync(request, env);
    }

    if (url.pathname === "/api/rebuild" && request.method === "POST") {
      return handleRebuild(request, env);
    }

    if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    }

    return jsonResponse({ error: "not_found" }, 404);
  },
};
