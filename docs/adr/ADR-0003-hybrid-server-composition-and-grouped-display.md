---
status: superseded
superseded-by: ADR-0006-single-inventory-hybrid-server-composition.md
---

# ADR-0003: Hybrid Server Composition in Config and Grouped Catalog Display

Related: [GitHub #3](https://github.com/NaifenServer/nff-mod-list/issues/3), [GLOSSARY.md](../../GLOSSARY.md), [SPEC-0003](../spec/SPEC-0003-hybrid-server-support.md), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](./ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md)

Model each Hybrid Server as a single entry in `data/servers.jsonc` declaring multiple `sources` (`{ inventoryId, kind: "mod" | "plugin", loader }`) while keeping the Host exporter (`mc-mod-metadata-exporter.exe`) and `POST /api/sync` single-directory contract unchanged. Compose those per-directory `raw/<inventoryId>.json` snapshots into one `ServerCatalog` during `rebuildPublishedCatalog`, tagging each entry with `kind: "mod" | "plugin"` (defaulting plugin `side` to `server_only` unless overridden), and present the merged server in the UI using the finalized grouped collapsible sections layout with a hover/focus/active-revealed sidebar proportion bar (refined Variant C derived from Variant B) and blue (`mod`) / purple (`plugin`) semantic color accents, while pure single-loader servers render a flat list with no section header.

## Considered Options

- **Multi-directory scanning inside `mc-mod-metadata-exporter.exe` into a single `RawInventoryRequest`**: Rejected to avoid cross-repository breaking changes to the Windows Host exporter and to preserve independent per-directory `inventoryHash` no-op fast paths.
- **Frontend heuristic merging of separate server entries by name or ID suffix (`-mods` / `-plugins`)**: Rejected as brittle, leaking Host directory layout into UI logic, and breaking server port, sync timestamp, and export consistency.
- **Alternative UI layouts evaluated in the issue #3 prototype (Variant A header segmented tabs, original Variant C dual-column split view, Variant D sidebar tree sub-nodes)**: Rejected in favor of the refined Variant C (grouped collapsible sticky sections + hover/focus/active-revealed sidebar proportion bar) so users retain one flat sidebar entry per server, see neutral monochrome styling at rest, and read both Mods and Plugins in a single continuous scroll without hidden tabs or cramped split panes.

## Consequences

- Zero breaking changes to `mc-mod-metadata-exporter.exe` or `POST /api/sync`.
- Backward-compatible `PublishedCatalog` schema (`schemaVersion: 1` with additive `loaders` on `ServerCatalog` and `kind`/`loader` on `ModItem`).
- Updating `data/servers.jsonc` to merge `ISG1.3-mods` and `ISG1.3-plugins` under one `ISG1.3` entry takes effect on the next `POST /api/rebuild` with 0 external API calls.
- Pure single-loader servers remain concise (existing `loader` string shorthand stays valid) and render without hybrid section chrome.
