---
id: 03
title: Decide host-to-Worker sync protocol, diff-enrichment pipeline, and R2 data layout
label: wayfinder:grilling
status: closed
assignee: user+agent
blocked_by:
  - 01-research-mod-enrichment-apis.md
  - 02-research-jar-metadata-and-windows-exporter.md
---

## Question

Settle the end-to-end data pipeline decisions: (1) exact payload and auth of the Windows Server scheduled task POST to the Cloudflare Worker (hashes only vs hashes + tiny jar manifest fallback), (2) Worker diff comparison, global R2 hash cache, and cold-start chunking strategy under the user's Cloudflare Workers plan (Free vs Paid), (3) precedence and reconciliation rules for granular Side Requirement badges when Modrinth, CurseForge, and jar metadata disagree or are missing, and (4) canonical R2 JSON schema for servers and mods with forward-compatible extension points for future client-only modpacks.

## Context Note

- User clarified (2026-12-10): External APIs (Modrinth, CurseForge, `mcmod.cn`) only need to resolve cached metadata and external page links once per mod; a cached mod-and-link lookup table stored in R2 is read directly on sync/load rather than calling upstream APIs repeatedly.
- Observations from `temp/11.7z`: filenames may contain `[中文名] ` prefixes (e.g., `[JEI物品管理器] jei-1.21.1-neoforge-19.64.0.455.jar`), and `mods/` folders may contain non-`.jar` files (e.g., shaderpack `.zip` `Photon-Noxy-0.4.49.zip`).
- User clarified (2026-12-10, Q4 & shader handling):
  - Non-mod files (such as shaderpack `.zip` files) should be skipped silently without user-facing warning banners.
  - Mod metadata (description, icon, category, `zh-CN` name, external links, side) must be easily human-editable and cacheable (e.g., cached auto-enriched R2 store layered with a human-editable override file/table that takes precedence).

## Resolution

Locked via architecture grilling (2026-12-10), recorded in [ADR-0001](../../../adr/ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](../../../adr/ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), and [SPEC-0001-nff-mod-list.md](../../../spec/SPEC-0001-nff-mod-list.md):

- **Windows Server Host scanner**: Tiny single-file compiled Go/Rust `.exe` (`nff-mod-scanner.exe`, ~5 MB RAM, `<1s` incremental scan using a local `(size, mtime)` cache). Silently skips non-`.jar` files (e.g., shaderpack `.zip`), computes `SHA-512` and normalized CurseForge `Murmur2`, reads lightweight embedded JAR metadata (`modId`, `displayName`, `version`, side hints across Fabric/NeoForge/Forge/Quilt/Paper), and posts to the Worker over HTTPS (`POST /api/sync`) with `Authorization: Bearer <SYNC_TOKEN>`.
- **Cloudflare Workers Free + R2**: Runs on Cloudflare Workers Free (50 external subrequests, 10 ms CPU per invocation) + R2 Free Tier. Unchanged `inventoryHash` returns early on 1 R2 read with 0 external calls. Cold starts or large diffs enrich up to 50 uncached mods per request (`status: "partial", remaining`), with the scanner looping until completion so every invocation stays well below Free plan limits.
- **Human-editable overrides & server config**: Git-tracked JSONC files (`data/servers.jsonc` and `data/overrides.jsonc`) published to R2 by GitHub Actions on push, triggering a zero-API-call catalog rebuild (`POST /api/rebuild`). Overrides always take precedence over auto-cached enrichment.
- **Chinese names, descriptions & `mcmod.cn` links**: Pre-built sharded R2 Community Index (`index/zh-mcmod/{bucket}.json`, refreshed by GitHub Actions from HMCL/PCL2/`minecraft-mods-database`) provides instant zero-external-call `nameZh` and `mcmod.cn` links, merged with Modrinth/CurseForge metadata (plus optional MCIM `zh-CN` descriptions) and site search-URL fallbacks when unmapped.
- **Side Requirement precedence**: `Mod Override` > `Modrinth (client_side + server_side)` > `JAR manifest hints (Fabric environment / Forge-NeoForge displayTest & clientSideOnly / Paper plugin.yml -> 服务端)` > `未知端侧`.
