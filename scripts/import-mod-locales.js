import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { PublishedCatalogSchema } from "../src/domain/catalogSchema.ts";

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const CATALOG_OBJECT_KEY = "published/catalog.json";
const DEFAULT_BUCKET = "nff-mod-list";
const LOCALE_PATHS = {
  en: path.join(ROOT, "src/i18n/locales/en/mods.json"),
  zh: path.join(ROOT, "src/i18n/locales/zh-CN/mods.json"),
};

function isRecord(value) {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function nonempty(value) {
  return typeof value === "string" && value.trim() !== "" ? value : null;
}

function emptyOrMissing(value) {
  return typeof value !== "string" || value.trim() === "";
}

export function serializeLocaleJson(value) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function collectCatalogMods(catalog) {
  const byId = new Map();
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

export function mergeModLocales(en, zh, catalog) {
  if (!isRecord(en) || !isRecord(en.modNames) || !isRecord(en.modDescriptions)) {
    throw new Error("Invalid en locale catalog: expected modNames and modDescriptions objects");
  }
  if (!isRecord(zh) || !isRecord(zh.modNames) || !isRecord(zh.modDescriptions)) {
    throw new Error("Invalid zh-CN locale catalog: expected modNames and modDescriptions objects");
  }

  const mods = collectCatalogMods(catalog);

  const nextEnNames = { ...en.modNames };
  const nextEnDescriptions = { ...en.modDescriptions };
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

  const nextZhNames = { ...zh.modNames };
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

function catalogSource() {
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

async function loadCatalog() {
  const source = catalogSource();
  let text;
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

  let catalog;
  try {
    catalog = JSON.parse(text);
  } catch (err) {
    throw new Error(
      `Failed to parse published catalog JSON: ${err instanceof Error ? err.message : err}`,
    );
  }
  const parsedResult = PublishedCatalogSchema.safeParse(catalog);
  if (!parsedResult.success) {
    throw new Error(`Invalid published catalog JSON: ${parsedResult.error.message}`);
  }
  return parsedResult.data;
}

async function readLocaleFile(filePath) {
  let parsed;
  try {
    parsed = JSON.parse(await fs.readFile(filePath, "utf8"));
  } catch (err) {
    throw new Error(`Failed to read ${filePath}: ${err instanceof Error ? err.message : err}`);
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
  return parsed;
}

async function main() {
  const catalog = await loadCatalog();
  const en = await readLocaleFile(LOCALE_PATHS.en);
  const zh = await readLocaleFile(LOCALE_PATHS.zh);
  const result = mergeModLocales(en, zh, catalog);

  const changed = [];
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
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
