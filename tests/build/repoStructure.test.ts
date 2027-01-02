/**
 * Enforces repository layout, naming conventions, and doc anti-bloat budgets.
 *
 * AGENTS: Do NOT silently expand allowlists or bump doc budgets in this file to make CI pass.
 * If a genuinely new top-level feature or doc change requires relaxing a limit, stop and ask
 * the user to approve the change first.
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative, resolve, sep } from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");

const ALLOWED_SRC_ENTRIES = new Set([
  "App.svelte",
  "main.ts",
  "vite-env.d.ts",
  "domain",
  "i18n",
  "state",
  "styles",
  "ui",
  "worker",
]);

const ALLOWED_UI_DIRS = new Set([
  "command-palette",
  "companion",
  "components",
  "enhancements",
  "fonts",
  "icons",
  "settings",
  "shadcn",
  "shared",
  "views",
]);

const KEBAB_DIR_RE = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PASCAL_SVELTE_RE = /^[A-Z][A-Za-z0-9]*\.svelte$/;

const MAX_AGENTS_LINES = 65;
const MAX_DESIGN_PROSE_CHARS = 11_000;
const MAX_DESIGN_LINE_CHARS = 600;

const ASK_USER_NOTE =
  "Do not relax this limit or expand the allowlist silently; if the codebase genuinely needs a new folder or higher cap, stop and ask the user first.";

function walk(dir: string): { files: string[]; dirs: string[] } {
  const files: string[] = [];
  const dirs: string[] = [];
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    const full = join(dir, entry.name);
    if (entry.isDirectory()) {
      dirs.push(full);
      const nested = walk(full);
      files.push(...nested.files);
      dirs.push(...nested.dirs);
    } else if (entry.isFile()) {
      files.push(full);
    }
  }
  return { files, dirs };
}

function toRepoPath(absPath: string): string {
  return relative(REPO_ROOT, absPath).split(sep).join("/");
}

describe("repository structure, naming, and doc hygiene", () => {
  const srcTree = walk(join(REPO_ROOT, "src"));
  const testsTree = walk(join(REPO_ROOT, "tests"));

  it("keeps top-level src/ and src/ui/ entries within the documented layout", () => {
    const srcEntries = readdirSync(join(REPO_ROOT, "src"));
    const unexpectedSrc = srcEntries.filter((name) => !ALLOWED_SRC_ENTRIES.has(name));
    expect(
      unexpectedSrc,
      `Unexpected entries in src/: ${unexpectedSrc.join(", ")}. Place files in an existing layer (${[...ALLOWED_SRC_ENTRIES].join(", ")}). ${ASK_USER_NOTE}`,
    ).toEqual([]);

    const uiEntries = readdirSync(join(REPO_ROOT, "src", "ui"));
    const unexpectedUi = uiEntries.filter((name) => !ALLOWED_UI_DIRS.has(name));
    expect(
      unexpectedUi,
      `Unexpected entries in src/ui/: ${unexpectedUi.join(", ")}. Colocate feature code inside an existing src/ui/ folder (${[...ALLOWED_UI_DIRS].join(", ")}). ${ASK_USER_NOTE}`,
    ).toEqual([]);
  });

  it("uses kebab-case directories under src/ and tests/ (except locale tags)", () => {
    const badDirs: string[] = [];
    for (const dir of [...srcTree.dirs, ...testsTree.dirs]) {
      const rel = toRepoPath(dir);
      if (rel.startsWith("src/i18n/locales/")) continue;
      const name = rel.split("/").pop() ?? "";
      if (!KEBAB_DIR_RE.test(name)) badDirs.push(rel);
    }
    expect(badDirs, "Use kebab-case for directories under src/ and tests/.").toEqual([]);
  });

  it("uses PascalCase for non-shadcn Svelte components", () => {
    const badSvelte = srcTree.files
      .map(toRepoPath)
      .filter((rel) => rel.endsWith(".svelte") && !rel.startsWith("src/ui/shadcn/"))
      .filter((rel) => !PASCAL_SVELTE_RE.test(rel.split("/").pop() ?? ""));
    expect(badSvelte, "Rename non-shadcn .svelte files to PascalCase.").toEqual([]);
  });

  it("keeps src/state/ strictly for Svelte 5 rune stores (*.svelte.ts)", () => {
    const nonStoreFiles = readdirSync(join(REPO_ROOT, "src", "state")).filter(
      (name) => !name.endsWith(".svelte.ts"),
    );
    expect(
      nonStoreFiles,
      "Move non-reactive helpers out of src/state/ into src/ui/shared/ or src/domain/.",
    ).toEqual([]);
  });

  it("avoids sibling foo.ts + foo/ pairs under src/", () => {
    const dirSet = new Set(srcTree.dirs.map(toRepoPath));
    const collisions = srcTree.files
      .map(toRepoPath)
      .filter((rel) => rel.endsWith(".ts") && dirSet.has(rel.slice(0, -3)));
    expect(
      collisions,
      "Avoid sibling file.ts and file/ directory pairs; use file/index.ts instead.",
    ).toEqual([]);
  });

  it("avoids single-file directories under src/ui/", () => {
    const singleFileDirs: string[] = [];
    for (const dir of srcTree.dirs) {
      const rel = toRepoPath(dir);
      if (!rel.startsWith("src/ui/") || rel.startsWith("src/ui/shadcn/")) continue;
      const entries = readdirSync(dir);
      if (entries.length === 1 && statSync(join(dir, entries[0])).isFile()) {
        singleFileDirs.push(rel);
      }
    }
    expect(
      singleFileDirs,
      "Flatten single-file directories under src/ui/ into src/ui/shared/ or their owning feature.",
    ).toEqual([]);
  });

  it("keeps src/ui/components/ for components reused by at least 2 files", () => {
    const sourceTexts = srcTree.files
      .filter((file) => file.endsWith(".ts") || file.endsWith(".svelte"))
      .map((file) => ({ rel: toRepoPath(file), text: readFileSync(file, "utf8") }));

    const singleUse: string[] = [];
    for (const name of readdirSync(join(REPO_ROOT, "src", "ui", "components"))) {
      if (!name.endsWith(".svelte")) continue;
      const selfRel = `src/ui/components/${name}`;
      const callers = sourceTexts.filter(
        ({ rel, text }) => rel !== selfRel && text.includes(name),
      );
      if (callers.length < 2) singleUse.push(selfRel);
    }
    expect(
      singleUse,
      "Move single-caller components out of src/ui/components/ into their owning view or feature folder.",
    ).toEqual([]);
  });

  it("keeps AGENTS.md and DESIGN.md within anti-bloat budgets", () => {
    const agentsLines = readFileSync(join(REPO_ROOT, "AGENTS.md"), "utf8").split(/\r?\n/);
    expect(
      agentsLines.length,
      `AGENTS.md has ${agentsLines.length} lines (max ${MAX_AGENTS_LINES}). Keep rules terse and link to docs/spec/ for details. ${ASK_USER_NOTE}`,
    ).toBeLessThanOrEqual(MAX_AGENTS_LINES);

    const designRaw = readFileSync(join(REPO_ROOT, "DESIGN.md"), "utf8");
    const designNoFrontmatter = designRaw.replace(/^---\r?\n[\s\S]*?\r?\n---\r?\n?/, "");
    const designProse = designNoFrontmatter.replace(/```yaml\r?\n[\s\S]*?```/g, "");
    expect(
      designProse.trim().length,
      `DESIGN.md prose is ${designProse.trim().length} chars (max ${MAX_DESIGN_PROSE_CHARS}). Keep DESIGN.md to tokens and visual rules; move DOM/breakpoint details to docs/spec/. ${ASK_USER_NOTE}`,
    ).toBeLessThanOrEqual(MAX_DESIGN_PROSE_CHARS);

    const longDesignLines = designProse
      .split(/\r?\n/)
      .map((line, idx) => ({ line: idx + 1, len: line.length }))
      .filter((item) => item.len > MAX_DESIGN_LINE_CHARS);
    expect(
      longDesignLines,
      `DESIGN.md has prose lines over ${MAX_DESIGN_LINE_CHARS} chars; trim implementation details or move them to docs/spec/. ${ASK_USER_NOTE}`,
    ).toEqual([]);
  });

  it("keeps all @path references in DESIGN.md valid", () => {
    const missing: string[] = [];
    const text = readFileSync(join(REPO_ROOT, "DESIGN.md"), "utf8");
    for (const match of text.matchAll(/`@([A-Za-z0-9_./-]+)`/g)) {
      if (!/[./]/.test(match[1])) continue;
      const refPath = match[1].replace(/\/$/, "");
      if (!existsSync(join(REPO_ROOT, refPath))) {
        missing.push(`DESIGN.md: @${match[1]}`);
      }
    }
    expect(missing, "Fix broken @path references in DESIGN.md.").toEqual([]);
  });
});
