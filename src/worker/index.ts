import { RawInventoryRequestSchema } from "../domain/shared/workerSchema.js";
import { rebuildPublishedCatalog } from "./catalogRebuild.js";
import type { WorkerEnv } from "./env.js";
import { isAuthorized, jsonResponse, setCatalogHeaders } from "./http.js";
import { createR2CatalogStore } from "./r2Catalog.js";
import { synchronizeInventory } from "./syncOrchestration.js";

async function handleCatalogGet(request: Request, env: WorkerEnv): Promise<Response> {
  const result = await createR2CatalogStore(env.MOD_CATALOG).readPublishedCatalog(request);
  if (result.state === "not_ready") {
    return jsonResponse({ error: "catalog_not_ready" }, 404);
  }

  const headers = new Headers();
  setCatalogHeaders(headers, result.object);

  if (result.state === "head") {
    return new Response(null, { status: 200, headers });
  }
  if (result.state === "not_modified") {
    return new Response(null, { status: 304, headers });
  }
  return new Response(result.object.body, { status: 200, headers });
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

  const outcome = await synchronizeInventory(parsed.data, env);
  return jsonResponse(outcome.body, outcome.status);
}

async function handleRebuild(request: Request, env: WorkerEnv): Promise<Response> {
  if (!isAuthorized(request, env.REBUILD_TOKEN ?? env.SYNC_TOKEN)) {
    return jsonResponse({ error: "unauthorized" }, 401);
  }
  const catalog = await rebuildPublishedCatalog(createR2CatalogStore(env.MOD_CATALOG));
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
