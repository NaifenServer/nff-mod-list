---
status: accepted
---

# ADR-0001: Host Scanner Binary and Workers Free Chunked Enrichment

Related: [TIX-0001](../tix/TIX-0001-nff-mod-list/map.md), [SPEC-0001](../spec/SPEC-0001-nff-mod-list.md), [API Research](../research/01-mod-enrichment-apis.md), [JAR & Exporter Research](../research/02-jar-metadata-and-windows-exporter.md)

Split mod collection and enrichment between a standalone single-file compiled native binary (`mc-mod-metadata-exporter.exe`, maintained separately at `https://github.com/MaxHasBeenUsed/mc-mod-metadata-exporter`) on the Windows Server Host and a Cloudflare Worker running on the **Workers Free** plan backed by R2. The host exporter maintains a local `(path, size, mtime)` cache, silently skips non-`.jar` files, reads only embedded JAR metadata via the ZIP Central Directory alongside `SHA-512` and CurseForge `Murmur2` hashes, and loops `POST /api/sync` in bounded batches of up to 50 uncached mods (`status: "partial"`) when the Worker encounters cold starts or large diffs.

## Considered Options

- **Pure PowerShell script or filename-only export**: Rejected because PowerShell lacks a built-in TOML parser for `mods.toml`/`neoforge.mods.toml`, performs slow `Int64`-masked Murmur2 math (or triggers `csc.exe` startup overhead via `Add-Type`), and filename-only parsing breaks on non-standard names such as `[JEI物品管理器] jei-...jar`.
- **Live `mcmod.cn` Worker scraping (`MCMod-Search-API` style)**: Rejected because one HTTP scrape per mod exceeds Workers Free's 50-subrequest limit on cold start and exposes Cloudflare egress IPs to WAF/rate-limit blocks.
- **Cloudflare Workers Paid ($5/mo) monolithic sync**: Rejected for v1 to keep hosting at $0; chunking uncached enrichment across scanner requests plus pre-built sharded R2 community indexes fits well within Free's 50 external subrequests and 10 ms CPU limits.
- **GitHub Actions-only sync**: Rejected because the game host would need git credentials or R2 keys and wait on CI runner cold starts instead of near-instant Worker diff checks.

## Consequences

- Steady-state syncs with no mod changes finish in a single R2 read and zero external API calls.
- Cold-start enrichment of 200+ mods requires several sequential `POST /api/sync` round-trips driven automatically by the scanner binary.
- A lightweight GitHub Actions job is required to build/refresh the sharded community `zh-mcmod` index in R2, keeping live Worker CPU well under 10 ms.
