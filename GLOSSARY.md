# nff-mod-list

A multi-server Minecraft mod directory displaying all installed mods across hosted servers with locale-first display names (`en` base, `zh-CN` Crowdin translation), side requirements, and quick-jump external links.

## Language

**Server**: A managed Minecraft server instance with its own Minecraft version, optional server port, one or more loaders (a mod loader, a plugin platform, or both in a Hybrid Server), and installed Mod and Plugin lists. _Avoid_: Instance, node, host

**Hybrid Server**: A single managed Minecraft Server that runs both a mod loader and a plugin platform concurrently (such as Forge alongside Paper), presented as one server identity whose installed Mods and Plugins are visually distinguished. _Avoid_: Split server, dual server, mod+plugin pair

**Host**: The Windows Server machine running one or more managed Minecraft servers. _Avoid_: Server (when referring to the physical or OS machine), box

**Mod**: A distinct Minecraft modification identified across servers, with display names and descriptions resolved from Locale Catalogs (`en` base, `zh-CN` Crowdin translation) and fallback Published Catalog metadata, plus side requirements and external catalog links. _Avoid_: Plugin (unless explicitly referring to server-only plugin platforms), jar

**Plugin**: A server-side extension installed on a plugin platform (such as Paper, Spigot, or Bukkit) that runs exclusively on the Server and never requires client installation. _Avoid_: Server mod, addon, jar

**Installed Mod**: A specific mod file version present in a given Server's `mods/` directory. _Avoid_: Mod entry, file row

**Side Requirement**: The execution-side classification of a Mod indicating whether it is required on the server only, required on both client and server, optional on the client, client-only, or unknown. _Avoid_: Environment tag, side flag

**Raw Inventory**: The minimal snapshot of installed `.jar` files collected from one server folder on the Host before external metadata lookup. _Avoid_: Dump, export

**Enrichment**: The off-host process of resolving a Raw Inventory into icons, categories, Side Requirements, and external links (Modrinth, CurseForge, mcmod.cn) plus fallback display names and descriptions; Locale Catalogs override display text when present. _Avoid_: Scraping, sync

**Published Catalog**: The enriched, read-only multi-server mod dataset served to the web UI. _Avoid_: Database, manifest

**Mod Override**: A human-authored record in `data/overrides.jsonc` specifying icon, categories, Side Requirement, or external links for a Mod, taking precedence over automatic Enrichment; it does not own display names or descriptions. _Avoid_: Patch, hotfix

**Locale Catalog**: Crowdin-editable per-locale JSON files at `src/i18n/locales/<locale>/{ui,servers,mods}.json` owning static UI strings, Server display names (keyed by server id), and Mod display names/descriptions (keyed by modId for `en` and `zh-CN`); client-side fallback order is owned by `docs/spec/SPEC-0001-nff-mod-list.md` §3.4. _Avoid_: Translation table, dictionary dump

**Machine Translation**: An optional Simplified Chinese Mod description supplied by MCIM and validated against the original English description. _Avoid_: Human translation, localized description

**Community Index**: A pre-compiled lookup catalog mapping Mod identifiers to Simplified Chinese names and `mcmod.cn` entries without live scraping. _Avoid_: Scraper cache, dump

**View**: A registered full-page presentation identified by a `PageView` id in `PAGE_VIEWS` (`src/ui/shared/settingsCatalog.ts`) and selected in Settings. _Avoid_: Layout, page layout (retired as View identifiers; reserve layout for visual arrangement)

**List View**: The default `list` View pairing the persistent Sidebar with the Server Header, search/sort toolbar, and virtualized Mod list or grouped Hybrid Server sections. _Avoid_: Default layout, legacy list

**Data Table View**: The full-page `table` View replacing the normal server shell with a dense, sticky-header TanStack Table grid, header filter popovers, expandable detail rows, server sheet tabs, and status bar while active filters and sort still apply. _Avoid_: Spreadsheet view, data table layout

**Minecraft View**: The full-page `minecraft` View inspired by vanilla Minecraft UI, pairing a two-tone dark dirt virtualized mod rail whose search row carries Filter and Sort buttons without active chip rows below, stone Filter and Sort popovers, a tabbed cross-server detail pane, a Multiplayer Server Select dialog, an Options dialog, an Export dialog, and the unified Command Palette styled with Minecraft tokens. _Avoid_: Pixel view, pixel inventory layout

**Filter View**: The cross-server query results surface (`activeMode === "filter"`) rendered natively inside the active View: grouped per-server cards in List View, a Formula Bar with a sticky Server column in Data Table View, and the shared Filter Query logic in an obsidian Minecraft command bar with its clear filter view button as row 1 above creative-style beveled server tabs, a dark rail with search plus Minecraft Filter and Sort icon buttons and no active filter/sort chip row, and a settings/Command Palette footer matching the normal Minecraft rail in Minecraft View. _Avoid_: Filter layout, search page

**Companion**: An optional CSS 3D animated Minecraft character overlaid on desktop viewports that walks across UI ledges, rows, and walls, performs autonomous motions, and supports custom PNG skins and animation packs. _Avoid_: Pet, mascot, sprite
