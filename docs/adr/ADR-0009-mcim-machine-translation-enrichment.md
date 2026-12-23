---
status: accepted
---

# ADR-0009: MCIM Machine-Translated Mod Descriptions

Related: [GLOSSARY.md](../../GLOSSARY.md), [SPEC-0001 §5.2](../spec/SPEC-0001-nff-mod-list.md#52-workers-free-plan-budget--chunking), [API Research](../research/01-mod-enrichment-apis.md), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [ADR-0002](./ADR-0002-layered-r2-cache-git-overrides-and-side-precedence.md), [ADR-0007](./ADR-0007-locale-catalog-split-and-external-mod-text-import.md)

Enrich Mod descriptions with optional `zh-CN` Machine Translation from MCIM using batched translation requests. Call `POST https://mod.mcimirror.top/translate/modrinth` with `{"project_ids":[...]}` and `POST https://mod.mcimirror.top/translate/curseforge` with `{"modids":[...]}`, sending the exact registered `User-Agent: nff-mod-list/0.1.0`. Modrinth project descriptions take precedence over CurseForge summaries; translate a CurseForge summary only when the Mod has no Modrinth project. Accept a translation only when `translated` is non-empty and the whitespace-normalized `original` matches the current description. Cache accepted results in `translation` alongside `translationChecked`, and write `translationVersion: 1` into `raw/<serverId>.json` only when every Mod in the inventory has `translationChecked === true`. MCIM failures are non-blocking: affected records stay `translationChecked: false` for retry, and a previously cached matching translation survives a transient failure. A translation-only retry reuses cached metadata without re-calling Modrinth or CurseForge metadata APIs. Crowdin Locale Catalog entries (`src/i18n/locales/<locale>/mods.json`) take client-side precedence over MCIM machine translations per [SPEC-0001 §3.4](../spec/SPEC-0001-nff-mod-list.md#34-locale-catalogs-srci18nlocaleslocale), and `POST /api/rebuild` composes cached translations with zero external requests.

## Considered Options

- **Per-Mod MCIM translation requests**: Rejected because one external `fetch()` per Mod exceeds the Workers Free subrequest budget on cold start; the batch endpoints above stay within one request per Modrinth/CurseForge batch.
- **Re-calling metadata APIs on translation-only retries**: Rejected because cached metadata is already authoritative; retrying only missing translations preserves cache state and avoids wasted external subrequests.
- **Replacing `description` with the machine translation**: Rejected because machine translation is supplemental and must stay at step 3 behind Crowdin Locale Catalog entries and directly fetched descriptions, never replacing the original `description` field.

## Consequences

- `PublishedCatalog` carries `translatedDescription` as an optional field separate from `description`; an empty or stale translation is not cached.
- Missing translations retry on the next sync until `translationChecked` is true for every Mod, after which the inventory fast path accepts unchanged inventories.
- A successful metadata lookup that finds no match preserves existing cached metadata rather than clearing it, so a retry cannot degrade previously enriched records.
- MCIM outages delay translation completion without blocking Mod metadata enrichment or catalog publication of cached fields.
- `POST /api/rebuild` composes `translatedDescription` from R2 cache with zero external requests, matching the zero-API-call rebuild guarantee from ADR-0002.
