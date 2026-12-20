# SPEC-0001: nff-mod-list Multi-Server Mod Directory

**Status:** Ready for Implementation **Related:** [GLOSSARY.md](../../GLOSSARY.md), [TIX-0001](../tix/TIX-0001-nff-mod-list/map.md), [ADR-0001](../adr/ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](../adr/ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md)

---

## 1. Overview & Scope

`nff-mod-list` is a personal/friends read-only Minecraft multi-server mod directory. Everyone can inspect every installed mod across every hosted server without authentication. English (`en`) is the base UI language, with Crowdin-friendly JSON locale catalogs in `src/i18n/locales/` (`en.json`, `zh-CN.json`): the interface auto-detects the browser locale (`en` fallback) and shows `zh-CN` mod names first when available.

### 1.1 In Scope (v1)

- Loader-agnostic Windows Server host exporter (`mc-mod-metadata-exporter.exe`) covering Fabric, NeoForge, Forge, Quilt, and Bukkit/Paper servers.
- Cloudflare Workers Free + R2 sync, enrichment caching, and read-only catalog delivery.
- Git-tracked human-editable server metadata (`data/servers.jsonc`) and mod overrides (`data/overrides.jsonc`).
- Pre-compiled sharded Community Index in R2 (`index/zh-mcmod/*.json`) for zero-scraping `zh-CN` names and `mcmod.cn` links.
- Svelte 5 + vendored shadcn-svelte frontend (Variant B layout): persistent left sidebar, server header with 1-click port copy, search/sort/filter, side badges (`服务端`, `客户端`, `未知端侧`, with `both_required` rendering both `服务端` and `客户端` badges), 3 quick-jump links (`Modrinth`, `CurseForge`, `MC百科`) with search-URL fallbacks, `导出文本` / `导出Markdown` downloads, and a settings modal centralizing theme (`auto` default), view, and interface language.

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
    Worker -->|Batched <= 50 uncached| Upstream["Modrinth API v2\nCurseForge API v1\nMCIM (optional)"]
    Repo["GitHub Repo\ndata/servers.jsonc\ndata/overrides.jsonc"] -->|CI Push -> R2 + POST /api/rebuild| Worker
    CI["GitHub Actions (Weekly)"] -->|Build sharded zh-mcmod index| R2
    Browser["User Browser\nSvelte 5 + shadcn-svelte"] -->|GET /catalog.json| Worker
```

### 2.1 R2 Key Layout

| Key Pattern | Owner | Purpose |
| --- | --- | --- |
| `raw/<serverId>.json` | Worker (`POST /api/sync`) | Latest `RawInventory` snapshot and `inventoryHash` per server. |
| `cache/mods/<sha512>.json` | Worker (`POST /api/sync`) | Immutable per-file enrichment cache (Modrinth/CurseForge/MCIM fields). |
| `index/zh-mcmod/<bucket>.json` | GitHub Actions | 16–32 hex/alpha-sharded Community Index (`modId`/`slug` -> `nameZh`, `mcmodId`, `cfSlug`). |
| `config/servers.json` | GitHub Actions | Optional stripped server overlay compiled from `data/servers.jsonc`. |
| `config/overrides.json` | GitHub Actions | Stripped server-mod overlay compiled from `data/overrides.jsonc`. |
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
  mods: z.array(RawModFileSchema),
});
```

### 3.2 `data/servers.jsonc`

Optional ordered overlay keyed by `id` applied over servers auto-discovered from R2 `raw/<inventoryId>.json` inventories (`POST /api/sync` or `/api/rebuild`). A tagged single inventory `<id>` whose items carry `kind: "mod" | "plugin"` derives one Server `id = <id>` with one loader slice per present kind (both slices reference that same raw file when the Server is Hybrid); legacy `<base>-mods` and `<base>-plugins` inventories remain a fallback when no tagged single inventory exists for `<base>`. Any field present here wins; omitted fields inherit discovered defaults (`name = id`, `mcVersion = "Unknown"`, `port = null`, loader inferred from JAR metadata hints), and auto-only servers are appended in id order. `hidden: true` hides a discovered server.

```jsonc
{
  "servers": [
    {
      "id": "nff-neoforge-1211",
      "name": "NFF 机械创造服",
      "loader": "NeoForge",
      "mcVersion": "1.21.1",
      "port": 25565,
      "hidden": false
    }
  ]
}
```

### 3.3 `data/overrides.jsonc`

Keyed by `modId` (preferred, applies across versions) or `sha512:<12-char-prefix>` (file-specific). Any provided field overrides auto-enrichment:

```jsonc
{
  "overrides": {
    "webdisplays": {
      "nameZh": "网页显示屏 (REMASTER)",
      "description": "在游戏内建造可交互的网页浏览器大屏幕。",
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

### 3.4 `PublishedCatalog` (`GET /catalog.json`)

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
  - Fallback `nameZh` hint: if filename has a bracketed CJK prefix like `[JEI物品管理器] ...jar`, pass as non-authoritative hint or let Community Index/overrides resolve it.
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

- **Unchanged inventory fast path:** Compare `request.inventoryHash` against `raw/<serverId>.json`. If equal, return `200 { status: "unchanged" }` (1 R2 read, 0 external calls, `< 2 ms` CPU).
- **Cold-start / diff chunking:** Identify all `sha512` hashes in `request.mods` missing from `cache/mods/<sha512>.json`. Slice at most **50 uncached mods** per invocation:
  1. `POST https://api.modrinth.com/v2/version_files` (1 subrequest, custom `User-Agent`).
  2. `GET https://api.modrinth.com/v2/projects?ids=[...]` for matched project IDs (1 subrequest).
  3. `POST https://api.curseforge.com/v1/fingerprints/432` for Murmur2 hashes (`x-api-key` secret, 1 subrequest).
  4. Optional MCIM (`https://mod.mcimirror.top/translate/modrinth` & `/translate/curseforge`) for `zh-CN` descriptions on remaining budget (only if total external subrequests stay `<= 20`, leaving generous margin below Workers Free's 50-subrequest cap).
- Write newly cached records to R2. If `remaining > 0`, return `202 { status: "partial", processed, remaining }` without publishing incomplete catalog. When `remaining === 0`, write `raw/<serverId>.json`, list R2 `raw/` to discover all server inventories, merge `config/servers.json` as an overlay over discovered servers plus `config/overrides.json`, load only needed `index/zh-mcmod/<bucket>.json` shards, write `published/catalog.json`, and return `200 { status: "updated" }`.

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
2. **Field merge order:** `Mod Override` > `R2 Cache (Modrinth / CurseForge / MCIM)` + `Community Index (nameZh, mcmodId)` > `JAR manifest` > `filename`.
3. **Quick-jump links & search fallbacks:** When a direct link is missing (`null`), UI opens:
   - Modrinth: `https://modrinth.com/mods?q=<encodeURIComponent(nameEn)>`
   - CurseForge: `https://www.curseforge.com/minecraft/search?search=<encodeURIComponent(nameEn)>`
   - MC百科: `https://search.mcmod.cn/s?key=<encodeURIComponent(nameZh ?? nameEn)>`

---

## 6. Frontend UI & Tooling Specification

### 6.1 Stack & Code Standards (Aligned with `quant-chart`)

- **Runtime & UI:** Svelte 5 runes (`$state`, `$derived`, `$effect`, `$props`, keyed `{#each}`), TypeScript strict mode, Tailwind CSS v4, vendored shadcn-svelte primitives (`bits-ui` `Checkbox`, `Button`, `Badge`, `Input`, `Separator`, `@lucide/svelte`) in `src/ui/shadcn/`, `@tanstack/svelte-virtual` for the scrollable mod list, `@tanstack/svelte-table` for the Data Table View, `@fontsource/fusion-pixel-12px-proportional-sc` for the Pixel Inventory View font, and native Top Layer `popover="hint"` / `interestfor` tooltips and toggletips with `@floating-ui/dom` positioning and conditional `@oddbird/popover-polyfill` / `interestfor` fallbacks (`src/ui/shared/tooltip.ts`).
- **Theme & Settings:** Standard shadcn-svelte neutral/zinc light + dark palette (NO `quant-chart` dark-only override). A shadcn-styled Settings modal (`SettingsModal.svelte`, triggered from the sidebar footer on desktop or header button on mobile) centralizes theme (`auto` / `light` / `dark`), page view (`PAGE_VIEWS`), and UI language (`zh-CN` / `en`, browser auto-detected on first visit), persisted in `localStorage` and `<meta name="color-scheme">`. Every UI string resolves from `src/i18n/locales/` through `t` / `tp` / `translate*` in `src/i18n/index.ts`; `en.json` is the `MessageKey` source of truth and both catalogs carry identical keys and `{placeholders}`.
- **Typography & spacing:** Universal CSS rules (`:root, *, *::before, *::after`) apply `text-autospace: normal; text-spacing-trim: space-all;` across every element and floating tooltip; avoid inserting manual ASCII spaces between Chinese and English characters in raw strings.
- **Tooling:** `pnpm`, Vite + `@cloudflare/vite-plugin`, Biome + `svelte-check`, Vitest, Playwright.
- **Rules:** Zero `window.alert`/`confirm`/`prompt`; zero internal infrastructure labels (`R2 缓存`, `只读清单`) in user-facing copy; floating delegated `[data-tooltip]` hints only for non-obvious context (`在<Platform>搜索`, side resolution provenance, active sort direction).

### 6.2 Locked Variant B Layout & Interactions

Implemented in [App.svelte](../../src/App.svelte), [Sidebar.svelte](../../src/ui/components/Sidebar.svelte), and [ModVirtualList.svelte](../../src/ui/components/ModVirtualList.svelte) inside a fixed-viewport shell (`h-dvh overflow-hidden` so only the mod list and sidebar scroll, never the whole page):

1. **Left Persistent Sidebar (`w-68` desktop, collapsible drawer on mobile):**
   - Header: `奶粉服模组目录` (or `NFF Mod Directory` in English mode).
   - Server list: shows `name`, `loader`, `mcVersion`, and mod count per server.
   - `端侧` multi-select checkboxes: always renders all 4 rows (`全部`, `服务端`, `客户端`, `未知端侧`) using rounded-square shadcn `Checkbox`; 0-count rows stay visible, dimmed (`opacity-45`), with `0`.
   - `模组类别` multi-select pills: localized Chinese category pills with separated monospace counts.
   - Footer: neutral `设置` / `Settings` button opening `SettingsModal.svelte`.
2. **Server Header Card:**
   - Server `name`, `loader` badge, `MC <version>` badge, total mod count, relative/formatted sync timestamp.
   - Port widget: displays `端口:` as plain label and `<port>` (e.g., `25565`) as a clickable copy button; clicking copies **only the port number** (`25565`) and shows an inline toast.
   - Export buttons: `导出文本` (downloads `<serverId>-mods.txt`) and `导出Markdown` (downloads `<serverId>-mods.md`) for the currently filtered list.
3. **Search, Sort & Rich Mod List:**
   - Search matches `nameZh`, `nameEn`, `modId`, `filename`, `description`, and `categories`.
   - Sort toggles by `名称` (`zh-Hans-CN` collator) and `端侧`.
   - Each row renders: `40px` icon (with monogram fallback), `nameZh` primary heading (or `nameEn` + `缺中文名` muted badge), `nameEn` secondary label, monospace `v<version>`, clickable `SideBadge` filter buttons, 1–2 line description, clickable category filter badges, original `.jar` filename, and 3 labeled quick-jump buttons (`Modrinth`, `CurseForge`, `MC百科`) styled solid on cached direct links and dashed-muted on search fallbacks.
4. **Registered Page Views (`PageView`):** `list` (**List View**, default server/filter shell above), `table` (**Data Table View**, `src/ui/views/table/`), and `pixel` (**Pixel Inventory View**, `src/ui/views/pixel/`) register in `PAGE_VIEWS` and switch in `SettingsModal`. Data Table View replaces the normal server shell while active filters, sort, and `Mod Display` `UserSettings` still apply, with locale-aware columns (`name`, `secondaryName`), top workbook header (port copy, exports, and native `popover="manual"` column menu), bottom `TableSheetTabs` (including Filter View re-entry when a palette query is active), and bottom `TableStatusBar` (Settings, Command Palette, pluralized counts, and sync time); `TableDetailRow` omits raw `sideDetail`, `modId`, and `loader` metadata. See [DESIGN.md §table](../../DESIGN.md#table--data-table-view-srcuiviewstable) for the locked visual, interaction, and accessibility contract. Filter View (`activeMode === "filter"`) always renders the List View shell regardless of saved `PageView`. Pixel Inventory View replaces the normal server shell in non-filter mode with a responsive `ServerSidebar` (server sprites, side filters), creative category tabs, search/sort toolbar, side-rarity legend and pip encoding, `ModSlotGrid` slot grid (54px icon or 96px named slots), persistent inspect strip, Top Layer `McTooltip` (`popover="hint"` + Floating UI), and native `<dialog>` `ModBookModal` codex; shared filters/sort/search apply, a visible Command Palette trigger stays in the header chrome, and `/` focuses its search input. The codex honors `showSearchFallbacks` via shared Mod Display settings (fallback-only platform rows hide when disabled, and the external-links section disappears when no rows remain), uses symmetric localized labels/tooltips (`在{name}打开` / `在{name}搜索`, `Open on {name}` / `Search on {name}`) with matching `aria-label`, and `McTooltip` attaches `aria-describedby` only for supplemental detail with a `120ms` hoverable grace window and `Escape` dismissal.

---

## 7. Verification & Acceptance Criteria

1. **Prototype fold-in:** During production implementation, migrate Variant B into `src/ui/` + `src/state/`, remove `PrototypeSwitcher` and `VariantA`/`VariantC` from the main branch (preserving them only on an archival throwaway branch if desired, per `prototype/SKILL.md`).
2. **Host scanner test (`temp/11.7z`):** Must extract all 10 NeoForge 1.21.1 `.jar` mods accurately (including `[JEI物品管理器]` filename prefix and `neoforge.mods.toml` metadata), compute valid `sha512` + `murmur2`, and silently skip `Photon-Noxy-0.4.49.zip`.
3. **Worker & enrichment tests:** Verify `inventoryHash` no-op returns in 0 external subrequests; verify 150+ uncached mod cold start chunks into batches `<= 50` mods with `< 20` external subrequests per call; verify `Mod Override` > `Modrinth` > `JAR hint` > `未知端侧` precedence.
4. **UI verification:** Verify light/dark/auto cycling + tooltip, mobile drawer + desktop sidebar, locked 4 side badges, `端口: 25565` copying `"25565"`, `导出文本` / `导出Markdown` downloads, and 0 errors under `pnpm check` + Playwright E2E.
