# TIX-0001: nff-mod-list

## Destination

Produce the complete design and verification package for `nff-mod-list` — domain glossary (`GLOSSARY.md`), ADRs (`docs/adr/`), product and technical specs (`docs/spec/`), and a verified interactive Svelte 5 + vendored shadcn-svelte UI prototype — ready to hand off for production build.

## Notes

- **Domain & audience**: Personal admin/friends read-only Minecraft multi-server mod directory. Everyone can view every mod on every server. Primary UI language is Simplified Chinese (`zh-CN`); each mod displays its `zh-CN` name as primary text and English name as secondary text.
- **Host & infrastructure**: Managed servers run on Windows Server with mixed mod loaders (Fabric, NeoForge, Forge, and any future loaders — site must stay loader-agnostic). The Windows Server scheduled task must use minimal CPU/RAM; off-host diffing, enrichment, and serving run on Cloudflare Workers + R2 (matching `quant-chart` without exposing the game server host).
- **Reference repo**: `/home/admin/Projects/quant-chart` for stack, tooling, and code conventions (pnpm, TypeScript, Svelte 5 runes, Vite, Tailwind CSS 4, vendored shadcn-svelte / `bits-ui` + `tailwind-variants` + `@lucide/svelte`, `@tanstack/svelte-virtual`, `zod`, Biome + dprint + svelte-check-native + Vitest + Playwright, Cloudflare Workers + R2).
- **Visual override**: Use standard shadcn-svelte light + dark theme (not `quant-chart`'s dark-only terminal palette).
- **Core v1 features**: Server-first switcher (each server shows one mod list), server header bar (MC version, loader, last-synced time, mod count, copyable server address), search/sort/filter, mod icons + short descriptions + categories/tags, granular side badges (Server-only, Client+Server Required, Client Optional, Unknown), quick-jump links to Modrinth / CurseForge / mcmod.cn, and export/copy of the filtered mod list (plain text / Markdown).
- **Pipeline**: `grill -> prototype -> write ADR(s) -> write spec(s)` (production build happens after this map closes).
- **Skills to consult per session**: `grilling`, `domain-modeling`, `research` (for research tickets), `prototype` (for prototype tickets), `frontend-design` and `ui-ux-verification` (when building/verifying UI prototype), `workers-best-practices` (for Worker/R2 design).
- **Related artifacts**: [GLOSSARY.md](../../../GLOSSARY.md), [API Research](../../research/01-mod-enrichment-apis.md), [JAR & Exporter Research](../../research/02-jar-metadata-and-windows-exporter.md), [ADR-0001](../../adr/ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](../../adr/ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), [SPEC-0001](../../spec/SPEC-0001-nff-mod-list.md).
- **Tracker**: Local-first under `docs/tix/TIX-0001-nff-mod-list/`; do not publish to a remote tracker without explicit user approval.

## Decisions so far

<!-- the index: one line per closed ticket, enough to judge relevance, then zoom the link for the detail the ticket holds -->

- [Research Modrinth, CurseForge, and mcmod.cn enrichment APIs](./issues/01-research-mod-enrichment-apis.md): Modrinth (`sha512`) and CurseForge (`x-api-key` + Murmur2, no side fields) batch cleanly; `mcmod.cn` works best via a pre-compiled R2 index (`HMCL`/`PCL2`/`minecraft-mods-database`) plus optional MCIM fallback rather than live Worker scraping.
- [Research cross-loader jar metadata formats and minimal Windows Server scanning](./issues/02-research-jar-metadata-and-windows-exporter.md): Verified `fabric.mod.json`, `neoforge.mods.toml`/`mods.toml` (`MANIFEST.MF` version fallback), `quilt.mod.json`, `plugin.yml`, Murmur2 whitespace-stripped seed `1`, and tiny native binary advantages over PowerShell.
- [Decide host-to-Worker sync protocol, diff-enrichment pipeline, and R2 data layout](./issues/03-decide-sync-and-enrichment-architecture.md): Locked tiny Go/Rust host binary + Workers Free chunked enrichment (`<=50` uncached/call) + Git-tracked `data/*.jsonc` overrides + sharded R2 community index + `Override > Modrinth > JAR > 未知端侧` side precedence.
- [Decide mod list UI layout, filters, sorting, badges, and export interactions](./issues/04-decide-list-ui-information-architecture.md): Locked Variant B sidebar + rich list, icon-only cycling `auto/light/dark` theme, 4 side badges (`服务端`/`双端`/`客户端`/`未知端侧`), silent shader skip, `端口: <port>` copy, and `导出文本`/`导出Markdown`.
- [Build interactive shadcn-svelte UI prototype for multi-server mod list](./issues/05-prototype-mod-list-ui.md): Validated Variant B prototype against real `temp/11.7z` NeoForge 1.21.1 mods + companion Fabric/Forge servers.

## Not yet specified

None — all in-scope decisions are resolved and captured in [ADR-0001](../../adr/ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](../../adr/ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), and [SPEC-0001](../../spec/SPEC-0001-nff-mod-list.md).

## Out of scope

- **Pure client-only modpack ingestion (deferred post-v1)**: Client packs live on a separate machine; v1 ingests only server `mods/` directories while keeping the data schema extensible for future client-only sources.
- **Production build, CI/CD, and live Cloudflare deployment**: Executed after this wayfinder map delivers the verified prototype, ADRs, and specs.
- **Public multi-tenant player onboarding, live MC server ping/status, and user accounts**: Site is a read-only personal/friends mod directory.
