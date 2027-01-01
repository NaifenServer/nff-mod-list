import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { parseSync } from "oxc-parser";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WORKER_ENTRY = resolve(REPO_ROOT, "src/worker/index.ts");
const FORBIDDEN_ROOTS = ["src/i18n", "src/domain/localize"] as const;

function collectDynamicImportSpecifiers(node: unknown, specifiers: string[]): void {
  if (Array.isArray(node)) {
    for (const child of node) collectDynamicImportSpecifiers(child, specifiers);
    return;
  }
  if (typeof node !== "object" || node === null) return;
  const record = node as Record<string, unknown>;
  if (record.type === "ImportExpression") {
    const source = record.source as Record<string, unknown> | undefined;
    if (source?.type === "Literal" && typeof source.value === "string") {
      specifiers.push(source.value);
    } else if (
      source?.type === "TemplateLiteral" &&
      Array.isArray(source.expressions) &&
      source.expressions.length === 0
    ) {
      const quasis = source.quasis as Array<{ value?: { cooked?: string | null; raw?: string } }>;
      const value = quasis[0]?.value;
      if (typeof value?.cooked === "string") specifiers.push(value.cooked);
      else if (typeof value?.raw === "string") specifiers.push(value.raw);
    }
  }
  for (const [key, child] of Object.entries(record)) {
    if (key !== "parent") collectDynamicImportSpecifiers(child, specifiers);
  }
}

function extractRuntimeImportSpecifiers(source: string, filePath: string): string[] {
  const parsed = parseSync(filePath, source, {
    lang: filePath.endsWith(".tsx") ? "tsx" : "ts",
  });
  const specifiers: string[] = [];

  for (const declaration of parsed.module.staticImports) {
    const { entries } = declaration;
    if (entries.length === 0 || entries.some((entry) => !entry.isType)) {
      specifiers.push(declaration.moduleRequest.value);
    }
  }
  for (const declaration of parsed.module.staticExports) {
    const { entries } = declaration;
    if (entries.length > 0 && entries.every((entry) => entry.isType)) continue;
    const seen = new Set<string>();
    for (const entry of declaration.entries) {
      if (entry.moduleRequest === null || entry.isType) continue;
      const specifier = entry.moduleRequest.value;
      if (seen.has(specifier)) continue;
      seen.add(specifier);
      specifiers.push(specifier);
    }
  }
  collectDynamicImportSpecifiers(parsed.program, specifiers);
  return specifiers;
}

function resolveRelativeModule(fromFile: string, specifier: string): string | null {
  if (!specifier.startsWith(".")) return null;
  const raw = resolve(dirname(fromFile), specifier);
  const candidates = raw.endsWith(".js")
    ? [`${raw.slice(0, -3)}.ts`, `${raw.slice(0, -3)}.tsx`, raw]
    : [raw, `${raw}.ts`, `${raw}.tsx`, `${raw}.js`, resolve(raw, "index.ts")];
  return candidates.find((candidate) => existsSync(candidate)) ?? null;
}

function collectRuntimeImportGraph(entry: string): Set<string> {
  const visited = new Set<string>();
  const queue = [entry];

  while (queue.length > 0) {
    const file = queue.shift();
    if (!file || visited.has(file)) continue;
    visited.add(file);
    if (!/\.(?:ts|tsx|js|jsx)$/.test(file)) continue;

    const source = readFileSync(file, "utf8");
    for (const specifier of extractRuntimeImportSpecifiers(source, file)) {
      const resolved = resolveRelativeModule(file, specifier);
      if (resolved) queue.push(resolved);
    }
  }

  return visited;
}

function forbiddenLocalizationRoot(file: string): string | null {
  const repoPath = relative(REPO_ROOT, file).split(sep).join("/");
  for (const root of FORBIDDEN_ROOTS) {
    if (repoPath === root || repoPath.startsWith(`${root}/`)) return repoPath;
  }
  if (repoPath.endsWith(".json") && /(?:^|\/)locales\//.test(repoPath)) return repoPath;
  return null;
}

describe("Worker runtime import graph", () => {
  it("excludes type-only imports and re-exports when walking runtime edges", () => {
    const source = `import type { MessageKey } from "../../i18n/schema.js";
import { type Locale } from "../locale.js";
export type { ModLocaleCatalog } from "../../i18n/schema.js";
import { t } from "../../i18n/messages.js";
export { mergeServerCatalog } from "../domain/catalogBuild.js";
`;
    expect(
      extractRuntimeImportSpecifiers(source, resolve(REPO_ROOT, "src/worker/example.ts")),
    ).toEqual(["../../i18n/messages.js", "../domain/catalogBuild.js"]);
  });

  it("never transitively reaches frontend localization, Locale Catalogs, or Catalog Localization", () => {
    const graph = collectRuntimeImportGraph(WORKER_ENTRY);
    const files = [...graph].map((file) => relative(REPO_ROOT, file).split(sep).join("/"));

    expect(files).toContain("src/worker/catalogRebuild.ts");
    expect(files).toContain("src/domain/catalogBuild.ts");
    expect(files).toContain("src/domain/searchFallbacks.ts");

    const leaks = [...graph].map(forbiddenLocalizationRoot).filter((file) => file !== null);
    expect(leaks).toEqual([]);
  });
});
