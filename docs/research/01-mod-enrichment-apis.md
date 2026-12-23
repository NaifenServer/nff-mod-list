# Research: Mod Enrichment APIs & Cloudflare Workers Constraints

**Issue:** [01-research-mod-enrichment-apis.md](../tix/TIX-0001-nff-mod-list/issues/01-research-mod-enrichment-apis.md) **Scope:** Primary-source investigation of Modrinth API v2, CurseForge Core API v1, `mcmod.cn` lookup approaches (`TixXin/MCMod-Search-API` vs. community mapping datasets/APIs), and Cloudflare Workers Free vs. Paid limits for enriching 150–300 mods.

---

## 1. Modrinth API v2

- **Base URL:** `https://api.modrinth.com/v2` ([Modrinth API Docs](https://docs.modrinth.com/api/))
- **Authentication & `User-Agent`:** Public project and version endpoints do not require an authentication token, but Modrinth **requires** a uniquely identifying `User-Agent` header containing application name, version, and contact info (e.g., `nff-mod-list/1.0.0 (contact@example.com)`). Generic HTTP library defaults (`okhttp/4.9.3`, `python-requests/...`) are liable to be blocked ([Modrinth API Docs](https://docs.modrinth.com/api/)).
- **Rate Limits:** Fixed at **300 requests per minute per IP address**, regardless of authentication status ([Modrinth API Docs](https://docs.modrinth.com/api/)). Every response exposes:
  - `X-Ratelimit-Limit`
  - `X-Ratelimit-Remaining`
  - `X-Ratelimit-Reset` (seconds until reset) Exceeding the limit returns HTTP `429 Too Many Requests`. On shared-egress platforms like Cloudflare Workers, IP-level rate limits make batching and caching essential.

### Key Endpoints

1. **Get versions from hashes (`POST /v2/version_files`)** ([Modrinth API – Get versions from hashes](https://docs.modrinth.com/api/operations/versionsfromhashes/))
   - **Request Body (`application/json`):**

     ```json
     {
       "hashes": ["..."],
       "algorithm": "sha512"
     }
     ```

     `algorithm` accepts `"sha1"` or `"sha512"`.
   - **Response (`200 OK`):** JSON map keyed by the matched input hash, where each value is a `Version` object containing:
     - `id` (base62 version ID), `project_id` (base62 project ID), `author_id`
     - `version_number`, `name`, `changelog`, `date_published`, `downloads`
     - `version_type` (`"release"` | `"beta"` | `"alpha"`)
     - `loaders` (`string[]`, e.g., `["fabric", "neoforge"]`)
     - `game_versions` (`string[]`)
     - `files` (`Array<{ hashes: Record<string, string>, url: string, filename: string, primary: boolean }>`)
     - `dependencies` (`Array<...>`)
   - **Batch Limits:** The Modrinth documentation does not declare a strict numeric maximum for `hashes` in `POST /v2/version_files`; standard HTTP request-body limits and backend query constraints apply, so chunking around 100–200 hashes per call is a safe practical bound ([Modrinth API Docs](https://docs.modrinth.com/api/operations/versionsfromhashes/)).

2. **Get multiple projects (`GET /v2/projects`)** ([Modrinth API – Get multiple projects](https://docs.modrinth.com/api/operations/getprojects/))
   - **Query Parameter:** `ids` — JSON-encoded array of base62 project IDs or slugs (e.g., `ids=["AABBCCDD","EEFFGGHH"]`). Base62 IDs are preferred for persistence because slugs can change ([Modrinth API Docs](https://docs.modrinth.com/api/)).
   - **Batch Limits:** No explicit item cap is documented on `GET /v2/projects`, but because `ids` is passed in the query string, URL length limits (typically 8 KB across HTTP servers/proxies) bound each call. Chunking 100–200 8-character IDs per request keeps URLs around ~1.5–2.5 KB.
   - **Fallback Single Endpoint:** `GET /v2/project/{id|slug}` ([Modrinth API – Get a project](https://docs.modrinth.com/api/operations/getproject/)).

3. **Relevant Returned Project Fields** ([Modrinth API – Get multiple projects](https://docs.modrinth.com/api/operations/getprojects/), [Modrinth Docs](https://docs.modrinth.com/)):
   - `id`, `slug`, `title`, `project_type` (`"mod"`, `"modpack"`, `"resourcepack"`, `"shader"`)
   - `description` (short 1–2 sentence summary; distinct from `body`, which holds the full Markdown page)
   - `icon_url` (CDN URL or `null`)
   - `categories` (`string[]`) and `additional_categories` (`string[]`)
   - `downloads`, `game_versions`, `loaders`
   - **Environment / Side Metadata:**
     - Legacy fields `client_side` and `server_side` (`"required"` | `"optional"` | `"unsupported"` | `"unknown"`).
     - Newer unified `environment` field (`"client_and_server"`, `"client_only"`, `"client_only_server_optional"`, `"singleplayer_only"`, `"server_only"`, `"server_only_client_optional"`, `"dedicated_server_only"`, `"client_or_server"`, `"client_or_server_prefers_both"`, `"unknown"`). Modrinth has deprecated `client_side`/`server_side` in favor of `environment`, though both remain visible in project responses for compatibility ([Modrinth API Docs](https://docs.modrinth.com/api/)).

---

## 2. CurseForge Core API v1

- **Base URL:** `https://api.curseforge.com` ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/))
- **Authentication:** Every request requires a valid API key in the `x-api-key` header ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/)). Missing, invalid, or rate-blocked keys return `403 Forbidden`.

### API Key Application & Terms

- **Application Process:** Documented in CurseForge Support article `9000208346` ([About the CurseForge API and How to Apply for a Key](https://support.curseforge.com/en/support/solutions/articles/9000208346-about-the-curseforge-api-and-how-to-apply-for-key)) and managed through the **CurseForge for Studios / Developer Console** ([console.curseforge.com](https://console.curseforge.com/)).
- Applicants submit project details, links, and intended use case and must agree to the **3rd Party Developers API Terms of Service**. Overwolf reviews requests based on project intent, impact on creator earnings, and policy compliance.
- **Caching & Terms Constraints:** Under the 3rd-party API Terms of Service, keys are granted for approved non-commercial or specific community integrations. Redistributing keys or hammering the API without caching violates policy and can result in key throttling or revocation (`403 Forbidden`) ([CurseForge Support #9000208346](https://support.curseforge.com/en/support/solutions/articles/9000208346-about-the-curseforge-api-and-how-to-apply-for-key)).

### Key Endpoints

1. **Fingerprint Matching (`POST /v1/fingerprints/432`)** ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/))
   - Game ID `432` targets Minecraft (`POST /v1/fingerprints/{gameId}`, alongside generic `POST /v1/fingerprints`).
   - **Request Body:** `{ "fingerprints": number[] }`, where each integer is a normalized MurmurHash2 (seed `1`, ignoring whitespace) of the `.jar` file.
   - **Response (`data`):**
     - `isCacheBuilt` (`boolean`)
     - `exactMatches` (`FingerprintMatch[]`, each containing `id` [modId], `file` [`File`], and `latestFiles` [`File[]`])
     - `exactFingerprints` (`number[]`)
     - `partialMatches` (`FingerprintMatch[]`), `partialMatchFingerprints` (`object`)
     - `installedFingerprints` (`number[]`), `unmatchedFingerprints` (`number[]`)

2. **Get Mods by IDs (`POST /v1/mods`)** ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/))
   - **Request Body:** `{ "modIds": number[], "filterPcOnly"?: boolean }`.
   - Returns `{ "data": Mod[] }` containing full metadata for the requested mod IDs.

3. **Rate Limits & Batch Behavior:**
   - CurseForge does not publish exact numeric requests-per-minute thresholds in its public REST reference, but enforces strict per-key quotas (`429 Too Many Requests` / `403 Forbidden` when exceeded).
   - Launcher and provisioning implementations (e.g., container/modpack tools) routinely chunk `POST /v1/mods` and `POST /v1/fingerprints/432` into batches of **50 items or fewer** per request and persist metadata in caches to avoid throttling.

### Returned Fields, Opt-Out Impact, and Side-Metadata Gap

- **`allowModDistribution` (`boolean | null`):** Controls whether third-party tools and launchers are permitted to redistribute or programmatically download mod files ([CurseForge REST API Docs](https://docs.curseforge.com/rest-api/)). When `false`, third-party clients cannot download or mirror the mod file via API (`downloadUrl` may be `null` or restricted), though project metadata (`id`, `slug`, `name`, `summary`, `logo`, `categories`, `links.websiteUrl`) remains usable for displaying info and linking back to CurseForge.
- **`Mod` Schema Fields:** `id`, `gameId`, `name`, `slug`, `summary`, `status`, `downloadCount`, `isFeatured`, `primaryCategoryId`, `categories` (`Category[]`), `classId`, `authors`, `logo` (`ModAsset` with URL/thumbnail), `screenshots`, `mainFileId`, `latestFiles` (`File[]`), `latestFilesIndexes` (`FileIndex[]`), `links` (`ModLinks`, including `websiteUrl`), `allowModDistribution`.
- **`File` & `FileIndex` Fields:** `id`, `modId`, `displayName`, `fileName`, `fileDate`, `fileLength`, `downloadUrl`, `hashes`, `gameVersions` (`string[]`), `sortableGameVersions` (`SortableGameVersion[]` with `gameVersionTypeId`), `dependencies`, `isServerPack` (`boolean`), `serverPackFileId` (`int64`), and `modLoader` (`ModLoaderType` enum in `FileIndex`: Any, Forge, Cauldron, LiteLoader, Fabric, Quilt, NeoForge).
- **Client/Server Side Gap:** Unlike Modrinth, CurseForge Core API v1 **does not expose `client_side`, `server_side`, or `environment` fields** on `Mod` or `File`. `gameVersionTypeId` classifies Minecraft version lines/loaders, and `isServerPack`/`serverPackFileId` identify dedicated modpack server archives—not whether an individual mod is client-only vs. server-required. Consequently, CurseForge-only mods lack authoritative API side metadata and must fall back to `.jar` manifest inspection, category heuristics, or manual overrides.

---

## 3. `mcmod.cn` Lookup Approaches

### 3.1 Inspecting `TixXin/MCMod-Search-API`

- **Repository:** [TixXin/MCMod-Search-API](https://github.com/TixXin/MCMod-Search-API)
- **Mechanism:** A lightweight PHP (>= 7.4) scraper exposed at `search_api.php?key={search_term}` (`GET`). It uses PHP `cURL` to request search result HTML from `search.mcmod.cn`, parses the DOM using `DOMDocument` / `simple_html_dom.php` (targeting result containers such as `.result-item`), and ranks candidates using a custom scoring algorithm ([TixXin/MCMod-Search-API](https://github.com/TixXin/MCMod-Search-API)).
- **Scoring & Output:**
  - The scoring function evaluates keyword match quality across Chinese name (`chinese_name`), English subtitle (`sub_name`), abbreviation (`abbr`), description completeness, and internal `mcmod_id` (giving weight to lower/older IDs and main mod entries).
  - Response JSON includes `success`, `search_term`, `timestamp`, `total_results`, `best_result` (`score`, `address` such as `https://www.mcmod.cn/class/2.html`, `title`, `description`, `snapshot_time`, and `data: { mcmod_id, abbr, chinese_name, sub_name }`), and `other_results`.
- **Porting to TypeScript on Cloudflare Workers — Feasibility & Risks:**
  - _Technical feasibility:_ Porting the HTTP fetch, HTML extraction (via Workers' native `HTMLRewriter` or a pure-JS HTML parser), and scoring math to TypeScript is straightforward.
  - _Operational fragility (High risk):_ `mcmod.cn` / `search.mcmod.cn` sits behind WAF/Cloudflare anti-bot protections that inspect IP reputation, TLS/browser fingerprints, and request velocity. Cloud/datacenter egress IPs (including Cloudflare Workers) commonly hit `403 Forbidden`, rate-limit blocks (`1015`/`1020`), or JavaScript/CAPTCHA `Managed Challenge` pages. In addition, scraping HTML per mod adds 1 external subrequest per mod, breaks if `search.mcmod.cn` alters its markup, and offers no official API stability guarantees.

### 3.2 Community Mapping Alternatives & Complements

| Approach / Source | What It Provides | Strengths | Limitations | Source |
| :-- | :-- | :-- | :-- | :-- |
| **MCIM (`mod.mcimirror.top`)** | Rust-backed Modrinth & CurseForge API/CDN mirror plus LLM-translated `zh-CN` descriptions (`POST /translate/modrinth` body `{"project_ids":[...]}`, `POST /translate/curseforge` body `{"modids":[...]}`) | Structured JSON (`project_id`/`modid`, `translated`, `original`, `translated_at`); avoids scraping `mcmod.cn`; request and caching policy in [SPEC-0001 §5.2](../spec/SPEC-0001-nff-mod-list.md#52-workers-free-plan-budget--chunking) | Community volunteer service (no SLA, cached results tracked by `sync_at`/`checked_at`; no proxy/rewrapping or file mirroring); translates _descriptions_, does **not** supply `mcmod.cn` IDs or canonical Chinese mod titles | [mcimirror.top](https://www.mcimirror.top/), [mcim-rust-api](https://github.com/mcmod-info-mirror/mcim-rust-api), [mcim-translate](https://github.com/mcmod-info-mirror/mcim-translate) |
| **HMCL `mod_data.txt`** | Semicolon-delimited offline mapping table bundled in HMCL (`parse_mcmod_data.py` updates from `mcmod.cn`) linking `mcmod_id`, internal `modid`, Chinese names, and CurseForge/Modrinth references | Zero live scraping at runtime; fast local/R2 lookup; maintained by HMCL community | Static snapshot that lags behind newly released mods unless periodically synced | [HMCL-dev/HMCL](https://github.com/HMCL-dev/HMCL) |
| **PCL2 `ModData.txt` / `ModData.db`** | Bundled localization/metadata table used with `ModComp.vb` for Chinese titles, descriptions, and CurseForge/Modrinth cross-referencing | Battle-tested across popular Chinese mods | Launcher-specific internal format; requires parsing into a clean JSON index | [Hex-Dragon/PCL2](https://github.com/Hex-Dragon/PCL2) |
| **`Voxelum/minecraft-mods-database`** | JSON hash buckets (`files-v1/*.json`) mapping SHA-1 file hashes to Modrinth project/version IDs, CurseForge project/file IDs, and internal `modid`s | Bridges Modrinth/CurseForge IDs with internal Forge/Fabric `modid`s needed to join against `mod_data.txt` | Does not include Chinese names directly; acts as the ID-bridge layer | [Voxelum/minecraft-mods-database](https://github.com/Voxelum/minecraft-mods-database) |

**Takeaway:** Rather than live-scraping `search.mcmod.cn` from Cloudflare Workers, a pre-compiled JSON mapping index stored in R2 (seeded from HMCL's `mod_data.txt` / `Voxelum` cross-references + local manual overrides) provides instant, zero-subrequest `zh-CN` names and `mcmod.cn` links. MCIM `/translate/*` can optionally supplement missing `zh-CN` summaries.

---

## 4. Cloudflare Workers Free vs. Paid Limits & R2 Free Tier

### Platform Limits Comparison

| Resource | Workers Free Plan | Workers Paid Plan ($5/mo base) | Source |
| :-- | :-- | :-- | :-- |
| **External Subrequests (`fetch()`)** | **50 per invocation** (note: internal CF service subrequests such as D1 reads have higher separate thresholds, e.g., 1,000) | **10,000 default** per invocation (configurable up to 10M via `[limits] subrequests`) | [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/) |
| **CPU Time per Invocation** | **10 ms** | **30 seconds default**, configurable up to **5 minutes max** (`[limits] cpu_ms`) | [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/) |
| **Memory / Concurrency** | 128 MB / 6 simultaneous outgoing connections | 128 MB / 6 simultaneous outgoing connections | [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/) |
| **Requests & Cron Triggers** | 100,000 req/day; 5 Cron Triggers per account | 10M req/month + 30M CPU ms/month included; 1,000 Cron Triggers per account | [Workers Limits](https://developers.cloudflare.com/workers/platform/limits/) |

### Cloudflare R2 Free Tier (Both Plans)

- **Storage:** 10 GB-months/month free
- **Class A Operations** (`PUT`, `POST`, `LIST`): 1,000,000/month free
- **Class B Operations** (`GET`, `HEAD`): 10,000,000/month free
- **Egress:** $0 (free) ([Cloudflare R2 Pricing](https://developers.cloudflare.com/r2/pricing/))

### Concrete Implications for 150–300 Mods (Cold-Start vs. Diff-Sync)

1. **Core API Metadata Fits Free Subrequests via Batching:**
   - Modrinth: 150–300 hashes = **1–2** `POST /v2/version_files` calls + **1–2** `GET /v2/projects` calls (**2–4 subrequests**).
   - CurseForge (for mods unmatched on Modrinth, up to 300): **3–6** `POST /v1/fingerprints/432` calls (at 50/batch) + **1–6** `POST /v1/mods` calls (**4–12 subrequests**).
   - Combined Modrinth + CurseForge metadata enrichment for 300 mods takes roughly **6–16 external subrequests**, well below the **50-subrequest** Free cap.

2. **Where the Free Plan Breaks:**
   - **Per-mod external calls:** Any workflow that makes 1 external `fetch()` per mod—such as live-scraping `search.mcmod.cn` (150–300 subrequests), calling MCIM `/translate/*` per mod (use the batch `POST` bodies above instead), or downloading 150–300 mod icons into R2 in one request—exceeds the **50 external subrequest limit** immediately.
   - **10 ms CPU ceiling:** Parsing 150–300 large CurseForge `Mod` payloads (which carry `latestFiles` arrays), running HTML scraping/scoring, or normalizing large JSON responses on a cold start risks exceeding **10 ms CPU** on Free.

3. **Architectural Conclusion:**
   - **Diff-sync + R2 caching** (storing enriched mod metadata and a pre-built `mcmod` lookup index in R2, keyed by file hash/mod ID) reduces routine syncs to only newly added/updated mods (**~2–10 external subrequests** and low CPU).
   - If staying on **Workers Free**, cold-start icon mirroring or per-mod translation must be chunked across multiple requests/batches (<= 20–30 mods per invocation), and `mcmod.cn` lookups should rely on an R2-cached static dataset rather than live per-mod scraping. Upgrading to **Workers Paid ($5/mo)** removes both bottlenecks (10,000 subrequests, 30s–5m CPU), allowing full cold-start hydration of 300 mods in a single invocation.
