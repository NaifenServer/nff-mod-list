# AGENTS.md - AI Agent Guidelines for nff-mod-list

`nff-mod-list` is a bilingual (`en` base with `zh-CN` localization) Minecraft multi-server mod directory built with strict TypeScript and Zod v4 domain/Worker modules, a Svelte 5 runes UI shell, Tailwind CSS v4 with vendored shadcn-svelte primitives, and Cloudflare Workers Free + R2.

---

## 1. AI Agent Guidelines

1. **Locate owner and callers**: Identify the owning subsystem, public entry points, existing callers, and current contract before modifying code.
2. **Read progressive-disclosure docs**: Inspect the owning document from §2 and relevant ADRs/specs before changing architecture, schemas, or domain behavior.
3. **Test behavior at public seams**: Add or update focused Vitest tests under `tests/` before implementation for behavior changes; keep `data/*.jsonc` valid against `tests/domain/config.test.ts`.
4. **Implement smallest vertical slice**: Keep changes narrow and end-to-end. In Svelte 5, use `$state`, `$derived`, `$effect`, `$props`, keyed `{#each}`, and modern event attributes (`onclick`) according to their semantics.
5. **Verify changed surface**: Run the narrowest relevant check, then `pnpm check` (or `pnpm verify` when code, scripts, or build configs change). Smoke UI or Worker routes for non-trivial behavior.
6. **Update the owning document**: Architectural, schema, scope, and behavior changes require same-change documentation updates. Report changed files and exercised verification only.

---

## 2. Documentation Map — Where to Look, Where to Write

Each document has one job. Read the owner; reference it instead of copying it.

| Document | Owns | Consult / write it when |
| --- | --- | --- |
| `AGENTS.md` (this file) | Universal agent rules, documentation map, subsystem map, core invariants, build/test/deploy commands | Always; any command, path, boundary, or workflow change |
| `GLOSSARY.md` | Canonical domain terminology (`Server`, `Hybrid Server`, `Host`, `Mod`, `Plugin`, `Raw Inventory`, `Enrichment`, `Published Catalog`, `Mod Override`, `Locale Catalog`, `Community Index`, `Companion`) | Naming anything domain-facing or UI-visible |
| `DESIGN.md` | Locked UI/UX design system: tokens, dark mode, typography, layout shell, tooltip/toggletip/toast policy, copy discipline, touch/motion/a11y baseline | Changing any visual style, tooltip, copy convention, motion, or layout |
| `docs/adr/ADR-NNNN-*.md` | Decision history: context, alternatives, consequences. Immutable once accepted; supersede rather than rewrite | Learning why a design is the way it is, or changing an accepted decision |
| `docs/spec/SPEC-NNNN-*.md` | Product requirements, R2 key layout, and schema/UI contracts | Scoping or verifying a feature |
| `docs/research/*.md` | External API behavior and Windows host exporter research | Checking Modrinth, CurseForge, MCIM, or JAR constraints |
| `docs/tix/*` | Task maps and historical investigation issue logs | Reviewing prior task breakdowns |

Rules:

- **One owner per fact.** Reference `path §section` instead of restating another document's facts.
- **Write to the owner**: new decisions get new ADRs; new domain terms go in `GLOSSARY.md`; new commands go in §5 here.
- **This file stays universal.** Task-specific exploration belongs in `docs/tix/` or `docs/spec/`.
- **Markdown style**: one paragraph is one line; `pnpm lint` (Biome Markdown) enforces this.

---

## 3. Subsystem Map

- `src/domain`: Framework-free TypeScript modules, one cohesive concern per file: locale/side primitives (`locale.ts`, `side.ts`), runtime data contracts (`catalogSchema.ts`, `workerSchema.ts`, `userSettings.ts`), category/ordering constants (`categories.ts`, `ordering.ts`), UI appearance/view types (`appearance.ts`), structured query parsing/evaluation under `query/` (`types.ts`, `aliases.ts`, `sections.ts`, `lexer.ts`, `filterParser.ts`, `sortParser.ts`, `analyze.ts`, `diagnostics.ts`, `apply.ts`, `match.ts`, `serverTargets.ts`), catalog composition/filtering/cross-server/export (`jsonc.ts`, `serverConfig.ts`, `collator.ts`, `searchCandidates.ts`, `searchFallbacks.ts`, `indexBucket.ts`, `modText.ts`, `links.ts`, `catalogBuild.ts`, `modFilter.ts`, `crossServer.ts`, `exportFormat.ts`), and locale-aware display resolution under `localize/` (`support.ts`, `names.ts`, `descriptions.ts`).
- `src/i18n`: Framework-free localization modules composing per-locale catalogs under `src/i18n/locales/<locale>/` (`en` and `zh-CN`, each with `ui.json`, `servers.json`, and `mods.json`): locale-catalog schemas (`schema.ts`), locale detection/storage key (`locale.ts`), UI message lookup/interpolation/domain translators (`messages.ts`), dynamic server/mod text lookup (`dynamic.ts`), and sync-time formatting (`format.ts`).
- `src/worker`: Cloudflare Worker entry/router (`index.ts` exported as Wrangler default handler) over route handlers in `routes/` (`catalog.ts`, `sync.ts`, `rebuild.ts`), HTTP/auth/URL helpers (`http.ts`), R2/mod-cache helpers (`r2Json.ts`, `modCache.ts`, `env.ts`, `chunk.ts`), upstream adapters in `adapters/` (`modrinth.ts`, `curseforge.ts`, `mcim.ts`), enrichment/sync orchestration (`enrichmentOrchestration.ts`, `syncOrchestration.ts`), and catalog rebuild/publish (`catalogRebuild.ts`).
- `src/state`: Svelte 5 runes modules managing catalog loading, filters, sorting, theme, view, locale, persisted user settings, DOM/document effects, toast lifecycle, and exports: `catalog.svelte.ts` orchestrates controllers in `storage.ts`, `theme.svelte.ts`, `view.svelte.ts`, `settings.svelte.ts`, `locale.svelte.ts`, `documentEffects.ts`, `toast.svelte.ts`, `filter.svelte.ts`, `catalogDerivations.svelte.ts`, and `exportActions.ts`.
- `src/ui/components`: Svelte-only shell and feature components. `App.svelte` is the lazy-loading shell (heavy settings, palette, companion, table, and filter views load on demand); generic components live at this root, with feature subfolders `commandPalette/`, `settings/` (including `ThemePreviewGraphic.svelte` and `ViewPreviewGraphic.svelte`), `companion/`, `table/`, and `filterView/` (including `FilterView.svelte` and `FilterQueryBar.svelte`) for feature-owned components.
- `src/ui/commandPalette`: TS/Svelte-runes command palette model, editor, and session controllers (`context.ts`, `controller.svelte.ts`, `dom.ts`, `draft.svelte.ts`, `editor.ts`, `keyboard.ts`, `keyHints.ts`, `labels.ts`, `model.ts`, `operations.ts`, `types.ts`, `variants.ts`, `view.ts`) consumed by `src/ui/components/commandPalette/`.
- `src/ui/query`: TS-only shared query grammar, cursor-local editing, cleanup, unit deletion, and syntax highlighting (`cleanup.ts`, `editContext.ts`, `grammar.ts`, `highlightErrors.ts`, `highlightSegments.ts`, `highlightTypes.ts`, `text.ts`, `unitDelete.ts`).
- `src/ui/companion`: TS-only pure CSS 3D Minecraft companion engine with root primitives (`box3d.ts`, `constants.ts`, `types.ts`, `state.svelte.ts`) and family subfolders: `animation/` (`compiler.ts`, `data.ts`, `types.ts`), `behavior/` (`context.ts`, `tables.ts`), `physics/` (`airModes.ts`, `anchor.ts`, `behavior.ts`, `climbModes.ts`, `drag.ts`, `dragModes.ts`, `groundModes.ts`, `positioning.ts`, `state.ts`, `step.ts`, `transitions.ts`), `pose/` (`blend.ts`, `emote.ts`, `prop.ts`, `target.ts`), `props/` (`art.ts`, `canvas.ts`, `elements.ts`, `particles.ts`, `rig.ts`, `textures.ts`), `rig/` (`dom.ts`, `geometry.ts`), and `skin/` (`canvas.ts`, `png.ts`, `presets.ts`, `storage.ts`, `uv.ts`, `assets/`).
- `src/ui/views`: TS-only view logic: Page View registry (`PAGE_VIEWS` / `ViewOption` in `registry.ts`) and `table/` helpers (`columns.ts`, `state.ts`, `filters.ts`, `expansion.ts`) consumed by the Svelte components in `src/ui/components/table/`.
- `src/ui/shadcn`: Vendored shadcn-svelte primitives segregated by file type: Svelte components under `components/` (`badge.svelte`, `button.svelte`, `checkbox.svelte`, `input.svelte`, `separator.svelte`, `switch.svelte`, `dialog/`, `select/`) and TS export/variant utilities under `lib/` (`utils.ts`, `*Variants.ts`, and one `lib/<primitive>.ts` entry per primitive).
- `src/ui/shared`: TS-only cross-feature utilities: shortcut labels (`shortcutLabels.ts`), platform detection (`platform.ts`), native Popover/tooltip helpers (`popover.ts`, `tooltip.ts`), mod display settings context (`modDisplaySettings.ts`), progressive fonts (`fontsPreload.ts`, `fontsSample.ts`), and brand icons (`brandIcon.ts`, `loaderIcons.ts`, `platformIcons.ts`).
- `src/main.ts`: Minimal browser entry mounting `src/ui/components/App.svelte` into `#app`; `index.html` links `/src/style.css`.
- `tests`: Mirrored Vitest test suite (`tests/domain/`, `tests/i18n/`, `tests/scripts/`, `tests/state/`, `tests/ui/commandPalette/`, `tests/ui/companion/`, `tests/ui/query/`, `tests/ui/shared/`, `tests/ui/views/`, `tests/worker/`), including live `data/*.jsonc` schema checks and synthetic-fixture locale behavior tests (`tests/fixtures/i18nCatalogs.ts`, mocked in `tests/setup/i18nLocales.ts`).
- `data`: Git-tracked JSONC optional server overrides (`servers.jsonc`, layered over auto-discovered R2 inventories, no display names) and human-authored mod overrides (`overrides.jsonc`, no display names/descriptions; owns links, icon, categories, and side).
- `scripts`: Community index builder/uploader (`sync-zh-mcmod-index.js`), locale text import/merge tooling (`import-mod-locales.js`, backing `pnpm locale:import`), local dev preview fixture seeder (`scripts/dev/seed-dev-catalog.ts`), and gitignored local catalog builder (`build-local-catalog.py`).
- `docs` and `.github`: ADRs, specs, research, tix, issue/PR templates, R2 publishing workflows, the CI workflow (`ci.yml`), Crowdin sync workflow, and the dispatch-only external mod text import workflow.

Exact repository structure is discoverable through `glob`/`find`; do not maintain a second file tree here.

---

## 4. Coding Standards & Architectural Boundaries

- **Framework-free core and Worker**: `src/domain` and `src/worker` stay framework-free and MUST never import `.svelte`, `svelte`, `svelte/*`, or `@lucide/svelte*` (enforced by Biome `noRestrictedImports` and `noImportCycles`).
- **Runtime data contracts**: All payloads, R2 caches, and `data/*.jsonc` configs are validated with Zod v4 in `src/domain/catalogSchema.ts`, `src/domain/workerSchema.ts`, `src/domain/userSettings.ts`, and `src/i18n/schema.ts`. Keep `PublishedCatalog` `schemaVersion: 1` backward-compatible unless an ADR supersedes it.
- **UI shell and styling**: `src/ui/shadcn` holds vendored shell primitives only, with Svelte components under `components/` and TS exports/variants under `lib/`; Tailwind CSS v4 tokens and CJK typography rules (`text-autospace`, `text-spacing-trim`) live in `src/style.css`.
- **Domain language and copy**: English (`en`) is the codebase base language with Crowdin-friendly per-locale catalogs at `src/i18n/locales/<locale>/{ui,servers,mods}.json` (`en`, `zh-CN`), browser auto-detection with `en` fallback, and canonical English domain keys/defaults; `en/ui.json` is the `MessageKey` source, static `ui.json` keys/`{placeholders}` parity between `en` and `zh-CN` is strict, and dynamic `servers.json`/`mods.json` entries may be missing in `zh-CN` during Crowdin lag; use canonical terms from `GLOSSARY.md`.
- **Locale catalog and display precedence**: Server/mod display names and mod descriptions live in locale catalogs, not `data/*.jsonc`. Client-side resolution lives in `src/domain/localize/names.ts`, `src/domain/localize/descriptions.ts`, and `src/domain/localize/support.ts` with fallback order owned by `docs/spec/SPEC-0001-nff-mod-list.md` §3.4; `PublishedCatalog` stays `schemaVersion: 1` with existing `ServerCatalog.name`, `ModItem.nameEn`/`nameZh`, and `ModItem.description` as fallback-only fields (`docs/adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md`).
- **Workers Free & host exporter split**: Host scanning runs in the external `mc-mod-metadata-exporter.exe` binary and sends bounded batches to `POST /api/sync` (`docs/adr/ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md`).
- **Layered R2 cache & side precedence**: Overrides always win over auto-enrichment (`Mod Override > Modrinth > JAR manifest hints > 未知端侧`), and editing `data/*.jsonc` triggers zero-API catalog rebuilds (`docs/adr/ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md`).
- **Hybrid Server composition**: One `raw/<inventoryId>.json` snapshot can carry per-item `kind` (`mod`/`plugin`) tags from one server folder and compose into one Hybrid Server; legacy split `-mods`/`-plugins` snapshots and explicit multi-source `data/servers.jsonc` overrides remain supported, with a tagged single-file inventory taking precedence (`docs/adr/ADR-0006-single-inventory-hybrid-server-composition.md`, `docs/spec/SPEC-0003-hybrid-server-support.md`).

---

## 5. Build, Test & Verification Commands

All package management, build, lint, and test commands MUST use `pnpm` (Node 26 runtime).

### Quality and tests

- `pnpm lint`: Read-only static check (`biome check .`, `dprint check --allow-no-files`, `actionlint`, `pnpm design:lint`). `actionlint` must be on `PATH`; a missing binary fails `pnpm lint` and git hooks instead of skipping. CI runs each local check in a separate job in `.github/workflows/ci.yml`: `lint`, `typecheck`, `dead`, `test`, and `build`, each on pull requests, pushes to `main`, and manual dispatch; the `lint` job downloads pinned `actionlint` 1.7.12 and adds it to `PATH` before `pnpm lint`.
- `pnpm design:lint`: Runs `designmd lint DESIGN.md` via the `designmd` binary from the Google `design.md` devDependency to validate `DESIGN.md`.
- `pnpm fix`: Auto-formats JS/TS/JSON/JSONC/CSS/HTML/Markdown/YAML via Biome and `.svelte` files via dprint.
- `pnpm typecheck`: Runs `tsc --noEmit` and `svelte-check --tsconfig ./tsconfig.json`.
- `pnpm dead`: Runs `knip --include dependencies,unlisted,files,binaries` to catch unused files and dependencies.
- `pnpm check`: Full static gate (`pnpm lint && pnpm typecheck && pnpm dead`).
- `pnpm test`: Runs Vitest suite (`tests/**/*.test.ts`, including live `data/*.jsonc` schema checks in `tests/domain/config.test.ts`).
- `pnpm build`: Builds production SPA bundle via `vite build`.
- `pnpm verify`: Full aggregate gate (`pnpm check && pnpm test && pnpm build`).
- `pnpm index:build` / `pnpm index:upload`: Builds (or builds and uploads to R2) the 16-shard HMCL `zh-mcmod` Community Index.
- `pnpm locale:import`: Runs `scripts/import-mod-locales.js` to refresh missing/changed `src/i18n/locales/en/mods.json` entries from published catalog values and prefill only missing `zh-CN` mod names without overwriting existing `zh-CN` entries; invoked by the dispatch-only import workflow and runnable locally to review its PR contents.
- Locale behavior verification: `pnpm test` (`tests/i18n/`, `tests/domain/`) runs `src/i18n/messages.ts`, `locale.ts`, and `dynamic.ts` against synthetic fixtures in `tests/fixtures/i18nCatalogs.ts` via `tests/setup/i18nLocales.ts`, covering detection, interpolation, lookup, and locale fallback without reading actual `src/i18n/locales/` files; `tests/scripts/` validates import merge behavior and `tests/domain/config.test.ts` validates live `data/*.jsonc`; run `pnpm biome check <changed-files>` for Markdown style when editing docs.
- `pnpm build` must keep the initial SPA chunk under Vite's 500 kB minified warning limit; heavy Settings modal, Command Palette, Companion overlay/state, Data Table View, and Filter View surfaces are dynamically loaded by `src/ui/components/App.svelte`.

### Local UI & Worker verification

- UI checks use `pnpm dev` (Vite dev server); `pnpm dev` seeds a deterministic fixture catalog into gitignored `public/catalog.json` before Vite starts.
- Worker route, R2 cache, or enrichment changes (`/catalog.json`, `/api/*`, `/health`) require Vitest worker tests (`tests/worker/index.test.ts`) and/or `wrangler dev`.

### Crowdin translation sync

- `crowdin.yml` maps each source file under `src/i18n/locales/en/` (`ui.json`, `servers.json`, `mods.json`) to the matching `src/i18n/locales/%locale%/<name>.json` translation path; `.github/workflows/crowdin.yml` uploads sources and existing translations, then opens/updates a PR from `l10n_main` into `main` on locale/config pushes, daily at 03:00 UTC, and on manual dispatch. Uploaded translations are not auto-approved.
- External mod text import is dispatch-only: the import workflow runs `pnpm locale:import`, refreshes missing/changed `en/mods.json` entries from published catalog values and prefills only missing `zh-CN` mod names without overwriting existing `zh-CN` entries, then opens a PR for review; there is no schedule (`docs/adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md`).
- Required repository Actions secrets: `CROWDIN_PROJECT_ID` and `CROWDIN_PERSONAL_TOKEN` for the Crowdin workflow, and `CLOUDFLARE_ACCOUNT_ID` and `CLOUDFLARE_API_TOKEN` for the import workflow; both workflows need no personal GitHub token beyond the built-in `GITHUB_TOKEN`.
- PR title, body, `i18n` label, base branch, and assignee are defined per workflow: `.github/workflows/crowdin.yml` and `.github/workflows/import-mod-locales.yml` each own their PR fields.

### Cloudflare deployment & publishing safety

- Production Worker deployment is controlled by Cloudflare Git-connected Workers Builds; never run `wrangler deploy` from a local shell. When a push changes Worker runtime code (`src/worker/`, `src/domain/`, or `wrangler.jsonc`), `.github/workflows/publish-config.yml` waits for that push's `Workers Builds` check to succeed before uploading `config/` and calling `/api/rebuild`, so new config never reaches an old Worker schema; data-only pushes skip the wait.
- Declare every deployable Worker setting in `wrangler.jsonc` first: Wrangler deploys replace undeclared settings, so dashboard-only keys silently disappear on the next deploy.
- R2 `config/` (`data/*.jsonc`) and `index/zh-mcmod/` are CI-published via `.github/workflows/publish-config.yml` and `.github/workflows/sync-zh-mcmod-index.yml`; never manually write production R2 config or index objects locally.

### Local workspace hygiene

- `temp/`, `public/catalog.json`, `scripts/build-local-catalog.py`, `.wrangler/`, and `.dev.vars*` are local-only and gitignored; never commit them.
