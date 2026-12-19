---
status: accepted
---

# ADR-0006: Single-Inventory Hybrid Server Composition with Per-Item Kind Tags

Related: [GLOSSARY.md](../../GLOSSARY.md), [SPEC-0003](../spec/SPEC-0003-hybrid-server-support.md), [SPEC-0001](../spec/SPEC-0001-nff-mod-list.md), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](./ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), [ADR-0003](./ADR-0003-hybrid-server-composition-and-grouped-display.md), [ADR-0005](./ADR-0005-auto-discovered-servers-with-manual-overlays.md)

Supersedes [ADR-0003](./ADR-0003-hybrid-server-composition-and-grouped-display.md) for exporter-facing hybrid composition while retaining its grouped UI decision. Scan one raw inventory per server folder: the Host exporter (`mc-mod-metadata-exporter.exe`) discovers one target per server folder, scans both `mods/` and `plugins/` into one `RawInventoryRequest`, tags each item with per-item `kind: "mod" | "plugin"`, and includes `kind` in `inventoryHash` over sorted `(kind, filename, sha512)` triples. `data/servers.jsonc` remains an optional overlay (concise single-loader `loader` shorthand or explicit multi-source `sources`), legacy `-mods`/`-plugins` snapshots and explicit `modsDir`/`pluginsDir` exporter entries remain supported as a fallback, a tagged base `raw/<base>.json` takes precedence over stale split objects, and tagged split inventories still group into `<base>`. Compose those per-item tags into one `ServerCatalog` during `rebuildPublishedCatalog`, tagging each entry with `kind: "mod" | "plugin"` (defaulting plugin `side` to `server_only` unless overridden). Keep the grouped UI Variant C decision from ADR-0003 unchanged: the finalized grouped collapsible sections layout with a hover/focus/active-revealed sidebar proportion bar (refined Variant C derived from Variant B) and blue (`mod`) / purple (`plugin`) semantic color accents, while pure single-loader servers render a flat list with no section header.

## Considered Options

- **Keep one exporter target per `mods/` and `plugins/` directory and require `data/servers.jsonc` multi-source entries (ADR-0003)**: Superseded because auto-discovered servers would otherwise split one Hybrid Server into separate `-mods` and `-plugins` entries and require manual config; one raw inventory per server folder with per-item `kind` tags composes into one server while keeping legacy split inventories as a fallback.
- **Frontend heuristic merging of separate server entries by name or ID suffix (`-mods` / `-plugins`)**: Rejected as brittle, leaking Host directory layout into UI logic, and breaking server port, sync timestamp, and export consistency.
- **Alternative UI layouts evaluated in the issue #3 prototype (Variant A header segmented tabs, original Variant C dual-column split view, Variant D sidebar tree sub-nodes)**: Rejected in favor of the refined Variant C (grouped collapsible sticky sections + hover/focus/active-revealed sidebar proportion bar) so users retain one flat sidebar entry per server, see neutral monochrome styling at rest, and read both Mods and Plugins in a single continuous scroll without hidden tabs or cramped split panes.

## Consequences

- New Host scans export one raw inventory per server folder with per-item `kind` tags, so a both-directories folder appears as one Hybrid Server without split exports. Legacy `<base>-mods`/`<base>-plugins` raw inventories remain supported as a fallback, with a tagged single `raw/<base>.json` taking precedence over stale split objects (stale objects are not auto-deleted); tagged split inventories still group into `<base>`.
- `inventoryHash` changes when `kind` is added, causing one resync after upgrading the exporter. Deploy the Worker schema before rescanning with the new exporter: an older Worker ignores unknown `kind` fields and would treat plugins in a mixed inventory as mod-kind items until upgraded.
- Backward-compatible `PublishedCatalog` schema (`schemaVersion: 1` with additive `loaders` on `ServerCatalog` and `kind`/`loader` on `ModItem`); grouped UI presentation carried over from ADR-0003.
- `data/servers.jsonc` for `ISG1.3` omits explicit split `sources`, letting the Worker derive `Forge` + `Paper` from JAR hints; changes take effect on the next `POST /api/sync` or `/api/rebuild` with 0 external API calls.
- Pure single-loader servers remain concise (existing `loader` string shorthand stays valid), explicit multi-source `sources` overrides still win when provided, and pure single-loader servers render without hybrid section chrome.
