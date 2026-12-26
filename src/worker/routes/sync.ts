import { RawInventoryRequestSchema } from "../../domain/workerSchema.js";
import type { WorkerEnv } from "../env.js";
import { isAuthorized, jsonResponse } from "../http.js";
import { synchronizeInventory } from "../syncOrchestration.js";

export async function handleSync(request: Request, env: WorkerEnv): Promise<Response> {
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
