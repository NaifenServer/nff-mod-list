import fs from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";

export interface HmclModCsvEntry {
  mcmodId: number;
  cfSlug?: string;
  mrSlug?: string;
  nameZh?: string;
  modIds: string[];
}

export interface CompactCommunityIndexEntry {
  mcmodId: number;
  nameZh?: string;
  cfSlug?: string;
  mrSlug?: string;
}

export const DEFAULT_HMCL_MOD_CSV_URL =
  "https://raw.githubusercontent.com/HMCL-dev/HMCL/main/HMCL/src/main/resources/assets/addon/mod.csv";

const SLUG_RE = /^[a-z0-9][a-z0-9._-]*$/i;
const CJK_RE = /[\u4e00-\u9fff]/;
const EXCLUDED_KEYS = new Set(["minecraft", "forge", "neoforge", "fabric", "quilt", "java"]);

/** Deterministic 16-bucket FNV-1a hex shard matching `src/domain/shared/indexBucket.ts`. */
export function getIndexBucketKey(modIdOrSlug: string): string {
  const clean = String(modIdOrSlug).trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) & 0xf).toString(16);
}

/**
 * Parse HMCL's unquoted 7-column `addon/mod.csv`:
 * `mcmodId,cfSlug,mrSlug,name,subname,abbr,modIds`
 */
export function parseHmclModCsv(csvText: string): HmclModCsvEntry[] {
  const entries: HmclModCsvEntry[] = [];
  for (const rawLine of csvText.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;

    const cols = line.split(",");
    if (cols.length < 7) continue;

    const mcmodId = Number.parseInt(cols[0].trim(), 10);
    if (!Number.isInteger(mcmodId) || mcmodId <= 0) continue;

    const rawCf = cols[1].trim();
    const cfSlug = SLUG_RE.test(rawCf) ? rawCf.toLowerCase() : undefined;

    const rawMr = cols[2].trim();
    const mrSlug = SLUG_RE.test(rawMr) ? rawMr.toLowerCase() : undefined;

    const rawName = cols[3].trim();
    const nameZh = rawName && CJK_RE.test(rawName) ? rawName : undefined;

    const modIds = [
      ...new Set(
        cols[6]
          .split(";")
          .map((s) => s.trim().toLowerCase())
          .filter(Boolean),
      ),
    ];

    entries.push({ mcmodId, cfSlug, mrSlug, nameZh, modIds });
  }
  return entries;
}

function toCompactEntry(entry: HmclModCsvEntry): CompactCommunityIndexEntry {
  const out: CompactCommunityIndexEntry = { mcmodId: entry.mcmodId };
  if (entry.nameZh) out.nameZh = entry.nameZh;
  if (entry.cfSlug) out.cfSlug = entry.cfSlug;
  if (entry.mrSlug) out.mrSlug = entry.mrSlug;
  return out;
}

function shouldReplaceEntry(
  existing: CompactCommunityIndexEntry | undefined,
  incoming: HmclModCsvEntry,
): boolean {
  if (!existing) return true;
  if (!existing.nameZh && incoming.nameZh) return true;
  if (existing.nameZh && !incoming.nameZh) return false;
  return incoming.mcmodId < existing.mcmodId;
}

export function buildShardedIndex(
  entries: readonly HmclModCsvEntry[],
): Record<string, Record<string, CompactCommunityIndexEntry>> {
  const shards: Record<string, Record<string, CompactCommunityIndexEntry>> = {};
  for (let i = 0; i < 16; i += 1) {
    shards[i.toString(16)] = {};
  }

  for (const entry of entries) {
    const candidateKeys = new Set(entry.modIds);
    if (entry.mrSlug) candidateKeys.add(entry.mrSlug);
    if (entry.cfSlug) candidateKeys.add(entry.cfSlug);

    for (const rawKey of candidateKeys) {
      const key = rawKey.trim().toLowerCase();
      if (key.length < 2 || EXCLUDED_KEYS.has(key)) continue;

      const bucket = shards[getIndexBucketKey(key)];
      const existing = bucket[key];
      if (shouldReplaceEntry(existing, entry)) {
        bucket[key] = toCompactEntry(entry);
      }
    }
  }

  return shards;
}

interface CliOptions {
  source: string;
  out: string;
  bucket: string;
  upload: boolean;
  rebuildUrl: string;
  rebuildToken: string;
}

function parseCliArgs(argv: readonly string[]): CliOptions {
  const opts: CliOptions = {
    source: DEFAULT_HMCL_MOD_CSV_URL,
    out: path.resolve("temp/index/zh-mcmod"),
    bucket: "nff-mod-list",
    upload: false,
    rebuildUrl: process.env.NFF_REBUILD_URL ?? "",
    rebuildToken: process.env.NFF_REBUILD_TOKEN ?? "",
  };

  for (let i = 0; i < argv.length; i += 1) {
    const arg = argv[i];
    if (arg === "--upload") {
      opts.upload = true;
    } else if (arg === "--source" && argv[i + 1]) {
      opts.source = argv[++i];
    } else if (arg === "--out" && argv[i + 1]) {
      opts.out = path.resolve(argv[++i]);
    } else if (arg === "--bucket" && argv[i + 1]) {
      opts.bucket = argv[++i];
    } else if (arg === "--rebuild-url" && argv[i + 1]) {
      opts.rebuildUrl = argv[++i];
    } else if (arg === "--rebuild-token" && argv[i + 1]) {
      opts.rebuildToken = argv[++i];
    }
  }
  return opts;
}

async function loadSourceCsv(source: string): Promise<string> {
  if (/^https?:\/\//i.test(source)) {
    const resp = await fetch(source, {
      headers: { "user-agent": "nff-mod-list/0.1.0" },
    });
    if (!resp.ok) {
      throw new Error(`Failed to fetch ${source}: HTTP ${resp.status}`);
    }
    return resp.text();
  }
  return fs.readFile(source, "utf8");
}

async function runWithConcurrency<T>(
  items: readonly T[],
  limit: number,
  worker: (item: T) => Promise<void>,
): Promise<void> {
  let nextIndex = 0;
  const runners = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (nextIndex < items.length) {
      const idx = nextIndex;
      nextIndex += 1;
      await worker(items[idx]);
    }
  });
  await Promise.all(runners);
}

async function main(): Promise<void> {
  const opts = parseCliArgs(process.argv.slice(2));
  const csvText = await loadSourceCsv(opts.source);
  const entries = parseHmclModCsv(csvText);
  const shards = buildShardedIndex(entries);

  await fs.mkdir(opts.out, { recursive: true });
  const shardNames = Object.keys(shards).sort();
  let totalKeys = 0;

  for (const shard of shardNames) {
    const map = shards[shard];
    totalKeys += Object.keys(map).length;
    const outPath = path.join(opts.out, `${shard}.json`);
    await fs.writeFile(outPath, JSON.stringify(map), "utf8");
  }

  console.log(
    `[ok] Generated ${shardNames.length} shards (${entries.length} mods, ${totalKeys} keys) in ${opts.out}`,
  );

  if (!opts.upload) return;

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN ?? "";
  if (!accountId || !apiToken) {
    throw new Error("Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN for R2 upload");
  }

  await runWithConcurrency(shardNames, 4, async (shard) => {
    const filePath = path.join(opts.out, `${shard}.json`);
    const objectKey = `index/zh-mcmod/${shard}.json`;
    const body = await fs.readFile(filePath);
    const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets/${encodeURIComponent(opts.bucket)}/objects/${encodeURIComponent(objectKey)}`;
    const resp = await fetch(url, {
      method: "PUT",
      headers: {
        authorization: `Bearer ${apiToken}`,
        "content-type": "application/json",
      },
      body,
    });
    if (!resp.ok) {
      const text = await resp.text();
      throw new Error(`Upload ${objectKey} failed: HTTP ${resp.status} ${text}`);
    }
    console.log(`[uploaded] ${opts.bucket}/${objectKey}`);
  });

  if (opts.rebuildUrl && opts.rebuildToken) {
    const resp = await fetch(opts.rebuildUrl, {
      method: "POST",
      headers: { authorization: `Bearer ${opts.rebuildToken}` },
    });
    if (!resp.ok) {
      const body = await resp.text();
      throw new Error(`Rebuild failed: HTTP ${resp.status} ${body}`);
    }
    console.log(`[rebuilt] ${await resp.text()}`);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
