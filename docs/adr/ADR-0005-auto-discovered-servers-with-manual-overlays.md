---
status: accepted
---

# ADR-0005: Auto-Discovered Servers with Manual Overlays

Related: [GLOSSARY.md](../../GLOSSARY.md), [SPEC-0001](../spec/SPEC-0001-nff-mod-list.md), [SPEC-0003](../spec/SPEC-0003-hybrid-server-support.md), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](./ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), [ADR-0003](./ADR-0003-hybrid-server-composition-and-grouped-display.md)

Partially superseded by [ADR-0007](./ADR-0007-locale-catalog-split-and-external-mod-text-import.md): server display names live in locale `servers.json` keyed by server `id` rather than `data/servers.jsonc`; auto-discovery, loader-hint inference, and overlay mechanics remain in effect.

Derive the server registry from R2 `raw/<inventoryId>.json` snapshots listed during `rebuildPublishedCatalog`, grouping `<base>-mods` and `<base>-plugins` inventories into one Hybrid Server and inferring loaders from JAR metadata hints. Treat `data/servers.jsonc` as an optional ordered overlay keyed by server `id` whose present fields win over discovered defaults (including `hidden` and explicit `sources`), while `data/overrides.jsonc` continues to override per-Mod enrichment fields. Auto-derived servers not named in the overlay are appended in id order.

## Considered Options

- **Keep `data/servers.jsonc` as a complete allowlist**: Rejected because a newly scanned Host folder uploads `raw/<id>.json` but stays invisible until someone manually commits a config entry and CI republishes config.
- **Write discovered servers back into Git from the Worker**: Rejected because the Worker has no Git credentials, and automatic topology state belongs in R2 while curated metadata stays in Git.
- **Require new exporter metadata before discovery**: Rejected because the existing exporter contract (`serverId`, `inventoryHash`, `scannedAt`, `mods`) already identifies servers and carries JAR loader hints; additional metadata can be added later without blocking auto-add.

## Consequences

- `POST /api/sync` for a previously unseen `serverId`, or `/api/rebuild` after a raw object appears, adds the server to `published/catalog.json` with no manual config.
- `data/servers.jsonc` entries become partial overrides; omitted fields inherit discovered values, and `hidden: true` hides an auto-discovered server.
- Auto-derived metadata is bounded by the exporter payload: `mcVersion` defaults to `Unknown`, `port` to `null`, and standalone plugin-only directories rely on `paper` JAR hints; add overlays for accurate values.
- Stale `raw/<id>.json` objects are not deleted automatically; hide removed servers with `hidden: true` until an explicit cleanup mechanism exists.
