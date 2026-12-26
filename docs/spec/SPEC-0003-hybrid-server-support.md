# SPEC-0003: Hybrid Server Support

**Status:** Ready for Implementation

**Related:** [GitHub #3](https://github.com/NaifenServer/nff-mod-list/issues/3), [GLOSSARY.md](../../GLOSSARY.md), [ADR-0006](../adr/ADR-0006-single-inventory-hybrid-server-composition.md), [ADR-0003](../adr/ADR-0003-hybrid-server-composition-and-grouped-display.md), [ADR-0007](../adr/ADR-0007-locale-catalog-split-and-external-mod-text-import.md), [SPEC-0001](./SPEC-0001-nff-mod-list.md)

---

## 1. Overview & Scope

Previously, a Hybrid Server running both a mod loader and a plugin platform (such as `ISG 1.3` running `Forge` + `Paper` on Minecraft `1.16.5`) was modeled from separate `-mods` and `-plugins` directory snapshots, which risked split sidebar entries. Newer Host exporters emit one Raw Inventory per server folder with internal per-item `kind` tags; legacy directory-level snapshots remain compatible.

This specification defines how Raw Inventory snapshots are composed into a single `Server` in `PublishedCatalog` and presented in the web UI using the validated Variant C layout (grouped collapsible sections with hover/focus/active-revealed sidebar proportion bar).

### 1.1 In Scope

- Multi-source `Server` declarations in `data/servers.jsonc` as optional overlays, worker-side derivation of per-kind sources from a single tagged inventory `<id>`, plus legacy grouping of `<base>-mods` and `<base>-plugins` raw inventories when no tagged single inventory exists.
- Worker composition, unique item IDs, plugin `SideRequirement` defaults, and plugin link generation in `mergeServerCatalog` / `rebuildPublishedCatalog`.
- Backward-compatible additive extensions to `PublishedCatalog` (`schemaVersion: 1`).
- Frontend Hybrid Server presentation (sidebar neutral-to-colored hover/focus/active accents, unified header badges, quick-jump toolbar, and grouped collapsible Mod/Plugin sections).

### 1.2 Out of Scope

- Server-level exporter metadata such as Minecraft version, port, or loader (those remain `data/servers.jsonc` overlays). Server display names are owned by locale `servers.json` keyed by server `id`, not by the overlay; the internal per-item `kind` tag is part of the single-inventory export contract.
- Breaking `schemaVersion: 1` compatibility for existing cached or published catalogs.

---

## 2. Configuration Contract (`data/servers.jsonc`)

`data/servers.jsonc` is validated by `ServerConfigOverrideSchema`, an overlay entry whose every field is optional except `id` (`loader`, `mcVersion`, `port`, `hidden`, and `sources` are all optional; `name` is not part of the overlay because display names live in locale `servers.json`), wrapped by `ServersConfigSchema = z.object({ servers: z.array(ServerConfigOverrideSchema) })`:

```ts
export const ServerSourceSchema = z.object({
  inventoryId: z.string().min(1),
  kind: z.enum(["mod", "plugin"]),
  loader: z.string().min(1),
});

export const ServerConfigOverrideSchema = z.object({
  id: z.string().min(1),
  loader: z.string().min(1).optional(),
  mcVersion: z.string().min(1).optional(),
  port: z.number().int().nullable().optional(),
  hidden: z.boolean().optional(),
  sources: z.array(ServerSourceSchema).min(1).optional(),
});

export const ServersConfigSchema = z.object({
  servers: z.array(ServerConfigOverrideSchema),
});
```

After merging an overlay with discovered server defaults, the resolved internal `ServerConfigEntrySchema` requires `mcVersion` and either `loader` or `sources`; `port` defaults to `null` and `hidden` defaults to `false`. A present overlay `loader` overrides inherited source loaders, including every slice of a multi-source discovered server, while explicit overlay `sources` replaces the discovered source list including its per-source loaders. The resolved display name comes from locale `servers.json` keyed by server `id` (client-side helper `getServerDisplayName`; fallback chain owned by [SPEC-0001 §3.4](./SPEC-0001-nff-mod-list.md)).

### 2.1 `ISG 1.3` Migration Example

The current Host exporter scans both `mods/` and `plugins/` into one `raw/ISG1.3.json` snapshot whose items carry `kind: "mod"` or `kind: "plugin"`; keep the overlay minimal and let the Worker derive the Forge + Paper loader slices (localized names `ISG 1.3` live in `src/i18n/locales/<locale>/servers.json` under key `ISG1.3`):

```jsonc
{
  "id": "ISG1.3",
  "mcVersion": "1.16.5",
  "port": null,
  "hidden": false
}
```

Legacy `raw/ISG1.3-mods.json` and `raw/ISG1.3-plugins.json` snapshots remain supported as a fallback, and an explicit `sources` array still overrides discovery when needed:

```jsonc
"sources": [
  { "inventoryId": "ISG1.3-mods", "kind": "mod", "loader": "Forge" },
  { "inventoryId": "ISG1.3-plugins", "kind": "plugin", "loader": "Paper" }
]
```

Pure single-loader servers keep the existing `"id"`, `"loader"` shorthand unchanged (normalized internally to a single implicit source `{ inventoryId: id, kind: "mod", loader }`).

Discovery and overlay inheritance semantics are owned by [SPEC-0001 §3.2](./SPEC-0001-nff-mod-list.md); this specification owns how derived or explicit sources compose into a Hybrid Server, including tagged single-inventory precedence over the legacy `<base>-mods`/`<base>-plugins` fallback and explicit `sources` replacement.

---

## 3. Published Catalog Contract (`GET /catalog.json`)

Extend `schemaVersion: 1` additively so existing clients and fixtures remain valid:

```ts
export const ServerLoaderSchema = z.object({
  kind: z.enum(["mod", "plugin"]),
  name: z.string().min(1),
});

export const ModItemSchema = z.object({
  // ...existing fields
  kind: z.enum(["mod", "plugin"]).default("mod"),
  loader: z.string().min(1).optional(),
});

export const ServerCatalogSchema = z.object({
  id: z.string(),
  name: z.string(),
  loader: z.string(), // e.g. "Forge + Paper" or "NeoForge"
  loaders: z.array(ServerLoaderSchema).optional(),
  mcVersion: z.string(),
  port: z.number().int().nullable(),
  lastSyncedAt: z.string(),
  mods: z.array(ModItemSchema),
});
```

- `ServerCatalog.name` stays a fallback display string (derived from discovery/id when no locale entry exists); display-name resolution from locale `servers.json` keyed by server `id` is owned by [SPEC-0001 §3.4](./SPEC-0001-nff-mod-list.md), so server overlays no longer carry `name`.
- `ServerCatalog.loader` stays a human-readable string (for hybrid servers, joined from unique `loaders` in declared order as `"Forge + Paper"`).
- `ServerCatalog.loaders` provides structured loader slices (`[{ kind: "mod", name: "Forge" }, { kind: "plugin", name: "Paper" }]`). When `loaders` is absent on legacy payloads, the frontend derives `[{ kind: "mod", name: server.loader }]`.
- A server is treated as a **Hybrid Server** in the UI when `loaders` contains both `"mod"` and `"plugin"` slices (or when `mods` contains both `"mod"` and `"plugin"` items).

---

## 4. Worker Composition, Enrichment & Precedence Rules

### 4.1 Multi-Source Loading in `rebuildPublishedCatalog`

1. For each visible server (`!srv.hidden`), normalize its sources:
   - Explicit `srv.sources` wins when defined, iterated in order.
   - Otherwise use the discovered sources: a tagged single inventory `raw/<srv.id>.json` yields one `mod` slice and/or one `plugin` slice (both referencing the same inventory id, with loaders inferred per kind), legacy `<srv.id>-mods`/`<srv.id>-plugins` inventories are a fallback, and an untagged single inventory uses `[{ inventoryId: srv.id, kind: inferred, loader }]` (default kind `"mod"`).
   - When reading a raw inventory that has per-item `kind` tags, each source consumes only items matching `source.kind`; untagged legacy items belong to `source.kind`.
2. Load `raw/<source.inventoryId>.json` from R2 (or `options.rawOverrides.get(source.inventoryId)`).
   - If an individual source's raw inventory is missing from R2, skip that missing source gracefully rather than failing the whole server.
   - If **no** source for a server has a raw inventory in R2, skip the server from `published/catalog.json` (matching existing behavior).
3. Set `ServerCatalog.lastSyncedAt` to the latest (maximum) ISO timestamp across all loaded source inventories.
4. Ensure `POST /api/sync` continues writing `raw/<request.serverId>.json` and invoking `rebuildPublishedCatalog`; syncing a server's single hybrid inventory automatically updates its composed entry, and legacy syncs of `<base>-mods` or `<base>-plugins` still update the fallback composition when no tagged single inventory exists.

### 4.2 Entry Identity, Side Defaults & Links

- **Unique item ID:** `<serverConfig.id>:<source.kind>:<modId>:<raw.sha512.slice(0, 10)>` so a mod and a plugin sharing a `modId` or hash never collide inside one server.
- **Entry tagging:** Set `kind: source.kind` and `loader: source.loader` on each produced `ModItem`.
- **Plugin `SideRequirement` fallback:**
  - Keep existing precedence (`Mod Override` > `Modrinth` > `JAR manifest hint`).
  - When `source.kind === "plugin"` and resolution still yields `"unknown"`, default `side` to `"server_only"` with `sideDetail: "${source.loader} 插件：仅服务端运行"` (instead of `"unknown"`).
- **Plugin external links & search fallbacks:**
  - Direct Modrinth URL: `https://modrinth.com/plugin/${slug}` when `source.kind === "plugin"`, else `https://modrinth.com/mod/${slug}`.
  - Direct CurseForge fallback slug URL: `https://www.curseforge.com/minecraft/bukkit-plugins/${slug}` when `source.kind === "plugin"`, else `https://www.curseforge.com/minecraft/mc-mods/${slug}`.
  - `searchFallbacks.modrinth`: `https://modrinth.com/plugins?q=${qEn}` when `source.kind === "plugin"`, else `https://modrinth.com/mods?q=${qEn}`.

---

## 5. Frontend UX & Visual Specification (Validated Variant C)

### 5.1 Global Hybrid Color Convention

Whenever a Hybrid Server's runtime kinds require color differentiation:

- **Mod / Mod Loader (`kind === "mod"`):** Blue (`sky` tokens, e.g., `sky-500`, `sky-600`, `dark:text-sky-400`).
- **Plugin / Plugin Loader (`kind === "plugin"`):** Purple (`violet` tokens, e.g., `violet-500`, `violet-600`, `dark:text-violet-400`).

### 5.2 Left Persistent Sidebar

- **Flat server list:** Each Hybrid Server appears as a single button (never split into separate rows or tree sub-items).
- **No sidebar kind filter:** Do **not** render a `运行类型` (`全部` / `仅模组` / `仅插件`) filter block in the sidebar.
- **Hybrid row layout:**
  - Top line: server `name` and total combined item count (`mods.length`).
  - Subline: `<ModLoader> + <PluginLoader> · <mcVersion>` (e.g., `Forge + Paper · 1.16.5`).
  - Bottom indicator: slim 2-segment proportional bar reflecting mod vs. plugin item counts.
- **Hidden-at-rest bar & animated hover/focus/active reveal:**
  - At rest (unselected, not hovered, not keyboard-focused), the loader names (`Forge`, `Paper`) stay neutral monochrome (`text-muted-foreground`) and the 2-segment proportion bar is **completely hidden** (`mt-0 grid-rows-[0fr] opacity-0`).
  - On pointer hover (`group-hover`), keyboard focus (`group-focus-visible`), or active selection, loader names transition (`transition-colors duration-200`) to blue (`mod`) and purple (`plugin`), and the 2-segment blue+purple proportion bar smoothly animates into view (`mt-1.5 grid-rows-[1fr] opacity-100`, `transition-[grid-template-rows,opacity,margin] duration-200 ease-out`).
- **Existing facets:** `端侧` checkboxes (`全部` count equals total server items) and `类别` pills remain unchanged and filter across both mods and plugins.

### 5.3 Server Header Card

- Render server `name`, one `Badge variant="secondary"` for **each** loader (`Forge` and `Paper` use the exact same neutral `secondary` styling — NO blue or purple in the header badges), and one `Badge variant="outline"` for `MC <mcVersion>`.
- Summary subtitle for Hybrid Servers: `共 <total> 项（<modCount> 模组 + <pluginCount> 插件） · 最近同步<formattedTime>`.
- Port copy widget and export menu stay unchanged; exports (`导出文本`, `导出Markdown`) include all currently filtered items across both sections, preserving clear `[模组]` / `[插件]` or grouped formatting.

### 5.4 Search, Quick-Jump & Sort Toolbar

- Search input filters both Mod and Plugin sections simultaneously.
- For Hybrid Servers, render two quick-jump anchor buttons beside `名称` and `端侧` sort controls:
  - `模组 (<filteredModCount>)` (blue outline/text accent)
  - `插件 (<filteredPluginCount>)` (purple outline/text accent)
- Clicking a quick-jump button expands that section if collapsed and smooth-scrolls it to the top of the list container.

### 5.5 Grouped Collapsible List Canvas

- Pure single-loader (non-hybrid) servers MUST NOT render any section separator header (no `<chevron> <icon> 模组 · <Loader> <count>` bar); they continue rendering the flat virtualized `ModVirtualList` directly.
- Hybrid Servers render inside one continuous scroll container (`rounded-xl border bg-card`) split into two collapsible sticky sections (`sticky top-0 z-10 backdrop-blur`). Each section header is a single full-width button so clicking anywhere across the header row collapses or expands that section.
  1. **Mod Section (`模组 · <ModLoader>`):**
     - Subtle blue header surface (`bg-sky-500/[0.08]`, `border-sky-500/20`) with glass blur, matching the Plugin section except for color.
     - Left: collapse/expand chevron, blue icon badge (`Boxes`), `模组 · <ModLoader>`, monospace filtered count badge.
     - Right: **empty** (no extra client/server breakdown counts).
     - Rows: standard `ModRow` including `SideBadge`.
  2. **Plugin Section (`插件 · <PluginLoader>`):**
     - Subtle purple header surface (`bg-violet-500/[0.08]`, `border-violet-500/20`).
     - Left: collapse/expand chevron, purple icon badge (`Plug`), `插件 · <PluginLoader>`, monospace filtered count badge.
     - Right: concise label **`仅服务端`**.
     - Rows: standard item row omitting the redundant `服务端` `SideBadge` (since the entire section states `仅服务端`).
- If filtered items in one section drop to `0` while the other has matches, omit the empty section; if both drop to `0`, display the shared empty state with `重置全部筛选`.

---

## 6. Rollout, Prototype Archival & Acceptance Criteria

### 6.1 Implementation Sequence

1. Update Zod schemas and `mergeServerCatalog` / export formatters in `src/domain/`.
2. Update `rebuildPublishedCatalog` in `src/worker/catalogRebuild.ts` to compose `sources` and aggregate `lastSyncedAt`.
3. Fold the finalized Variant C layout into `src/ui/components/App.svelte`, `src/ui/components/Sidebar.svelte`, `src/ui/components/ServerHeader.svelte`, `src/ui/components/ModRow.svelte`, `src/ui/components/HybridModList.svelte`, and `src/state/catalog.svelte.ts`.
4. Update `data/servers.jsonc` to merge `ISG1.3-mods` and `ISG1.3-plugins` into `ISG1.3`.
5. Per the `prototype` workflow, remove `src/prototype/` and `PrototypeSwitcher.svelte` from `main` while preserving the full 4-variant prototype on an archival throwaway branch linked from GitHub issue #3.

### 6.2 Verification Criteria

- **Unit & Worker tests:**
  - Single-loader `servers.jsonc` entries normalize identically to before.
  - Multi-source `ISG1.3` composition merges `ISG1.3-mods` + `ISG1.3-plugins`, tolerates one missing source, assigns unique IDs, defaults plugin `side` to `server_only`, and uses plugin URLs.
  - A single mixed raw inventory `raw/<id>.json` with per-item `kind` tags derives `mod` and `plugin` slices with per-kind loaders, filters items into the matching slices without duplication, and ignores stale legacy `<id>-mods`/`<id>-plugins` objects when the tagged single inventory exists.
  - Server display names resolve from locale `servers.json` keyed by server `id` (for example `ISG1.3` -> `ISG 1.3`) per [SPEC-0001 §3.4](./SPEC-0001-nff-mod-list.md); `ServerConfigOverrideSchema` no longer declares a `name` field, and migrated `data/servers.jsonc` entries omit it.
- **UI & Visual verification:**
  - Sidebar displays one `ISG 1.3` row (`Forge + Paper · 1.16.5`) with neutral colors at rest and smooth blue/purple transition on hover, focus, or active selection.
  - Header badges `Forge` and `Paper` share identical neutral `secondary` styling, distinct from `MC 1.16.5` (`outline`).
  - Mod section header has no right-side counts; Plugin section header shows `仅服务端` on the right and omits per-row `服务端` badges.
  - `pnpm check`, `pnpm test`, and `pnpm build` pass with 0 errors and 0 warnings.
