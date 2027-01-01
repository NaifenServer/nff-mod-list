# AGENTS.md

`nff-mod-list` is a bilingual (`en` base, `zh-CN` localization) Minecraft multi-server mod directory built with strict TypeScript, Zod v4, Svelte 5 runes, Tailwind CSS v4 + vendored shadcn-svelte primitives, and Cloudflare Workers Free + R2.

## 1. Rules

1. Read the owning doc in §2 before changing architecture, schemas, UI, or domain behavior, and update it in the same change.
2. Add or update focused Vitest tests under `tests/` before behavior changes; keep `data/*.jsonc` valid against `tests/domain/config.test.ts`.
3. In Svelte 5, use `$state`, `$derived`, `$effect`, `$props`, keyed `{#each}`, and modern event attributes (`onclick`).
4. Keep Markdown paragraphs on a single line (`biome.json` enforces `proseWrap: "never"`).

## 2. Documentation Map

One owner per fact. Reference `path §section` instead of copying.

| Document | Owns | Consult / write when |
| --- | --- | --- |
| `AGENTS.md` | Agent rules, doc map, non-obvious invariants, verification & deploy safety | Always; boundary or workflow changes |
| `GLOSSARY.md` | Canonical domain terms (`Server`, `Hybrid Server`, `Mod`, `Plugin`, `Mod Override`, `Locale Catalog`, etc.) | Naming anything domain-facing or UI-visible |
| `DESIGN.md` | Visual design tokens, layout, motion, tooltip/copy guardrails | Changing any UI style, layout, motion, or copy |
| `docs/adr/ADR-NNNN-*.md` | Immutable architecture decisions (supersede rather than rewrite) | Understanding or changing accepted decisions |
| `docs/spec/SPEC-NNNN-*.md` | Product requirements, R2 key layout, schema/UI contracts | Scoping or verifying a feature |
| `docs/research/*.md` | External API (Modrinth, CurseForge, MCIM) and Windows exporter research | Checking upstream API or JAR constraints |
| `docs/tix/*` | Task maps and historical investigation logs | Reviewing prior task breakdowns |

## 3. Non-Obvious Boundaries

- `src/domain` and `src/worker` stay framework-free and never import Svelte (enforced by Biome).
- `src/worker` runtime imports never reach `src/i18n/**`, Locale Catalog JSON, or `src/domain/localize/**` (enforced by Biome for Worker and Worker-shared domain modules, plus a runtime import-graph test under `tests/build/`).
- `src/ui/shadcn` holds vendored primitives only, split into `components/` (`.svelte`) and `lib/` (TS exports and `*Variants.ts`).
- `data/servers.jsonc` and `data/overrides.jsonc` never hold display names or descriptions; those live in `src/i18n/locales/<locale>/{ui,servers,mods}.json`.
- `tests/i18n/` runs against synthetic fixtures (`tests/setup/i18nLocales.ts`), not live locale files.

## 4. Core Invariants

- Validate all payloads, R2 caches, and `data/*.jsonc` configs with Zod v4. Keep `PublishedCatalog` `schemaVersion: 1` backward-compatible unless an ADR supersedes it.
- Static `ui.json` keys and `{placeholders}` require strict `en`/`zh-CN` parity; dynamic `servers.json`/`mods.json` entries may lag in `zh-CN` during Crowdin sync (`SPEC-0001` §3.4, `ADR-0007`).
- Enrichment overrides always win (`Mod Override > Modrinth > JAR manifest hints > 未知端侧`), and single-file Hybrid inventories with per-item `kind` tags beat legacy split snapshots (`ADR-0002`, `ADR-0006`).

## 5. Verification & Production Safety

- Use `pnpm` (Node 26); see `package.json` for all scripts. Run `pnpm check` for static gates or `pnpm verify` when code, scripts, or build configs change.
- `actionlint` must be on `PATH`; a missing binary fails `pnpm check` and git hooks instead of skipping.
- `pnpm dev` seeds gitignored `public/catalog.example.json` before Vite and serves it at `/catalog.json` in dev/preview; `pnpm preview --worker` builds and runs local Wrangler with seeded R2 catalog. Worker route, R2 cache, or enrichment changes still require `tests/worker/index.test.ts` and/or `wrangler dev`.
- Keep the initial SPA chunk under Vite's 500 kB minified limit by lazy-loading heavy surfaces from `src/ui/components/App.svelte`, prefetched on idle and intent via `src/ui/shared/lazyPrefetch.ts`.
- Production Worker deploys run via Cloudflare Git-connected Workers Builds; never run `wrangler deploy` locally, and declare every Worker setting in `wrangler.jsonc` so deploys do not wipe dashboard-only keys.
- R2 `config/` (`data/*.jsonc`) and `index/zh-mcmod/` are CI-published; never write production R2 config or index objects locally.
