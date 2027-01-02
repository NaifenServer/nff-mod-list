# AGENTS.md

`nff-mod-list` is a bilingual (`en` base, `zh-CN` localization) Minecraft multi-server mod directory built with strict TypeScript, Zod v4, Svelte 5 runes, Tailwind CSS v4 + vendored shadcn-svelte primitives, and Cloudflare Workers Free + R2.

## 1. Rules

1. Read the owning doc in §2 before changing architecture, schemas, UI, or domain behavior. For UI changes, read `DESIGN.md` and follow its tokens and Do's and Don'ts.
2. Only edit `DESIGN.md` when changing design tokens, global visual/a11y rules, or adding a registered View. Never add per-component DOM internals, CSS selectors, or breakpoint minutiae to `DESIGN.md`; put those in `docs/spec/SPEC-*.md` or code comments.
3. Add or update focused Vitest tests under `tests/` before behavior changes; keep `data/*.jsonc` valid against `tests/domain/config.test.ts`.
4. In Svelte 5, use `$state`, `$derived`, `$effect`, `$props`, keyed `{#each}`, and modern event attributes (`onclick`).
5. Keep Markdown paragraphs on a single line (`biome.json` enforces `proseWrap: "never"`).

## 2. Documentation Map

One owner per fact. Reference `path §section` instead of copying.

| Document | Owns | Consult / write when |
| --- | --- | --- |
| `AGENTS.md` | Agent rules, doc map, layout & boundary invariants, deploy safety | Always; boundary or workflow changes |
| `GLOSSARY.md` | Canonical domain terms (`Server`, `Hybrid Server`, `Mod`, `Plugin`, `View`, etc.) | Naming anything domain-facing or UI-visible |
| `DESIGN.md` | Visual identity, design tokens, and UI Do's and Don'ts (`@google/design.md`) | Changing visual tokens, global UI rules, or Views |
| `docs/adr/ADR-NNNN-*.md` | Immutable architecture decisions (supersede rather than rewrite) | Understanding or changing accepted decisions |
| `docs/spec/SPEC-NNNN-*.md` | Product requirements, R2 key layout, schema/UI contracts | Scoping or verifying a feature |
| `docs/research/*.md` | External API (Modrinth, CurseForge, MCIM), font, and exporter research | Checking upstream API or font constraints |

## 3. File Placement & Boundaries (enforced by Biome & `tests/build/`)

- Keep directories `kebab-case` and non-shadcn `.svelte` files `PascalCase`; avoid single-file folders under `src/ui/` and sibling `foo.ts` + `foo/` pairs.
- Colocate view/feature `.svelte`, `.ts`, and `.css` files under `src/ui/views/{list,table,minecraft,filter}/`, `src/ui/command-palette/`, `src/ui/companion/`, or `src/ui/settings/`. Put a component in `src/ui/components/` only when 2+ files reuse it.
- Keep `src/state/` strictly for Svelte 5 rune stores (`*.svelte.ts`); put non-reactive browser helpers in `src/ui/shared/`.
- `src/domain` and `src/worker` never import Svelte; `src/worker` and `src/domain/shared/**` runtime imports never reach `src/i18n/**` or Locale Catalog JSON (`tests/build/workerImportGraph.test.ts`).
- `src/ui/shadcn` holds vendored primitives only, split into `components/` (`.svelte`) and `lib/` (TS exports and `*Variants.ts`).
- `data/servers.jsonc` and `data/overrides.jsonc` never hold display names or descriptions; those live in `src/i18n/locales/<locale>/{ui,servers,mods}.json`.
- `tests/i18n/` runs against synthetic fixtures (`tests/setup/i18nLocales.ts`), not live locale files.
- Never silently relax allowlists or doc budgets in `tests/build/repoStructure.test.ts`; if the codebase genuinely needs a new top-level folder or higher cap, ask the user before editing the test.

## 4. Core Invariants

- Validate all payloads, R2 caches, and `data/*.jsonc` configs with Zod v4. Keep `PublishedCatalog` `schemaVersion: 1` backward-compatible unless an ADR supersedes it.
- Static `ui.json` keys and `{placeholders}` require strict `en`/`zh-CN` parity; dynamic `servers.json`/`mods.json` entries may lag in `zh-CN` during Crowdin sync (`SPEC-0001` §3.4, `ADR-0007`).
- Enrichment overrides always win (`Mod Override > Modrinth > JAR manifest hints > 未知端侧`), and single-file Hybrid inventories with per-item `kind` tags beat legacy split snapshots (`ADR-0002`, `ADR-0006`).

## 5. Verification & Production Safety

- Use `pnpm` (Node 26); see `package.json` for scripts. Run `pnpm check` for static gates or `pnpm verify` when code, scripts, or build configs change.
- `actionlint` must be on `PATH`; a missing binary fails `pnpm check` and git hooks instead of skipping.
- `pnpm dev` seeds gitignored `public/catalog.example.json` before Vite and serves it at `/catalog.json`; `pnpm preview --worker` builds and runs local Wrangler with seeded R2. Worker route, R2 cache, or enrichment changes require `tests/worker/index.test.ts` and/or `wrangler dev`.
- Keep the initial SPA chunk under Vite's 500 kB minified limit by lazy-loading heavy surfaces from `src/App.svelte`, prefetched on idle and intent via `src/ui/shared/lazyPrefetch.ts`.
- Production Worker deploys run via Cloudflare Git-connected Workers Builds; never run `wrangler deploy` locally, and declare every Worker setting in `wrangler.jsonc`.
- R2 `config/` (`data/*.jsonc`) and `index/zh-mcmod/` are CI-published; never write production R2 config or index objects locally.
