---
status: accepted
---

# ADR-0008: Uncached Sync Batch Ceiling of 100 Mods

Related: [SPEC-0001 §5.2](../spec/SPEC-0001-nff-mod-list.md#52-workers-free-plan-budget--chunking), [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md), [API Research](../research/01-mod-enrichment-apis.md)

Supersede the [ADR-0001](./ADR-0001-host-scanner-and-workers-free-chunked-enrichment.md) batch-size clause of up to 50 uncached mods per `POST /api/sync` invocation with a ceiling of 100 uncached mods (`MAX_UNCACHED_PER_SYNC = 100`). ADR-0001 owns the host-scanner and chunked-enrichment decision; this ADR replaces only its 50-mod batch-size clause.

## Considered Options

- **Retain the 50-mod batch ceiling**: Rejected because 100 uncached mods still fits the Workers Free budget and halves the number of sync round-trips on cold starts.
- **Raise the ceiling beyond 100 mods**: Rejected because larger batches increase per-invocation CPU and upstream request-body pressure without meaningful gains, and a 100-mod batch already stays far below the Free subrequest cap.

## Consequences

- Each 100-uncached-mod batch uses one Modrinth `POST /v2/version_files` chunk, one `GET /v2/projects` chunk, CurseForge `POST /v1/fingerprints/432` chunks of 50 (two per 100 mods), and batched MCIM translation calls (at most one per supported platform per batch), staying far below the Workers Free limit of 50 external subrequests per invocation.
- SPEC-0001 §5.2 and its architecture diagram and acceptance criteria describe the same 100-mod ceiling.
- ADR-0001 remains in force for all decisions except the superseded 50-mod batch-size clause; its body is not rewritten.
