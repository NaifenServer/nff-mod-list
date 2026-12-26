import type { WorkerEnv } from "../env.js";
import { jsonResponse, setCatalogHeaders } from "../http.js";

export async function handleCatalogGet(request: Request, env: WorkerEnv): Promise<Response> {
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
