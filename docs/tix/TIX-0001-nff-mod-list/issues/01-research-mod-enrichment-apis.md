---
id: 01
title: Research Modrinth, CurseForge, and mcmod.cn enrichment APIs
label: wayfinder:research
status: closed
assignee: agent
blocked_by: []
---

## Question

Investigate primary sources for Modrinth API v2 (`POST /v2/version_files`, `GET /v2/projects`), CurseForge Core API v1 (`POST /v1/fingerprints/432`, API key application, distribution opt-out and terms), and `mcmod.cn` lookup approaches (`TixXin/MCMod-Search-API` PHP scraper/scoring algorithm vs porting to TypeScript on Cloudflare Workers vs community Chinese mod-name/mcmod mapping datasets such as MCIM / PCL2 / HMCL / Modrinth-zh). Capture exact endpoints, batch limits, auth/headers, rate limits, returned fields (especially `client_side`/`server_side`, icons, categories, `zh-CN` names, URLs), and Cloudflare Workers Free (50 external subrequests, 10ms CPU) vs Paid (10,000 subrequests) compatibility.

## Resolution

Findings recorded in [01-mod-enrichment-apis.md](../../../research/01-mod-enrichment-apis.md).

- **Modrinth API v2 (`https://api.modrinth.com/v2`)**: Unauthenticated for public reads (custom `User-Agent` required; 300 req/min per IP). `POST /v2/version_files` (`sha512`) + `GET /v2/projects?ids=[...]` return `project_id`, `slug`, `title`, `description`, `icon_url`, `categories`, `client_side`/`server_side`, and `environment`.
- **CurseForge Core API v1 (`https://api.curseforge.com`)**: Requires `x-api-key` via CurseForge Console (`9000208346`). `POST /v1/fingerprints/432` (normalized Murmur2 seed 1) and `POST /v1/mods` return `id`, `slug`, `name`, `summary`, `logo`, `categories`, and `links.websiteUrl`. `allowModDistribution: false` blocks file downloads only, not metadata; however, CurseForge **does not** expose `client_side`/`server_side` metadata.
- **`mcmod.cn` & Chinese localization**: `TixXin/MCMod-Search-API` scrapes `search.mcmod.cn` via PHP `cURL` + HTML DOM parsing/scoring; running live per-mod scrapes from Cloudflare Workers risks WAF/403 blocks and blows the Free 50-subrequest limit. Pre-compiling an R2 lookup index from `HMCL-dev/HMCL` (`mod_data.txt`), `Hex-Dragon/PCL2` (`ModData.txt`), and `Voxelum/minecraft-mods-database` (`files-v1/*.json`), optionally paired with MCIM (`mod.mcimirror.top`) for descriptions, avoids per-mod runtime scraping.
- **Cloudflare Workers & R2 limits**: Unchanged syncs cost 1 R2 read and 0 external subrequests. Steady-state small diffs fit Workers Free (50 external subrequests, 10 ms CPU). Cold-start enrichment of 150–300 mods fits Modrinth+CurseForge batching (~6–16 subrequests) only if `mcmod.cn` is served from a pre-built R2 index or chunked/run on Workers Paid (10,000 subrequests, 30s–5m CPU).
