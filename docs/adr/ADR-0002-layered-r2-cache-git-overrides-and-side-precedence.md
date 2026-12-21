---
status: accepted
---

# ADR-0002: Layered R2 Cache, Git-Tracked Overrides, and Side Precedence

Related: [TIX-0001](../tix/TIX-0001-nff-mod-list/map.md), [SPEC-0001](../spec/SPEC-0001-nff-mod-list.md), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md)

Partially superseded by [ADR-0007](./ADR-0007-locale-catalog-split-and-external-mod-text-import.md): display text moved out of `data/*.jsonc` into Locale Catalogs, and `data/servers.jsonc` no longer owns server display names; the R2 cache layering, override precedence, and zero-API-call rebuild decisions remain in effect.

Compose the read-only Published Catalog in R2 from three ordered layers — (1) auto-enriched Modrinth/CurseForge hash cache, (2) pre-built sharded Community Index (`index/zh-mcmod/{bucket}.json`), and (3) Git-tracked JSONC configuration (`data/servers.jsonc` and `data/overrides.jsonc`) published by CI — where human-authored overrides always win over automatic enrichment and trigger a zero-API-call catalog rebuild (`POST /api/rebuild`). Lock Side Requirement resolution to `Mod Override` > `Modrinth (client_side + server_side)` > `JAR manifest hints` > `未知端侧`.

## Considered Options

- **Live R2 admin editor or D1 database**: Rejected because Git-tracked JSONC files provide built-in history, editor comments, easy diffs, and zero extra database or auth surface for a personal/friends tool.
- **JAR-manifest-first side inference**: Rejected because NeoForge 1.21+ deprecated/removed `displayTest` and `clientSideOnly` from `neoforge.mods.toml`, and CurseForge Core API v1 exposes no client/server side fields at all, making Modrinth the highest-signal automated source.

## Consequences

- Automatic enrichment never overwrites manual fixes (`nameZh`, `description`, `iconUrl`, `categories`, `side`, or external links).
- Changing server ports/names or fixing a mod override requires editing `data/*.jsonc` and pushing to GitHub, after which CI updates R2 and rebuilds `published/catalog.json` within seconds without calling external mod APIs.
- Mods hosted only on CurseForge without Modrinth or JAR side declarations default safely to `未知端侧` until annotated in `data/overrides.jsonc`.
