# SPEC-0001: nff-mod-list Multi-Server Mod Directory

**Status:** Ready for Implementation **Related:** [GLOSSARY.md](../../GLOSSARY.md), [TIX-0001](../tix/TIX-0001-nff-mod-list/map.md), [ADR-0001](../adr/ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](../adr/ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), [ADR-0007](../adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md), [ADR-0008](../adr/ADR-0008-uncached-sync-batch-ceiling-100.md), [ADR-0009](../adr/ADR-0009-mcim-machine-translation-enrichment.md)

---

## 1. Overview & Scope

`nff-mod-list` is a personal/friends read-only Minecraft multi-server mod directory. Everyone can inspect every installed mod across every hosted server without authentication. English (`en`) is the base UI language, with Crowdin-friendly per-locale catalogs at `src/i18n/locales/<locale>/{ui,servers,mods}.json` for `en` and `zh-CN`: the interface auto-detects the browser locale (`en` fallback), static UI strings have strict `en`/`zh-CN` key parity, and Server/Mod display names and Mod descriptions resolve client-side per §3.4.

### 1.1 In Scope (v1)

- Loader-agnostic Windows Server host exporter (`mc-mod-metadata-exporter.exe`) covering Fabric, NeoForge, Forge, Quilt, and Bukkit/Paper servers.
- Cloudflare Workers Free + R2 sync, enrichment caching, and read-only catalog delivery.
- Git-tracked human-editable server metadata (`data/servers.jsonc`, no display names) and mod overrides (`data/overrides.jsonc`, no display names/descriptions).
- Per-locale catalog files (`ui.json`, `servers.json`, `mods.json` under `en` and `zh-CN`) owning static UI copy, Server display names keyed by server id, and Mod names/descriptions keyed by modId ([ADR-0007](../adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md)).
- Dispatch-only external mod text import workflow for refreshing `en/mods.json` and prefilling missing `zh-CN` mod names ([ADR-0007](../adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md); commands in `AGENTS.md` §5).
- Pre-compiled sharded Community Index in R2 (`index/zh-mcmod/*.json`) for zero-scraping `zh-CN` names and `mcmod.cn` links as catalog fallbacks.
- Svelte 5 + vendored shadcn-svelte frontend (Variant B layout): persistent left sidebar, server header with 1-click port copy, search/sort/filter, side badges (`服务端`, `客户端`, `未知端侧`, with `both_required` rendering both `服务端` and `客户端` badges), 3 quick-jump links (`Modrinth`, `CurseForge`, `MC百科`) with search-URL fallbacks, `导出文本` / `导出Markdown` downloads, and a settings modal centralizing theme (`auto` default), view, interface language, and machine-translated description display (`translatedDesc`: `always` default; options ordered `Always` / `On hover` / `Off`). In `zh-CN`, a machine-translated description has no icon: in `hover` mode, hovering the entire description shows the translation, clicking locks it, and clicking again unlocks it with hover suppressed until the pointer leaves; only the active original or translated text is laid out with no hidden duplicate reserving blank lines, an invisible overlay keeps the entry-time hit area while hovered so a shorter translation never drops the pointer into a re-enter loop, changing text or 1/2-line clamp animates container height and fades new text over `150ms ease-out` unless motion is reduced, and while locked the container fits the translated text with no empty lines or overlap; `always` shows static translated text with no icon, and `off` shows only the original. No `机器翻译` tooltip or badge labels the description. In the settings modal, the `translatedDesc` helper appears only in `On hover` mode with the hover help copy (click to lock, click again to unlock) and no clickable inline icon.

### 1.2 Out of Scope / Deferred

- **Pure client-only modpack ingestion (deferred post-v1):** Client packs live on another machine. v1 ingests server `mods/` directories only while reserving `source?: "server" | "client"` and `"client_only"` in the schema for clean future expansion.
- **Live Minecraft server ping/player counts and user accounts.**
- **UI alerts for skipped non-mod files:** Shaderpack `.zip` files (e.g., `Photon-Noxy-0.4.49.zip`) and other non-`.jar` files are skipped silently.

---

## 2. System Architecture

```mermaid
flowchart LR
    Host["Windows Server Host\nmc-mod-metadata-exporter.exe (Task Scheduler)"] -->|POST /api/sync (Bearer)| Worker["Cloudflare Worker (Free Plan)\nSPA ASSETS + Sync + Catalog API"]
    Worker <-->|Read/Write| R2["Cloudflare R2\nraw/ · cache/ · index/ · config/ · published/"]
    Worker -->|Batched <= 100 uncached| Upstream["Modrinth API v2\nCurseForge API v1\nMCIM (optional)"]
    Repo["GitHub Repo\ndata/servers.jsonc\ndata/overrides.jsonc\nsrc/i18n/locales/<locale>/*.json"] -->|data/*.jsonc push -> R2 config/ + POST /api/rebuild| Worker
    Repo -->|Locale catalog changes -> SPA bundle deploy| Worker
    Crowdin["Crowdin / Import Workflow\nPRs from l10n_main or dispatch"] -->|Locale PRs| Repo
    CI["GitHub Actions (Weekly)"] -->|Build sharded zh-mcmod index| R2
    Browser["User Browser\nSvelte 5 + shadcn-svelte"] -->|GET /catalog.json| Worker
```

### 2.1 R2 Key Layout

| Key Pattern | Owner | Purpose |
| --- | --- | --- |
| `raw/<serverId>.json` | Worker (`POST /api/sync`) | Latest `RawInventory` snapshot and `inventoryHash` per server. |
| `cache/mods/index.json` | Worker (`POST /api/sync`) | Shared per-SHA-512 enrichment cache (Modrinth/CurseForge metadata + validated MCIM translations). |
| `index/zh-mcmod/<bucket>.json` | GitHub Actions | 16–32 hex/alpha-sharded Community Index (`modId`/`slug` -> `nameZh`, `mcmodId`, `cfSlug`). |
| `config/servers.json` | GitHub Actions | Optional stripped server overlay compiled from `data/servers.jsonc` (ids, loaders, versions, ports, hidden, sources; no display names). |
| `config/overrides.json` | GitHub Actions | Stripped mod overlay compiled from `data/overrides.jsonc` (side, categories, links, icon; no display names/descriptions). |
| `published/catalog.json` | Worker (`sync` / `rebuild`) | Single merged `PublishedCatalog` JSON served directly to browsers. |

---

## 3. Canonical Data Contracts

All payloads are validated at runtime with `zod`.

### 3.1 `RawInventoryRequest` (`POST /api/sync`)

```ts
export const RawJarMetaSchema = z.object({
  loaderHint: z.enum(["fabric", "neoforge", "forge", "quilt", "paper", "unknown"]),
  modId: z.string().min(1),
  displayName: z.string().nullable(),
  version: z.string().nullable(),
  description: z.string().nullable(),
  sideHint: z
    .enum(["server_only", "both_required", "client_optional", "client_only", "unknown"])
    .default("unknown"),
});

export const RawModFileSchema = z.object({
  kind: z.enum(["mod", "plugin"]).optional(), // legacy snapshots omit; new hybrid snapshots tag every item
  filename: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  sha512: z.string().length(128),
  murmur2: z.number().int().nonnegative(),
  jarMeta: RawJarMetaSchema.optional(),
});

export const RawInventoryRequestSchema = z.object({
  serverId: z.string().min(1),
  inventoryHash: z.string().min(16), // SHA-256 over sorted (kind, filename, sha512) triples
  scannedAt: z.string().datetime(),
  translationVersion: z.number().int().optional(), // set to 1 only after every mod's MCIM check completed
  mods: z.array(RawModFileSchema),
  enrichmentIncomplete: z.boolean().optional(),
});
```

### 3.2 `data/servers.jsonc`

Optional ordered overlay keyed by `id` applied over servers auto-discovered from R2 `raw/<inventoryId>.json` inventories (`POST /api/sync` or `/api/rebuild`). A tagged single inventory `<id>` whose items carry `kind: "mod" | "plugin"` derives one Server `id = <id>` with one loader slice per present kind (both slices reference that same raw file when the Server is Hybrid); legacy `<base>-mods` and `<base>-plugins` inventories remain a fallback when no tagged single inventory exists for `<base>`. Any field present here wins; omitted fields inherit discovered defaults (`mcVersion = "Unknown"`, `port = null`, loader inferred from JAR metadata hints), and auto-only servers are appended in id order. `hidden: true` hides a discovered server. This file no longer stores display names: the Server display name resolves from locale `servers.json` keyed by the Server `id`, then `en` `servers.json`, then `PublishedCatalog.servers[].name`, then `id`.

```jsonc
{
  "servers": [
    {
      "id": "nff-neoforge-1211",
      "loader": "NeoForge",
      "mcVersion": "1.21.1",
      "port": 25565,
      "hidden": false
    }
  ]
}
```

### 3.3 `data/overrides.jsonc`

Keyed by `modId` (preferred, applies across versions) or `sha512:<12-char-prefix>` (file-specific). Any provided field overrides auto-enrichment; display text (`nameZh`, `description`) is no longer authored here and lives in locale `mods.json` (`src/i18n/locales/<locale>/mods.json`). Legacy `sha512:`-prefixed text overrides were dropped during migration; non-text file-specific overrides keep the `sha512:<12-char-prefix>` key form:

```jsonc
{
  "overrides": {
    "webdisplays": {
      "side": "both_required",
      "categories": ["科技", "实用工具"],
      "links": {
        "curseforge": "https://www.curseforge.com/minecraft/mc-mods/webdisplays",
        "mcmod": "https://www.mcmod.cn/class/1039.html"
      }
    }
  }
}
```

### 3.4 Locale Catalogs (`src/i18n/locales/<locale>/`)

Locales are `en` (base/source) and `zh-CN` (Crowdin target), each a folder with three JSON files:

- `ui.json`: static UI strings, existing catalog entries preserved from the former locale file (plus `mdColDescription` for export copy); `en/ui.json` is the `MessageKey` source of truth and `zh-CN/ui.json` MUST keep identical keys and `{placeholders}`.
- `servers.json`: `{ "servers": { "<serverId>": "<localized display name>" } }`
- `mods.json`: `{ "modNames": { "<modId>": "<localized name>" }, "modDescriptions": { "<modId>": "<localized description>" } }`

Data migration: server display names moved from `data/servers.jsonc` into both `en/servers.json` and `zh-CN/servers.json`; legacy `overrides.jsonc` `nameZh`/`description` text moved into `zh-CN/mods.json` (`modNames`/`modDescriptions`), and `en/mods.json` starts with empty `modNames`/`modDescriptions` objects. Dynamic `servers.json`/`mods.json` entries may be missing in `zh-CN` during Crowdin lag; resolution falls back without error.

Client-side resolution helpers live in `src/domain/localize/names.ts` and `src/domain/localize/descriptions.ts` and are the single contract used by `src/domain` composition and client-side UI wiring. For Mod names and descriptions, resolution proceeds in strict sequence for the requested locale: (1) Crowdin Locale Catalog (`src/i18n/locales/<locale>/mods.json`), (2) directly fetched sources (CurseForge / Modrinth / MCMOD / JAR), (3) MCIM machine translation (`zh-CN` descriptions only, omitted when machine translations are disabled), and (4) fallback locale (`en` first through steps 1–3, then any remaining supported locale through steps 1–3).

- `getServerDisplayName(server, locale?)`: exact active-locale `servers.json` name ?? exact `en` `servers.json` name ?? `server.name` ?? `server.id`.
- `getModLocalizedName(mod, locale?)`: steps 1–2 in requested locale (`mods.json` `modNames`, then `nameEn` for `en` or `nameZh` for `zh-CN`), then step 4 fallback locale (`en` first, then other supported locales through steps 1–2), finally `mod.modId`.
- `getModDisplayNames(mod, locale?)`: primary from `getModLocalizedName`; secondary from the other locale (`en` when active is `zh-CN`, `zh-CN` otherwise) only when it differs.
- `getModLocalizedDescription(mod, locale?, options?)`: steps 1–3 in requested locale (`mods.json` `modDescriptions`, then `description` for `en`, then `translatedDescription` for `zh-CN` unless `includeMachineTranslation: false`), then step 4 fallback locale (`en` first, then other supported locales through steps 1–3).
- `getModDescriptionDisplay(mod, locale?, mode?)`: returns `{ original, translated, defaultToTranslated }` or `null`. Steps 1–2 in requested locale return `{ original, translated: null, defaultToTranslated: false }` (suppressing MCIM and any description translation toggle). Step 3 (MCIM, when `mode !== "off"`) pairs the MCIM text with the first non-MCIM step 4 fallback (`defaultToTranslated: mode === "always"`), or renders static MCIM text (`original === translated`, `defaultToTranslated: true`) when no non-MCIM fallback exists. Otherwise falls back to step 4 non-MCIM first, then MCIM in another locale when `mode !== "off"`.
- `hasModLocalizedZhName(mod)`: Boolean exact `zh-CN` `modNames` entry ?? `mod.nameZh`.

Crowdin mapping and dispatch-only external mod text import rules are owned by [ADR-0007](../adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md); MCIM translation caching is owned by [ADR-0009](../adr/ADR-0009-mcim-machine-translation-enrichment.md); commands and workflow operation live in `AGENTS.md` §5.

### 3.5 `PublishedCatalog` (`GET /catalog.json`)

```ts
export const SideRequirementSchema = z.enum([
  "server_only",
  "both_required",
  "client_optional",
  "client_only",
  "unknown",
]);

export const ModItemSchema = z.object({
  id: z.string(),
  modId: z.string(),
  filename: z.string(),
  source: z.enum(["server", "client"]).default("server"),
  nameZh: z.string().nullable(),
  nameEn: z.string(),
  version: z.string(),
  side: SideRequirementSchema,
  sideDetail: z.string(),
  iconUrl: z.string().url().nullable(),
  description: z.string().nullable(),
  translatedDescription: z.string().nullable().optional(),
  categories: z.array(z.string()),
  links: z.object({
    modrinth: z.string().url().nullable(),
    curseforge: z.string().url().nullable(),
    mcmod: z.string().url().nullable(),
  }),
  searchFallbacks: z.object({
    modrinth: z.string().url(),
    curseforge: z.string().url(),
    mcmod: z.string().url(),
  }),
});

export const ServerCatalogSchema = z.object({
  id: z.string(),
  name: z.string(),
  loader: z.string(),
  mcVersion: z.string(),
  port: z.number().int().nullable(),
  lastSyncedAt: z.string().datetime(),
  mods: z.array(ModItemSchema),
});

export const PublishedCatalogSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string().datetime(),
  servers: z.array(ServerCatalogSchema),
});
```

`schemaVersion: 1` stays unchanged; existing `ServerCatalog.name`, `ModItem.nameEn`/`nameZh`, and `ModItem.description` fields remain fallback-only data when locale catalogs lack an entry, and no new locale fields enter this payload.

---

## 4. Windows Host Exporter (`mc-mod-metadata-exporter`)

- **Repository:** Maintained separately at [MaxHasBeenUsed/mc-mod-metadata-exporter](https://github.com/MaxHasBeenUsed/mc-mod-metadata-exporter) (no Git submodule needed; integration is purely the HTTP JSON `POST /api/sync` contract).
- **Implementation:** Single-file Go Windows binary (`mc-mod-metadata-exporter.exe`), zero external runtime dependencies, scheduled via Windows Task Scheduler (e.g., every 10 minutes or on server start).
- **Config file (`exporter.json`):** Maps `serverId` -> `modsDir`, plus `endpoint` (`https://<domain>/api/sync`) and `tokenEnv` / token file.
- **Incremental caching:** Stores `exporter-cache.json` (`{ [absPath]: { sizeBytes, mtimeUnixNs, sha512, murmur2, jarMeta } }`). Only newly added or modified `.jar` files are hashed and inspected.
- **Filtering:** Silently ignores any entry that is a directory or does not end in `.jar` (case-insensitive), including shaderpack `.zip` files.
- **Hashing:**
  - `sha512`: standard lowercase hex SHA-512.
  - `murmur2`: CurseForge normalized 32-bit unsigned MurmurHash2 (`seed = 1`, `m = 0x5bd1e995`, `r = 24`) over raw bytes skipping ASCII whitespace (`0x09`, `0x0a`, `0x0d`, `0x20`).
- **ZIP Central Directory Metadata:** Opens only the matching metadata file inside each `.jar` (no extraction):
  - `fabric.mod.json` -> `id`, `name`, `version`, `description`, `environment` (`"server"` -> `server_only`, `"client"` -> `client_only`, `"*"` -> `unknown`).
  - `META-INF/neoforge.mods.toml` / `META-INF/mods.toml` -> `[[mods]]` (`modId`, `displayName`, `version`, `description`, legacy `displayTest` / `clientSideOnly`). If `version == "${file.jarVersion}"` or blank, read `Implementation-Version` from `META-INF/MANIFEST.MF`.
  - `quilt.mod.json` -> `quilt_loader.id`, `quilt_loader.metadata.name`, `quilt_loader.version`, `quilt_loader.metadata.description`, `entrypoints` (`client_init`/`server_init`).
  - `plugin.yml` / `paper-plugin.yml` -> `name`, `version`, `description`, `sideHint: "server_only"`.
  - Fallback `nameZh` hint: if filename has a bracketed CJK prefix like `[JEI物品管理器] ...jar`, pass as non-authoritative hint or let Community Index/locale `mods.json` resolve it.
- **Chunked Sync Loop:** Computes deterministic `inventoryHash` over sorted `(kind, filename, sha512)` triples matching §3.1. Posts `RawInventoryRequest` to `/api/sync`. If response is `202` `{ status: "partial", remaining }`, loops immediately (max 10 iterations, 500 ms delay) until `{ status: "updated" | "unchanged" }`.

---

## 5. Cloudflare Worker & Enrichment Pipeline

### 5.1 HTTP Routes

| Route | Auth | Behavior |
| --- | --- | --- |
| `GET /catalog.json` | Public | Streams `published/catalog.json` from R2 with `ETag` and `Cache-Control: public, max-age=60, stale-while-revalidate=300`. |
| `POST /api/sync` | `Bearer SYNC_TOKEN` | Validates `RawInventoryRequest`, runs diff + bounded enrichment, rebuilds `published/catalog.json` on completion. |
| `POST /api/rebuild` | `Bearer REBUILD_TOKEN` | Rebuilds `published/catalog.json` from existing R2 `raw/`, `cache/`, `index/`, and `config/` with **0 external subrequests**. |
| `GET /health` | Public | Returns `{ ok: true }`. |

### 5.2 Workers Free Plan Budget & Chunking

- **Unchanged inventory fast path:** Compare `request.inventoryHash` against `raw/<serverId>.json`. If equal, `enrichmentIncomplete` is false, and `translationVersion === 1`, return `200 { status: "unchanged" }` (1 R2 read, 0 external calls, `< 2 ms` CPU). A missing `translationVersion` retries incomplete or unvalidated MCIM translations.
- **Cold-start / diff chunking:** Identify all `sha512` hashes in `request.mods` missing from `cache/mods/index.json`. Slice at most **100 uncached mods** per invocation:
  1. `POST https://api.modrinth.com/v2/version_files` (1 subrequest per 100 hashes, custom `User-Agent`).
  2. `GET https://api.modrinth.com/v2/projects?ids=[...]` for matched project IDs (1 subrequest per chunk).
  3. `POST https://api.curseforge.com/v1/fingerprints/432` for Murmur2 hashes (`x-api-key` secret, 1 subrequest per 50).
  4. `POST https://mod.mcimirror.top/translate/modrinth` with `{"project_ids":[...]}` and/or `POST https://mod.mcimirror.top/translate/curseforge` with `{"modids":[...]}` (at most 1 each per 100-mod batch; exact `User-Agent: nff-mod-list/0.1.0`). Modrinth project descriptions take precedence; CurseForge summaries are translated only when no Modrinth project exists. Only non-empty `translated` values whose whitespace-normalized `original` equals the current description are cached. MCIM failures are non-blocking: affected records keep `translationChecked: false` and are retried before the inventory fast path accepts them; a previously cached matching translation survives a transient failure.
- Write newly cached records (`modrinth`, `curseforge`, `translation`, `translationChecked`) to R2. If `remaining > 0`, return `202 { status: "partial", processed, remaining }` without publishing incomplete catalog. When `remaining === 0`, write `raw/<serverId>.json` with `translationVersion: 1` only when every mod has `translationChecked === true`, list R2 `raw/` to discover all server inventories, merge `config/servers.json` as an overlay over discovered servers plus `config/overrides.json`, load only needed `index/zh-mcmod/<bucket>.json` shards, write `published/catalog.json`, and return `200 { status: "updated" }`. `/api/rebuild` makes zero external requests and only composes cached translation fields.

### 5.3 Precedence & Classification Rules

1. **Side Requirement precedence:**
   - `Mod Override.side` (if defined)
   - `Modrinth` (`client_side` + `server_side`):
     - `client=unsupported` & `server in (required, optional)` -> `server_only` (`服务端`)
     - `client=required` & `server=required` -> `both_required` (renders both `服务端` + `客户端` badges; exports as `服务端/客户端`)
     - `client in (optional, required)` & `server in (optional, required)` -> `client_optional` (`客户端`)
     - `client=required` & `server=unsupported` -> `client_only` (`客户端`)
   - `JAR manifest hint` (`fabric.mod.json` `environment`, `mods.toml` `displayTest` / `clientSideOnly`, `plugin.yml`)
   - Fallback -> `unknown` (`未知端侧`)
2. **Field merge order:** Display names and descriptions resolve client-side per §3.4 (`Locale Catalog > direct sources > MCIM > fallback locale`). For metadata fields, `Mod Override` > `R2 Cache (Modrinth / CurseForge / validated MCIM translation)` + `Community Index (nameZh, mcmodId)` > `JAR manifest` > `filename`; `Community Index` `nameZh` remains a fallback behind Locale Catalogs, and Crowdin `mods.json` overrides MCIM client-side without replacing `description`.
3. **Quick-jump links & search fallbacks:** When a direct link is missing (`null`), UI opens:
   - Modrinth: `https://modrinth.com/mods?q=<encodeURIComponent(resolved en name)>`
   - CurseForge: `https://www.curseforge.com/minecraft/search?search=<encodeURIComponent(resolved en name)>`
   - MC百科: `https://search.mcmod.cn/s?key=<encodeURIComponent(resolved zh-CN name ?? resolved en name)>`

---

## 6. Frontend UI & Tooling Specification

### 6.1 Stack & Code Standards (Aligned with `quant-chart`)

- **Runtime & UI:** Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`, keyed `{#each}`), TypeScript strict mode, Tailwind CSS v4, vendored shadcn-svelte primitives (`bits-ui` `Checkbox`, `Button`, `Badge`, `Input`, `Separator`, `@lucide/svelte`) in `src/ui/shadcn/`, `@tanstack/svelte-virtual` for the scrollable mod list, `@tanstack/svelte-table` for the Data Table View, and native Top Layer `popover="hint"` / `interestfor` tooltips and toggletips with `@floating-ui/dom` positioning and conditional `@oddbird/popover-polyfill` / `interestfor` fallbacks (`src/ui/shared/tooltip.ts`).
- **Theme & Settings:** Standard shadcn-svelte neutral/zinc light + dark palette (NO `quant-chart` dark-only override). A shadcn-styled Settings modal (`SettingsModal.svelte`, triggered from the sidebar footer on desktop or header button on mobile) centralizes theme (`auto` / `light` / `dark`), page view (`PAGE_VIEWS`), and UI language (`zh-CN` / `en`, browser auto-detected on first visit), persisted in `localStorage` and `<meta name="color-scheme">`. Every static UI string resolves from `src/i18n/locales/<locale>/ui.json` through `t` / `tp` / `translate*` in `src/i18n/messages.ts`; `en/ui.json` is the `MessageKey` source of truth and both `ui.json` files carry identical keys and `{placeholders}`. Dynamic Server/Mod display names and descriptions resolve through `src/domain/localize/names.ts` and `src/domain/localize/descriptions.ts` from `servers.json`/`mods.json` with the §3.4 precedence; missing `zh-CN` dynamic entries fall back silently to `en`/catalog text.
- **Typography & spacing:** Universal CSS rules (`:root, *, *::before, *::after`) apply `text-autospace: normal; text-spacing-trim: space-all;` across every element and floating tooltip; avoid inserting manual ASCII spaces between Chinese and English characters in raw strings.
- **Tooling:** `pnpm`, Vite + `@cloudflare/vite-plugin`, Biome + `svelte-check`, Vitest, Playwright.
- **Rules:** Zero `window.alert`/`confirm`/`prompt`; zero internal infrastructure labels (`R2 缓存`, `只读清单`) in user-facing copy; floating delegated `[data-tooltip]` hints only for non-obvious context (`在<Platform>搜索`, side resolution provenance, active sort direction).

### 6.2 Locked Variant B Layout & Interactions

Implemented in [App.svelte](../../src/ui/components/App.svelte), [Sidebar.svelte](../../src/ui/components/Sidebar.svelte), and [ModVirtualList.svelte](../../src/ui/components/ModVirtualList.svelte) inside a fixed-viewport shell (`h-dvh overflow-hidden` so only the mod list and sidebar scroll, never the whole page) centered inside a framed `max-w-[90rem]` stage on wide screens:

1. **Left Persistent Sidebar (`w-68` desktop rail, full-height left slide-in drawer on mobile):**
   - Sidebar scrolling deliberately differs by viewport: on tall desktop viewports (`>= 45rem` sidebar height), the sidebar locks to viewport height (`overflow: clip`) and `Servers`, `Side`, and `Categories` scroll independently with thin scrollbars and sticky scrollability shadow hints; on short desktop viewports (`< 45rem`) and inside the mobile drawer, the entire sidebar scrolls as a single container (`overflow-y: auto`) without cramped inner section scrollbars.
   - Mobile top bar shows a drawer toggle (with active filter count badge when closed), Command Palette trigger, and Settings trigger; opening the drawer slides in from the left (`w-[min(20rem,84vw)]`, full `dvh` height, backdrop scrim, close button, and `Escape` dismiss).
   - Header: `奶粉服模组目录` (or `NFF Mod Directory` in English mode).
   - Server list: shows resolved display `name` (locale server id key, §3.4 fallback chain), `loader`, `mcVersion`, and mod count per server.
   - `端侧` multi-select checkboxes: always renders all 4 rows (`全部`, `服务端`, `客户端`, `未知端侧`) using rounded-square shadcn `Checkbox`; 0-count rows stay visible, dimmed (`opacity-45`), with `0`.
   - `模组类别` multi-select pills: localized Chinese category pills with separated monospace counts.
   - Footer: pinned `Command Palette` and `Settings` triggers always showing both icon and label text; stacked full-width rows (`Command Palette` with `<kbd>` shortcut on non-coarse pointers over `Settings`) when desktop sidebar height is `>= 45rem`, and on shorter viewports/mobile drawer placed side by side with `Settings` closest to bottom-left when measured widths fit or stacked `Command Palette` over `Settings` otherwise.
2. **Server Header Card:**
   - Server resolved display `name`, `loader` badge, `MC <version>` badge, total mod count, relative/formatted sync timestamp.
   - Port widget: displays `端口:` as plain label and `<port>` (e.g., `25565`) as a clickable copy button; clicking copies **only the port number** (`25565`) and shows an inline toast.
   - Export buttons: `导出文本` (downloads `<serverId>-mods.txt`) and `导出Markdown` (downloads `<serverId>-mods.md`) for the currently filtered list; when `list-main` drops below `52rem` (or viewport `<= 56rem`) both collapse to square icon-only buttons with preserved `aria-label` names. Scrolling down on narrow viewports (`< 64rem`) collapses the header into a single horizontal line (truncated title, compact loader icon and MC version badges kept visible except below `20.5rem`/`18rem` extreme widths, port number button without label text, and square export buttons).
3. **Search, Sort & Rich Mod List:**
   - Search matches resolved locale display names (primary and secondary), `modId`, `filename`, resolved description, and `categories`. On narrow List View (`< 40rem`), the search bar collapses into a flexible icon+placeholder button sharing one toolbar row with Hybrid jump and sort controls, expanding into a full-width input on click, `/`, or non-empty query.
   - Sort toggles by `名称` (`zh-Hans-CN` collator over resolved display name) and `端侧`.
   - Each row renders: `40px` icon (with monogram fallback), active-locale resolved primary name (§3.4 fallback + `缺中文名` muted badge when no `zh-CN` name exists), secondary display name when it differs, monospace `v<version>`, clickable `SideBadge` filter buttons, 1–2 line resolved description using active-text-only layout (in `zh-CN`, machine-translated text shown per `translatedDesc` mode with no icon: hovering shows the translation while an invisible overlay preserves the entry-time hit area so shorter translations never flicker, click locks, and click again unlocks with hover suppressed until the pointer leaves, with `150ms ease-out` height/fade animation unless motion is reduced; `always` shows static translated text; `off` shows only the original), clickable category filter badges, original `.jar` filename, and 3 quick-jump buttons (`Modrinth`, `CurseForge`, `MC百科`) pinned to the right side of every row (compact icon-only buttons stacked vertically below `40rem` and horizontal labeled buttons at `>= 40rem`) styled solid on cached direct links and dashed-muted on search fallbacks. Exports use the same locale-first resolved display names/descriptions.
4. **Registered Page Views (`PageView`):** `list` (**List View**, default server/filter shell above), `table` (**Data Table View**, `src/ui/components/table/`, with TS keepers in `src/ui/views/table/`), and `minecraft` (**Minecraft View**, `src/ui/components/minecraft/`, with TS helpers in `src/ui/views/minecraft/`) register in `PAGE_VIEWS` and switch in `SettingsModal`. Data Table View replaces the normal server shell while active filters, sort, and `Mod Display` `UserSettings` still apply, with locale-aware columns (`name`, `secondaryName`), left-to-right content-priority column width allocation (`columnSizing.ts`, expanding truncated columns before distributing leftover space to short columns and scaling visible category pills while keeping `icon`/`links` fixed), top workbook header (port copy, exports, and native `popover="manual"` column menu), bottom `TableSheetTabs` (including Filter View re-entry when a palette query is active), and bottom `TableStatusBar` (Settings, Command Palette, pluralized counts, and sync time); `TableDetailRow` omits raw `sideDetail`, `modId`, and `loader` metadata. Minecraft View keeps feature parity with List View, Data Table View, and `SettingsModal` using a two-tone dark dirt split-pane browser (seamlessly capped at `max-width: 90rem` with side borders only past `90rem` and no sudden shrink/padding jump; on narrow viewports `<= 820px`, keeps the mod rail visible with right-aligned `.mc-rail-count` and top `Command Palette` left / `Settings` right icon buttons, opening mod details as a `67dvh` bottom sheet sliding up over a scrim with stone `Back` bar and `Prev`/`Next` stepper controls; and a compact `42% / 58%` Game-HUD split on short landscape viewports `<= 36rem` tall and `> 51.25rem` wide where `Command Palette` and `Settings` move into the top rail row, tabs sit inline with the compact detail header flush above the recessed scrollbox, and platform links live inside the Overview tab): a virtualized mod rail (matching `McSideBadge` emerald/amber/neutral per-tag badges omitted on Hybrid plugins, collapsible Hybrid groups with sky/violet quick-jump buttons, arrow-key navigation, paired Filter View open/clear chip and one-click Reset, bottom-left `Settings` left / `Command Palette` right on tall/normal viewports), uniformly `bottom-start`-anchored stone Filter and Sort popovers (`popover="manual"` + Floating UI over the shared controls row, `side-help` toggletip, dimmed 0-count side chips, and category search when >8 categories), a tabbed detail pane (Overview respecting `descriptionLines`/`showFilenames`, Files & Info `<dl>` omitting raw `sideDetail`, Servers `<ul>` cross-server presence, brand-tinted direct platform bevel buttons + dashed search fallbacks), opaque native `<dialog closedby="any">` Multiplayer Server Select (non-nested button/port-copy sibling rows with stacked count/signal and port copy on the right), full-parity Options (language, shortcuts, Export entry points, theme, view, motion, all Mod Display controls, all Companion skin/model/behavior/animation controls, grouped Shortcuts, and parity Reset), and Export dialogs, selectable prose with WCAG AA contrast and Forced Colors fallbacks, and the unified `CommandPalette` styled as a bottom-left Minecraft `/` chat box with unified dynamic hints. Filter View (`activeMode === "filter"`) always renders the List View shell regardless of saved `PageView`.

---

## 7. Verification & Acceptance Criteria

1. **Prototype fold-in:** During production implementation, migrate Variant B into `src/ui/` + `src/state/`, remove `PrototypeSwitcher` and `VariantA`/`VariantC` from the main branch (preserving them only on an archival throwaway branch if desired, per `prototype/SKILL.md`).
2. **Host scanner test (`temp/11.7z`):** Must extract all 10 NeoForge 1.21.1 `.jar` mods accurately (including `[JEI物品管理器]` filename prefix and `neoforge.mods.toml` metadata), compute valid `sha512` + `murmur2`, and silently skip `Photon-Noxy-0.4.49.zip`.
3. **Worker & enrichment tests:** Verify `inventoryHash` no-op returns in 0 external subrequests; verify 150+ uncached mod cold start chunks into batches `<= 100` mods with `< 20` external subrequests per call; verify `Mod Override` > `Modrinth` > `JAR hint` > `未知端侧` precedence.
4. **Locale catalog tests:** Verify `src/i18n/messages.ts` and `src/domain/localize/names.ts` and `src/domain/localize/descriptions.ts` against synthetic fixtures (`tests/fixtures/i18nCatalogs.ts`, mocked in `tests/setup/i18nLocales.ts`): locale detection, interpolation/plural selection, exact lookup and missing-entry fallback chain including missing `zh-CN` entries, and `pnpm locale:import` merge behavior (refresh missing/changed `en/mods.json` entries and prefill only missing `zh-CN` `modNames` without overwriting existing `zh-CN` entries). Tests must not read or assert actual `src/i18n/locales/` files or translated strings.
5. **UI verification:** Verify light/dark/auto cycling + tooltip, mobile drawer + desktop sidebar, locked 4 side badges, `端口: 25565` copying `"25565"`, `导出文本` / `导出Markdown` downloads, and 0 errors under `pnpm check` + Playwright E2E.
