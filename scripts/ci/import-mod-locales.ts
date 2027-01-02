import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PublishedCatalogSchema } from "../../src/domain/shared/catalogSchema.ts";

export interface ModLocaleCatalog {
  modNames: Record<string, string>;
  modDescriptions: Record<string, string>;
}

export interface CatalogMod {
  modId: string;
  nameEn?: string | null;
  nameZh?: string | null;
  description?: string | null;
}

export interface PublishedCatalogLike {
  servers: Array<{
    mods: CatalogMod[];
  }>;
}

export interface MergeModLocalesResult {
  en: ModLocaleCatalog;
  zh: ModLocaleCatalog;
  changed: {
    en: boolean;
    zh: boolean;
  };
}

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const CATALOG_OBJECT_KEY = "published/catalog.json";
const DEFAULT_BUCKET = "nff-mod-list";
const LOCALE_PATHS = {
  en: path.join(ROOT, "src/i18n/locales/en/mods.json"),
  zh: path.join(ROOT, "src/i18n/locales/zh-CN/mods.json"),
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonempty(value: unknown): string | null {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function emptyOrMissing(value: unknown): boolean {
  return typeof value !== "string" || value.trim() === "";
}

export function serializeLocaleJson(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

interface NormalizedModEntry {
  modId: string;
  nameEn: string | null;
  nameZh: string | null;
  description: string | null;
}

function collectCatalogMods(catalog: PublishedCatalogLike): NormalizedModEntry[] {
  const byId = new Map<string, NormalizedModEntry>();
  for (const server of catalog.servers) {
    for (const mod of server.mods) {
      const modId = mod.modId.trim();
      if (!modId) continue;
      let entry = byId.get(modId);
      if (!entry) {
        entry = { modId, nameEn: null, nameZh: null, description: null };
        byId.set(modId, entry);
      }
      entry.nameEn ??= nonempty(mod.nameEn);
      entry.nameZh ??= nonempty(mod.nameZh);
      entry.description ??= nonempty(mod.description);
    }
  }
  return [...byId.values()];
}

export function mergeModLocales(
  en: ModLocaleCatalog,
  zh: ModLocaleCatalog,
  catalog: PublishedCatalogLike,
): MergeModLocalesResult {
  if (!isRecord(en) || !isRecord(en.modNames) || !isRecord(en.modDescriptions)) {
    throw new Error("Invalid en locale catalog: expected modNames and modDescriptions objects");
  }
  if (!isRecord(zh) || !isRecord(zh.modNames) || !isRecord(zh.modDescriptions)) {
    throw new Error("Invalid zh-CN locale catalog: expected modNames and modDescriptions objects");
  }

  const mods = collectCatalogMods(catalog);

  const nextEnNames: Record<string, string> = { ...en.modNames };
  const nextEnDescriptions: Record<string, string> = { ...en.modDescriptions };
  let enChanged = false;
  for (const mod of mods) {
    if (mod.nameEn && nextEnNames[mod.modId] !== mod.nameEn) {
      nextEnNames[mod.modId] = mod.nameEn;
      enChanged = true;
    }
    if (mod.description && nextEnDescriptions[mod.modId] !== mod.description) {
      nextEnDescriptions[mod.modId] = mod.description;
      enChanged = true;
    }
  }

  const nextZhNames: Record<string, string> = { ...zh.modNames };
  let zhChanged = false;
  for (const mod of mods) {
    if (!mod.nameZh) continue;
    if (!emptyOrMissing(nextZhNames[mod.modId])) continue;
    nextZhNames[mod.modId] = mod.nameZh;
    zhChanged = true;
  }

  return {
    en: { modNames: nextEnNames, modDescriptions: nextEnDescriptions },
    zh: { modNames: nextZhNames, modDescriptions: { ...zh.modDescriptions } },
    changed: { en: enChanged, zh: zhChanged },
  };
}

type CatalogSource =
  | { type: "file"; file: string }
  | { type: "r2"; url: string; apiToken: string };

function catalogSource(): CatalogSource {
  const fileOverride = process.env.LOCALE_IMPORT_CATALOG_FILE;
  if (fileOverride) {
    return { type: "file", file: path.resolve(fileOverride) };
  }

  const accountId = process.env.CLOUDFLARE_ACCOUNT_ID ?? "";
  const apiToken = process.env.CLOUDFLARE_API_TOKEN ?? "";
  if (!accountId || !apiToken) {
    throw new Error(
      "Missing CLOUDFLARE_ACCOUNT_ID or CLOUDFLARE_API_TOKEN (or set LOCALE_IMPORT_CATALOG_FILE for a local run)",
    );
  }
  const bucket = process.env.R2_BUCKET || DEFAULT_BUCKET;
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/r2/buckets/${encodeURIComponent(bucket)}/objects/${encodeURIComponent(CATALOG_OBJECT_KEY)}`;
  return { type: "r2", url, apiToken };
}

async function loadCatalog(): Promise<PublishedCatalogLike> {
  const source = catalogSource();
  let text: string;
  if (source.type === "file") {
    text = await fs.readFile(source.file, "utf8");
  } else {
    const resp = await fetch(source.url, {
      headers: { authorization: `Bearer ${source.apiToken}` },
    });
    if (!resp.ok) {
      throw new Error(
        `Failed to read ${CATALOG_OBJECT_KEY} from R2: HTTP ${resp.status} ${await resp.text()}`,
      );
    }
    text = await resp.text();
  }

  let catalog: unknown;
  try {
    catalog = JSON.parse(text);
  } catch (err) {
    throw new Error(
      `Failed to parse published catalog JSON: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  const parsedResult = PublishedCatalogSchema.safeParse(catalog);
  if (!parsedResult.success) {
    throw new Error(`Invalid published catalog JSON: ${parsedResult.error.message}`);
  }
  return parsedResult.data;
}

async function readLocaleFile(filePath: string): Promise<ModLocaleCatalog> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (err) {
    throw new Error(
      `Failed to read ${filePath}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  if (
    !isRecord(parsed) ||
    !isRecord(parsed.modNames) ||
    !isRecord(parsed.modDescriptions) ||
    !Object.values(parsed.modNames).every((value) => typeof value === "string") ||
    !Object.values(parsed.modDescriptions).every((value) => typeof value === "string")
  ) {
    throw new Error(
      `Invalid locale catalog ${filePath}: expected string modNames and modDescriptions`,
    );
  }
  return {
    modNames: parsed.modNames as Record<string, string>,
    modDescriptions: parsed.modDescriptions as Record<string, string>,
  };
}

async function main(): Promise<void> {
  const catalog = await loadCatalog();
  const en = await readLocaleFile(LOCALE_PATHS.en);
  const zh = await readLocaleFile(LOCALE_PATHS.zh);
  const result = mergeModLocales(en, zh, catalog);

  const changed: string[] = [];
  if (result.changed.en) {
    await fs.writeFile(LOCALE_PATHS.en, serializeLocaleJson(result.en), "utf8");
    changed.push(path.relative(ROOT, LOCALE_PATHS.en).split(path.sep).join("/"));
  }
  if (result.changed.zh) {
    await fs.writeFile(LOCALE_PATHS.zh, serializeLocaleJson(result.zh), "utf8");
    changed.push(path.relative(ROOT, LOCALE_PATHS.zh).split(path.sep).join("/"));
  }

  if (changed.length === 0) {
    console.log("[ok] No locale changes from published catalog");
    return;
  }
  console.log(`[ok] Updated locale files:\n${changed.join("\n")}`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err: unknown) => {
    console.error(err);
    process.exit(1);
  });
}
