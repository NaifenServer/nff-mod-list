import { existsSync, readFileSync } from "node:fs";
import { dirname, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import * as ts from "typescript";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WORKER_ENTRY = resolve(REPO_ROOT, "src/worker/index.ts");
const FORBIDDEN_ROOTS = ["src/i18n", "src/domain/localize"] as const;

function isTypeOnlyImport(node: ts.ImportDeclaration): boolean {
  const clause = node.importClause;
  if (!clause) return false;
  if (clause.isTypeOnly) return true;
  if (clause.name) return false;
  const bindings = clause.namedBindings;
  if (!bindings) return false;
  if (ts.isNamespaceImport(bindings)) return false;
  return bindings.elements.length > 0 && bindings.elements.every((element) => element.isTypeOnly);
}

function isTypeOnlyExport(node: ts.ExportDeclaration): boolean {
  if (node.isTypeOnly) return true;
  const clause = node.exportClause;
  return (
    clause !== undefined &&
    ts.isNamedExports(clause) &&
    clause.elements.length > 0 &&
    clause.elements.every((element) => element.isTypeOnly)
  );
}

function extractRuntimeImportSpecifiers(source: string, filePath: string): string[] {
  const sourceFile = ts.createSourceFile(
    filePath,
    source,
    ts.ScriptTarget.ESNext,
    true,
    filePath.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS,
  );
  const specifiers: string[] = [];

  const visit = (node: ts.Node): void => {
    if (ts.isImportDeclaration(node) && ts.isStringLiteral(node.moduleSpecifier)) {
      if (!isTypeOnlyImport(node)) specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isExportDeclaration(node) &&
      node.moduleSpecifier !== undefined &&
      ts.isStringLiteral(node.moduleSpecifier)
    ) {
      if (!isTypeOnlyExport(node)) specifiers.push(node.moduleSpecifier.text);
    } else if (
      ts.isCallExpression(node) &&
      node.expression.kind === ts.SyntaxKind.ImportKeyword &&
      node.arguments.length === 1 &&
      ts.isStringLiteralLike(node.arguments[0])
    ) {
      specifiers.push(node.arguments[0].text);
    }
    ts.forEachChild(node, visit);
  };

  visit(sourceFile);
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
