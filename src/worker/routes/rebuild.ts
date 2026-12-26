import { rebuildPublishedCatalog } from "../catalogRebuild.js";
import type { WorkerEnv } from "../env.js";
import { isAuthorized, jsonResponse } from "../http.js";

export async function handleRebuild(request: Request, env: WorkerEnv): Promise<Response> {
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
