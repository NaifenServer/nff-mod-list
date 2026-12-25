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

- `src/domain`: Framework-free Zod v4 schemas (`schema.ts`), side resolution (`side.ts`), structured query parsing/evaluation (`query.ts`), catalog composition/filtering/export (`catalog.ts`), and locale-aware display resolution helpers (`localize.ts`: `getServerDisplayName`, `getModLocalizedName`, `getModDisplayNames`, `getModLocalizedDescription`, `getModDescriptionDisplay`, `hasModLocalizedZhName`).
- `src/i18n`: Framework-free localization module (`index.ts`) composing per-locale catalogs under `src/i18n/locales/<locale>/` (`en` and `zh-CN`, each with `ui.json`, `servers.json`, and `mods.json`).
- `src/worker`: Cloudflare Worker router (`index.ts`) and chunked R2/upstream enrichment (`enrichment.ts`).
- `src/state`: Svelte 5 runes catalog store (`catalog.svelte.ts`) managing active server, filters, sorting, theme, view, locale, persisted user settings, and exports.
- `src/ui/components`: Feature Svelte components (`Sidebar`, `CommandPalette`, `FilterView`, `FilterQueryBar`, `SettingsModal`, `ThemePreviewGraphic`, `ViewPreviewGraphic`, `ServerHeader`, `SortControls`, `HybridModList`, `ModVirtualList`, `ModRow`, `ModDescription`, `SideBadge`, `PlatformLinks`, `ExportMenu`, `ModIcon`).
- `src/ui/companion`: Pure CSS 3D Minecraft companion overlay (`CompanionOverlay.svelte`), settings tab section (`CompanionSettingsSection.svelte`), shared 3D box/shading helpers (`box3d.ts`), articulated rig builder (`rig.ts`), 3D voxel props (`props.ts`), Bedrock/Blockbench/Emotecraft JSON keyframe compiler (`animation.ts`), built-in PNG skins (`skins/`) with preset registry and PNG validator (`skin.ts`), shared types/constants/predicates (`types.ts`), context-aware behavior selection (`behavior.ts`), pose blending/emotes/prop state (`pose.ts`), physics/climbing/cling-resistance/drag domain state machine (`physics.ts`), and runtime asset store (`state.svelte.ts`).
- `src/ui/views`: Page View registry (`PAGE_VIEWS` / `ViewOption` mapping registered `PageView` ids to localized labels and descriptions in `registry.ts`) and full-page View implementations; `table/` holds the Data Table View components and TanStack table columns.
- `src/ui/shadcn`: Vendored shadcn-svelte shell primitives (`badge`, `button`, `checkbox`, `dialog`, `input`, `select`, `separator`, `switch`, `utils.ts`).
- `src/ui/shared`: Command palette model/builder (`commandPalette.ts`, re-exporting shared types from `commandPaletteTypes.ts`, cursor-local editor helpers from `commandPaletteEditor.ts`, and Query Variants ring detection/formatting from `commandPaletteVariants.ts`), query syntax highlighting (`queryHighlight.ts`), platform shortcut detection (`platform.ts`), native Popover tooltips/toggletips (`tooltip.ts`), mod display settings context (`modDisplaySettings.ts`), and gated remote font loading (`fonts.ts`).
- `tests`: Mirrored Vitest test suite (`tests/domain/`, `tests/i18n/`, `tests/scripts/`, `tests/state/`, `tests/ui/companion/`, `tests/ui/shared/`, `tests/worker/`), including live `data/*.jsonc` schema checks and synthetic-fixture locale behavior tests (`tests/fixtures/i18nCatalogs.ts`, mocked in `tests/setup/i18nLocales.ts`).
- `data`: Git-tracked JSONC optional server overrides (`servers.jsonc`, layered over auto-discovered R2 inventories, no display names) and human-authored mod overrides (`overrides.jsonc`, no display names/descriptions; owns links, icon, categories, and side).
- `scripts`: Community index builder/uploader (`sync-zh-mcmod-index.js`), locale text import/merge tooling (`import-mod-locales.js`, backing `pnpm locale:import`), local dev preview fixture seeder (`scripts/dev/seed-dev-catalog.ts`), and gitignored local catalog builder (`build-local-catalog.py`).
- `docs` and `.github`: ADRs, specs, research, tix, issue/PR templates, R2 publishing workflows, the CI workflow (`ci.yml`), Crowdin sync workflow, and the dispatch-only external mod text import workflow.

Exact repository structure is discoverable through `glob`/`find`; do not maintain a second file tree here.

---

## 4. Coding Standards & Architectural Boundaries

- **Framework-free core and Worker**: `src/domain` and `src/worker` stay framework-free and MUST never import `.svelte`, `svelte`, `svelte/*`, or `@lucide/svelte*` (enforced by Biome `noRestrictedImports` and `noImportCycles`).
- **Runtime data contracts**: All payloads, R2 caches, and `data/*.jsonc` configs are validated with Zod v4 in `src/domain/schema.ts`. Keep `PublishedCatalog` `schemaVersion: 1` backward-compatible unless an ADR supersedes it.
- **UI shell and styling**: `src/ui/shadcn` holds vendored shell primitives only; Tailwind CSS v4 tokens and CJK typography rules (`text-autospace`, `text-spacing-trim`) live in `src/style.css`.
- **Domain language and copy**: English (`en`) is the codebase base language with Crowdin-friendly per-locale catalogs at `src/i18n/locales/<locale>/{ui,servers,mods}.json` (`en`, `zh-CN`), browser auto-detection with `en` fallback, and canonical English domain keys/defaults; `en/ui.json` is the `MessageKey` source, static `ui.json` keys/`{placeholders}` parity between `en` and `zh-CN` is strict, and dynamic `servers.json`/`mods.json` entries may be missing in `zh-CN` during Crowdin lag; use canonical terms from `GLOSSARY.md`.
- **Locale catalog and display precedence**: Server/mod display names and mod descriptions live in locale catalogs, not `data/*.jsonc`. Client-side resolution lives in `src/domain/localize.ts` with fallback order owned by `docs/spec/SPEC-0001-nff-mod-list.md` §3.4; `PublishedCatalog` stays `schemaVersion: 1` with existing `ServerCatalog.name`, `ModItem.nameEn`/`nameZh`, and `ModItem.description` as fallback-only fields (`docs/adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md`).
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
- Locale behavior verification: `pnpm test` (`tests/i18n/`, `tests/domain/`) runs `src/i18n/index.ts` against synthetic fixtures in `tests/fixtures/i18nCatalogs.ts` via `tests/setup/i18nLocales.ts`, covering detection, interpolation, lookup, and locale fallback without reading actual `src/i18n/locales/` files; `tests/scripts/` validates import merge behavior and `tests/domain/config.test.ts` validates live `data/*.jsonc`; run `pnpm biome check <changed-files>` for Markdown style when editing docs.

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
