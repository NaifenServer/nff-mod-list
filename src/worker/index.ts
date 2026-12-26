import type { WorkerEnv } from "./env.js";
import { jsonResponse } from "./http.js";
import { handleCatalogGet } from "./routes/catalog.js";
import { handleRebuild } from "./routes/rebuild.js";
import { handleSync } from "./routes/sync.js";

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
