---
status: accepted
---

# ADR-0003: Hybrid Server Composition in Config and Grouped Catalog Display

Related: [GitHub #3](https://github.com/NaifenServer/nff-mod-list/issues/3), [GLOSSARY.md](../../GLOSSARY.md), [SPEC-0003](../spec/SPEC-0003-hybrid-server-support.md), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](./ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md)

Model each Hybrid Server as a single entry in `data/servers.jsonc` or as one auto-discovered raw inventory whose Host folder has `mods/` and/or `plugins/`. The Host exporter (`mc-mod-metadata-exporter.exe`) discovers one target per server folder, scans both directories into one `RawInventoryRequest` with per-item internal `kind: "mod" | "plugin"` tags, and includes `kind` in `inventoryHash`; `data/servers.jsonc` remains an optional overlay (multi-source entries with `sources`, or concise single-loader `loader` shorthand) and explicit `modsDir`/`pluginsDir` entries remain supported. Compose the per-item tags into one `ServerCatalog`, tagging each entry with `kind: "mod" | "plugin"` (defaulting plugin `side` to `server_only` unless overridden), and present the merged server in the UI using the finalized grouped collapsible sections layout with a hover/focus/active-revealed sidebar proportion bar (refined Variant C derived from Variant B) and blue (`mod`) / purple (`plugin`) semantic color accents, while pure single-loader servers render a flat list with no section header. No frontend visual changes are required.

## Considered Options

- **Keep separate `-mods`/`-plugins` exporter targets and require `data/servers.jsonc` multi-source entries**: Previously chosen to avoid touching the Windows Host exporter, but rejected after auto-discovery because it leaked Host directory layout into server identity, produced split entries, and required manual config for `ISG1.3`. The single mixed inventory carries internal per-item `kind` tags, while legacy split inventories remain accepted as a fallback.
- **Frontend heuristic merging of separate server entries by name or ID suffix (`-mods` / `-plugins`)**: Rejected as brittle, leaking Host directory layout into UI logic, and breaking server port, sync timestamp, and export consistency.
- **Alternative UI layouts evaluated in the issue #3 prototype (Variant A header segmented tabs, original Variant C dual-column split view, Variant D sidebar tree sub-nodes)**: Rejected in favor of the refined Variant C (grouped collapsible sticky sections + hover/focus/active-revealed sidebar proportion bar) so users retain one flat sidebar entry per server, see neutral monochrome styling at rest, and read both Mods and Plugins in a single continuous scroll without hidden tabs or cramped split panes.

## Consequences

- New Host scans export one raw inventory per server folder with per-item `kind` tags, so a both-directories folder appears as one Hybrid Server without split exports. Legacy `<base>-mods`/`<base>-plugins` raw inventories remain supported as a fallback, with a tagged single `raw/<base>.json` taking precedence over stale split objects (stale objects are not auto-deleted).
- `inventoryHash` changes when `kind` is added, causing one resync after upgrading the exporter. Deploy the Worker schema before rescanning with the new exporter: an older Worker ignores unknown `kind` fields and would treat plugins in a mixed inventory as mod-kind items until upgraded.
- Backward-compatible `PublishedCatalog` schema (`schemaVersion: 1` with additive `loaders` on `ServerCatalog` and `kind`/`loader` on `ModItem`); no frontend visual changes.
- `data/servers.jsonc` for `ISG1.3` omits explicit split `sources`, letting the Worker derive `Forge` + `Paper` from JAR hints; changes take effect on the next `POST /api/sync` or `/api/rebuild` with 0 external API calls.
- Pure single-loader servers remain concise (existing `loader` string shorthand stays valid), explicit multi-source `sources` overrides still win when provided, and pure single-loader servers render without hybrid section chrome.
