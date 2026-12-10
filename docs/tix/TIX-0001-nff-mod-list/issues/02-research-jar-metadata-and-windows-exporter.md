---
id: 02
title: Research cross-loader jar metadata formats and minimal Windows Server scanning
label: wayfinder:research
status: closed
assignee: agent
blocked_by: []
---

## Question

Investigate primary specs for mod metadata embedded inside `.jar` files across Fabric (`fabric.mod.json`), NeoForge (`META-INF/neoforge.mods.toml`), Forge (`META-INF/mods.toml`), Quilt (`quilt.mod.json`), and Bukkit/Paper (`plugin.yml`, `paper-plugin.yml`) — specifically mod ID, display name, version, and side/environment declarations. Verify the exact CurseForge Murmur2 fingerprint algorithm (whitespace byte filtering + seed `1`) and compare minimal-resource Windows Server scheduled task implementations (built-in PowerShell 5.1/7 vs tiny compiled binary) for scanning multiple server `mods/` folders with negligible CPU/RAM.

## Resolution

Findings recorded in [02-jar-metadata-and-windows-exporter.md](../../../research/02-jar-metadata-and-windows-exporter.md).

- **Cross-loader `.jar` metadata**: Fabric (`fabric.mod.json`) provides `id`, `name`, `version`, `icon`, `environment` (`"*"`/`"client"`/`"server"`). NeoForge (`META-INF/neoforge.mods.toml` for 1.20.5+) and Forge (`META-INF/mods.toml`) use `[[mods]]` (`modId`, `displayName`, `version`) plus `[[dependencies.<modId>]]` `side` (`"BOTH"`/`"CLIENT"`/`"SERVER"`), and require reading `META-INF/MANIFEST.MF` `Implementation-Version` when `version = "${file.jarVersion}"`; `clientSideOnly`/`displayTest` were deprecated/removed in NeoForge 1.21+. Quilt (`quilt.mod.json`) uses `quilt_loader.id/version/metadata` and expresses sides via `entrypoints`/`mixin[].environment` or `fabric.mod.json` (no `minecraft.json` `dedicated_server` field exists). Bukkit/Paper (`plugin.yml`, `paper-plugin.yml`) are always server-only.
- **CurseForge Murmur2**: Normalized 32-bit unsigned MurmurHash2 (`seed = 1`, `m = 0x5bd1e995`, `r = 24`) over raw bytes skipping ASCII whitespace (`9`, `10`, `13`, `32`).
- **Windows Server scanner**: Pure PowerShell lacks a built-in TOML parser and incurs `Int64`/slow Murmur2 or `Add-Type` `csc.exe` overhead (blocked under Constrained Language Mode). A tiny single-file native binary (Go ~5–15 MB RAM, Rust ~1–4 MB RAM, or C# NativeAOT ~8–20 MB RAM) using ZIP Central Directory reads and `(size, mtime)` incremental caching scans hundreds of JARs in milliseconds with zero runtime dependencies.
