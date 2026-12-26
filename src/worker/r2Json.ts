import { stripJsoncComments } from "../domain/jsonc.js";
import { type RawInventoryRequest, RawInventoryRequestSchema } from "../domain/workerSchema.js";

export async function readR2Json<T>(
  bucket: R2Bucket,
  key: string,
  parse: (raw: unknown) => T,
): Promise<T | null> {
  const obj = await bucket.get(key);
  if (!obj) return null;
  const text = await obj.text();
  const raw: unknown = JSON.parse(stripJsoncComments(text));
  return parse(raw);
}

export async function readRawInventories(
  bucket: R2Bucket,
  rawOverrides?: ReadonlyMap<string, RawInventoryRequest>,
): Promise<Map<string, RawInventoryRequest>> {
  const inventoryIds = new Set<string>();
  let cursor: string | undefined;
  for (;;) {
    const listed = await bucket.list(
      cursor ? { prefix: "raw/", cursor } : { prefix: "raw/", limit: 1000 },
    );
    for (const object of listed.objects) {
      if (!object.key.startsWith("raw/") || !object.key.endsWith(".json")) continue;
      const inventoryId = object.key.slice("raw/".length, -".json".length);
      if (inventoryId) inventoryIds.add(inventoryId);
    }
    if (!listed.truncated || !listed.cursor) break;
    cursor = listed.cursor;
  }
  if (rawOverrides) {
    for (const inventoryId of rawOverrides.keys()) {
      inventoryIds.add(inventoryId);
    }
  }

  const rawByInventoryId = new Map<string, RawInventoryRequest>();
  for (const inventoryId of [...inventoryIds].sort()) {
    const override = rawOverrides?.get(inventoryId);
    if (override) {
      rawByInventoryId.set(inventoryId, override);
      continue;
    }
    const raw = await readR2Json(bucket, `raw/${inventoryId}.json`, (value) =>
      RawInventoryRequestSchema.parse(value),
    );
    if (raw) rawByInventoryId.set(inventoryId, raw);
  }
  return rawByInventoryId;
}
