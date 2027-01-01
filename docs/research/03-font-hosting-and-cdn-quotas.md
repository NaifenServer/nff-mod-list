# Research: Zero-Cost Font Hosting, Cloudflare Quotas, and Mainland China CDN Reachability

**Issue:** [01-research-hosting-and-cdn-quotas.md](../tix/TIX-0011-cjk-font-serving/issues/01-research-hosting-and-cdn-quotas.md) | **Date:** 2026-12-30

Primary-source investigation of Cloudflare Workers Static Assets (Free tier + Workers Builds), Cloudflare R2 Free tier and caching mechanics, and public webfont/npm/GitHub CDNs (including mainland China reachability, CORS, caching, and supply-chain risks) against the current `nff-mod-list` setup (`wrangler.jsonc`, `src/worker/index.ts`, `package.json`, `index.html`).

## 1. Executive Summary & Comparison Matrix

For `nff-mod-list`, **Cloudflare Workers Static Assets** is the strongest zero-cost baseline for self-hosted subsetted `.woff2` files: direct asset requests outside `run_worker_first` are free and unlimited, consume zero Worker invocations and zero R2 Class B operations, remain same-origin with the SPA (avoiding extra DNS/TLS handshakes and CORS failures), and accept immutable `Cache-Control` rules via `public/_headers`. The main caveat shared by Workers Static Assets, R2 Custom Domains, unpkg, cdnjs, and jsDelivr's Cloudflare tier is that Cloudflare's Free plan routes mainland China users through offshore edge PoPs rather than the JD Cloud-backed China Network (Enterprise-only, ICP required), though same-origin assets still load cleanly wherever the app itself loads—unlike blocked `fonts.googleapis.com` / `fonts.gstatic.com`.

| Option | Monthly Free Quota / Limits | Cost / Egress | CORS (`ACAO`) | Caching & Immutability | `unicode-range` Chunking | Mainland China Reachability | Operational / Supply-Chain Risk |
| --- | --- | --- | --- | --- | --- | --- | --- |
| **CF Workers Static Assets** (`assets` not in `run_worker_first`) | **Unlimited** requests; **20,000** files/version; **25 MiB**/file; 0 storage fee | $0 | Same-origin (or `*` via `public/_headers`) | Default `max-age=0, must-revalidate`; override to `max-age=31536000, immutable` via `public/_headers` | Static (build-time split files) | Offshore CF PoPs (no China Network on Free; typical 200–400 ms RTT, peak loss); **not blocked** like Google `.com` | Very low; first-party, versioned with app deploy |
| **CF R2 Free + Custom Domain** (dedicated public bucket) | **10 GB-month**; **1M** Class A/mo; **10M** Class B/mo (Standard only) | $0 egress | Configurable via bucket CORS / Transform Rules | `.woff2`/`.woff`/`.ttf` cached by default if object metadata allows; Smart Tiered Cache supported | Static (uploaded split files) | Same offshore CF PoPs as Workers Free | Low; **must not** expose shared `nff-mod-list` bucket directly (holds `config/` & `index/`) |
| **CF R2 Free via Worker + `caches.default`** | Shares Workers Free **100k req/day** & **10 ms CPU** + R2 **10M Class B/mo** | $0 egress | Set in Worker response | **Per-colo only**; incompatible with Tiered Cache; requires Custom Domain (not `workers.dev`) | Static | Same offshore CF PoPs | Medium; burns Worker invocations on every hit/miss & cold-misses per PoP |
| **Google Fonts** (`fonts.googleapis.com` / `fonts.gstatic.com`) | Unmetered public service | $0 | `*` on font binaries | Dynamic UA-sniffed CSS; ~1 yr immutable binaries on `gstatic.com` | Dynamic native | **Blocked** behind Great Firewall (timeouts/hangs) | Low globally; **unusable** as sole source in mainland China |
| **Google Fonts CN** (`fonts.googleapis.cn` / `fonts.gstatic.cn`) | Unmetered public service | $0 | Mirrors Google Fonts\* | Mirrors Google Fonts\* | Dynamic native | Accessible/unblocked (Google Shanghai registration); peering can fluctuate | Medium; no public SLA; lacks non-Google CJK fonts (e.g., `LXGW WenKai`, `Maple Mono`) |
| **jsDelivr** (`cdn.jsdelivr.net` + provider subdomains) | **150 MB**/package; **20 MB**/single file (GitHub/custom) | $0 | `*` | Exact pin: 1 yr (`max-age=31536000, s-maxage=31536000, immutable`) + permanent S3 archive; alias: 7 d; branch: 12 h | Static only (package-provided) | **Lost ICP Dec 2021**; root domain heavily blocked/unstable; `fastly.`/`gcore.`/`testingcf.` use offshore PoPs | Low globally (multi-CDN); **unreliable** as primary in mainland China |
| **unpkg** (`unpkg.com`) | No published explicit cap verified\* | $0 | `*` | Exact pin: 1 yr immutable edge cache (CF); ranges/tags redirect | Static only | Offshore CF global network (no ICP); high latency & peak loss | Medium; history of origin-scaling outages (CF 520s), single-operator sustainability concerns |
| **Cloudflare cdnjs** (`cdnjs.cloudflare.com`) | Curated libs (small assets; CF edge cache limit 512 MiB Free/Pro/Biz) | $0 | `*` | Exact version: ~1 yr (`max-age=30672000+`, immutable) on CF edge + R2 | Static only; sparse CJK coverage | Offshore CF global network (no ICP) | Low globally; poor fit for CJK webfonts |
| **Fontsource CDN** (`cdn.jsdelivr.net/fontsource/...`) | Inherits jsDelivr (**150 MB**/pkg, **20 MB**/file) | $0 | `*` | Exact semver: immutable 1 yr; `@latest`/ranges: short TTL | Static native (`@fontsource*` packages) | Inherits jsDelivr **post-2021 ICP loss** | Better consumed via npm + self-hosted build than CDN in China |
| **ZeoSeven Fonts API** (`fontsapi.zeoseven.com`) | Public free; no published numeric SLA/quota\* | $0 | Configured for cross-origin `@font-face`\* | Long `Cache-Control` (docs noted lengthening from 24 d to ~2.5 mo)\* | Yes (`result.css` + `.woff2` slices) | Strong; mainland ICP (`豫ICP备2024064405号`), dual-stack IPv4/IPv6 | High-medium; community/free, no SLA, prior endpoint sunset (`static.zeoseven.com`, Mar 2026), un-SRI-able dynamic CSS |
| **Unofficial Google mirrors** (`fonts.loli.net` / `gstatic.loli.net`) | Unmetered volunteer proxy | $0 | Usually `*` (misconfig risk) | Proxied upstream\* | Proxied dynamic CSS | Variable; community-hosted | **High**; no SLA, abrupt shutdown risk, malicious CSS/tracking risk if domain compromised |
| **npmmirror** (`cdn.npmmirror.com` / `registry.npmmirror.com`) | Registry mirror, not a font CDN | $0 | Risk of missing `Vary: Origin` / CORS traps\* | Aggressive if pinned; avoid `@latest` | Static only | Domestic China optimized | Medium; async sync lag, domain/policy drift, not designed for webfont delivery |
| **Academic mirrors** (`mirrors.sustech.edu.cn`, etc.) | OS/repo mirrors | $0 | Not guaranteed for fonts | Not designed for webfonts | No | Domestic China | Unsuitable for browser webfont serving |

\*Items marked with an asterisk could not be live-probed via HTTP from the research sandbox or lack an explicit official doc value; see §5.

## 2. Cloudflare Workers Static Assets (Free Tier)

### 2.1 Request Metering, Quotas, and `run_worker_first`

Official Cloudflare documentation specifies the following billing and limit boundaries for Workers Static Assets ([Billing & Limitations](https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/), [Platform Limits](https://developers.cloudflare.com/workers/platform/limits/)):

- **Static asset requests (NOT in `run_worker_first`):** **Free and unlimited** on all plans, with **$0 storage fee**. Matching static assets are served directly at the edge without invoking the Worker script.
- **Worker script requests:** Count against the **Workers Free** allowance of **100,000 requests/day** (account-wide, resetting at 00:00 UTC), **10 ms CPU time** per invocation, **128 MB** memory per isolate, and **50 subrequests** per invocation (6 simultaneous outgoing connections).
- **`run_worker_first` billing trap:** Any path matching a `run_worker_first` rule _always_ invokes the Worker script first. Once the Free daily limit (100,000 req/day) is exhausted, matching requests return **`429 Too Many Requests`** instead of falling back to static asset serving. Negative patterns (e.g., `!/fonts/*`) explicitly bypass Worker execution and restore direct free asset serving.
- **`env.ASSETS.fetch()` inside the Worker:** Calling `env.ASSETS.fetch(request)` as a fallback inside `src/worker/index.ts` still incurs the outer Worker invocation if the request was routed to the Worker first. Because `wrangler.jsonc` restricts `run_worker_first` to `["/catalog.json", "/api/*", "/health"]`, any static font placed in `dist/fonts/` or Vite-emitted `dist/assets/` bypasses `src/worker/index.ts` entirely.
- **File count per Worker version:** **20,000 static asset files** on Workers Free (**100,000** on Workers Paid / Workers for Platforms, requiring Wrangler >= `v4.34.0`). Even aggressively chunked CJK fonts (~100–300 `.woff2` slices per weight/family) stay well under 20,000 files.
- **Max individual file size:** **25 MiB** per static asset file across all plans (Free and Paid). Unsubsetted CJK fonts are typically 4–18 MiB each, and subsetted `.woff2` chunks are far smaller (tens to hundreds of KiB), so single-file size is not a blocker.
- **Worker bundle vs. static assets:** The **64 MiB uncompressed** Worker script limit and **1 second** startup time limit apply to the Worker JS bundle, **not** to static asset files uploaded from `assets.directory`.
- **Header size limits:** **128 KB** total request headers and **128 KB** total response headers.
- **HTTP `Range` caveat:** Static asset serving returns `200 OK` with the full body instead of `206 Partial Content` (omitting `Accept-Ranges` / `Content-Range`). This does not harm `.woff2` delivery because CSS `unicode-range` fetches discrete whole `.woff2` files rather than byte-range requests.

### 2.2 Workers Builds (CI/CD) Limits

Production deploys for `nff-mod-list` run via Git-connected **Workers Builds** (`AGENTS.md` §5; never run `wrangler deploy` locally). Free-tier Workers Builds limits ([CI/CD Builds Limits & Pricing](https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/)):

- **Build minutes:** **3,000 minutes/month**
- **Concurrent builds:** **1** concurrent build per account
- **Runner hardware:** **2 vCPU**, **8 GB RAM**, **20 GB disk**
- **Build timeout:** **20 minutes** per build
- **Log retention:** **90 days**

If CI runs build-time font subsetting (e.g., `cn-font-split` / Python `fonttools` / `pyftsubset`), keeping source font downloads cached or pre-split avoids inflating build minutes and stays comfortably inside the 20-minute timeout and 20 GB disk cap. Note that `public/` currently contains only `catalog.example.json` (gitignored dev seed, ~775 KB) and `favicon.svg` (2.7 KB), and Vite emits hashed assets into `dist/`.

### 2.3 Immutable `Cache-Control` and CORS via `public/_headers`

By default, Cloudflare Workers Static Assets returns `Cache-Control: public, max-age=0, must-revalidate` alongside an `ETag` (plus `Content-Type` inferred from file extension and `CF-Cache-Status`) ([Static Assets Headers](https://developers.cloudflare.com/workers/static-assets/headers/)). That default forces browser revalidation on every load unless overridden.

To serve content-hashed or versioned `.woff2` files immutably, place a plain-text **`_headers`** file (no extension) inside `public/` so Vite copies it to `dist/_headers`:

```text
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *
```

Key constraints for `_headers` ([Static Assets Headers](https://developers.cloudflare.com/workers/static-assets/headers/)):

- **Rule cap:** Maximum **100 rules** per `_headers` file.
- **Line length cap:** Maximum **2,000 characters** per line (including header name, spacing, and value).
- **Duplicate headers:** Duplicate header names matching the same path are joined with a comma separator.
- **Scope:** `_headers` **only** applies to static assets served directly by the asset layer. Responses generated by Worker code (`run_worker_first` or SSR) ignore `_headers` and must set headers in code.
- **No `.assetsignore` conflict:** Ensure `_headers` is not excluded if `.assetsignore` is introduced later.

### 2.4 Current Repository Alignment

Inspecting `wrangler.jsonc` and `src/worker/index.ts` confirms the repo is already aligned with free static asset delivery:

- `assets.directory` is `./dist`, `assets.not_found_handling` is `"single-page-application"`, and `assets.binding` is `"ASSETS"`.
- `assets.run_worker_first` is scoped narrowly to `["/catalog.json", "/api/*", "/health"]`, so `/fonts/*` and `/assets/*` bypass the Worker completely.
- `not_found_handling: "single-page-application"` targets navigation requests (e.g., `Sec-Fetch-Mode: navigate`), so unmatched client routes fall back to `index.html` at the edge without invoking the Worker; missing static asset subresources should still be guarded by matching hashed URLs and valid deployments during brief global version-skew windows.
- `cache: { "enabled": true }` (Workers Cache, requiring Wrangler >= `4.69.0`) is enabled in `wrangler.jsonc` for Worker-executed routes, following RFC 9111 `Cache-Control` headers.
- There is currently **no `public/_headers` file** in the repository; adding one is required for immutable `.woff2` caching.

## 3. Cloudflare R2 Free Tier

### 3.1 Quotas and Post-Free Pricing

Cloudflare R2's always-free monthly allowance applies to **Standard storage only** (not Infrequent Access) ([R2 Pricing](https://developers.cloudflare.com/r2/pricing/)):

- **Storage (Standard):** **10 GB-month/month** free. Overages are transitioning from **$0.015/GB-month** to **$0.0185/GB-month** (new pay-as-you-go subscriptions created on or after **2027-01-01** pay $0.0185 immediately; pre-existing subscriptions transition on **2027-03-15**).
- **Class A operations** (writes, uploads, lists: `PutObject`, `ListObjects`, etc.): **1,000,000 requests/month** free (**$4.50/million** thereafter).
- **Class B operations** (reads: `GetObject`, `HeadObject`, etc.): **10,000,000 requests/month** free (**$0.36/million** thereafter).
- **Egress / bandwidth to Internet:** **$0.00 (free)** across all plans.
- **Bucket allowance:** First **100,000 buckets** per account included ($0.10/bucket/month thereafter).

### 3.2 `r2.dev` vs. Custom Domain vs. Worker-Proxied Caching

How R2 objects are exposed determines whether repeated `.woff2` fetches hit Cloudflare's CDN cache or burn R2 Class B operations (and Worker invocations):

- **`r2.dev` development subdomain:** Does **not** support Cloudflare Cache, Cache Rules, WAF, or custom rules ([Public Buckets](https://developers.cloudflare.com/r2/buckets/public-buckets/)). Every `.woff2` download hits R2 directly and burns a Class B operation. Unsuitable for production.
- **Public R2 Custom Domain (recommended if using R2):** Mapping a Custom Domain (e.g., `fonts.<domain>`) routes requests through Cloudflare's global CDN. Under [Default Cache Behavior](https://developers.cloudflare.com/cache/concepts/default-cache-behavior/), Cloudflare caches static assets by file extension—including **`.woff2`, `.woff`, `.ttf`, `.otf`, and `.eot`**—automatically, _provided_ object metadata does not emit `Cache-Control: private`, `no-store`, `no-cache`, or `max-age=0` (set `Cache-Control: public, max-age=31536000, immutable` on upload, or override via a Cache Rule). Custom Domains also support **Smart Tiered Cache**, designating an upper-tier PoP close to R2 so cold edge PoPs fetch from the upper-tier cache instead of burning extra R2 Class B reads.
- **Worker-proxied R2 + Cache API (`caches.default`):** The programmatic [Workers Cache API](https://developers.cloudflare.com/workers/runtime-apis/cache/) stores responses **strictly per data center (per-colo)** with no global replication, is **incompatible with Tiered Cache**, and requires a Custom Domain/route (it does not function on `*.workers.dev`). Every request—hit _or_ miss—still counts toward the Workers Free **100,000 req/day** limit, and every cold PoP triggers 1 R2 Class B operation per font chunk.
- **Worker-proxied R2 + `cache.enabled` (`wrangler.jsonc`):** Workers Cache sits in front of the Worker script and returns RFC 9111 cache hits without consuming Worker CPU time ([Workers Cache](https://developers.cloudflare.com/workers/runtime-apis/cache/) / Wrangler `cache.enabled`), but for static font files it adds unnecessary routing complexity compared to direct Workers Static Assets or a public R2 Custom Domain. Note: exact Tiered Cache interaction for the newer `cache.enabled` feature was not verified against primary docs (see §5).

### 3.3 Preventing Class B Burn & Repo Invariants

- **Do not make `nff-mod-list` (`MOD_CATALOG`) publicly exposed as a Custom Domain.** That single bucket currently holds `published/catalog.json`, CI-published `config/` (`data/*.jsonc`), and `index/zh-mcmod/` (`AGENTS.md` §5). Exposing it directly would leak internal keys unless separated into a dedicated public fonts bucket (e.g., `nff-mod-list-fonts`) or gated by restrictive WAF rules.
- **R2 CI-publishing invariant (`AGENTS.md` §5):** R2 `config/` (`data/*.jsonc`) and `index/zh-mcmod/` are CI-published; never write production R2 config or index objects locally.
- **Zero-cost rule of thumb:** Reserve R2 for font hosting only if total deployed font bytes/files threaten the **20,000 files/version** or **25 MiB/file** Workers Static Assets limits or CI deploy speed. For subsetted `.woff2` bundles, Workers Static Assets beats R2 on cost (0 Class B ops, 0 Worker invocations), latency (same-origin multiplexing), and operational simplicity (no second bucket or CORS/Cache Rule drift).

## 4. Public Webfont & Package CDNs

### 4.1 Google Fonts (`fonts.googleapis.com` / `fonts.gstatic.com`)

- **Current repo usage:** `index.html` currently preconnects and loads `Inter` (`300..700`) and `JetBrains Mono` (`400..600`) from `fonts.googleapis.com` / `fonts.gstatic.com`.
- **CORS & caching:** Font binaries on `fonts.gstatic.com` serve `Access-Control-Allow-Origin: *` and aggressive long-lived caching (typically `max-age=31536000, immutable`). CSS on `fonts.googleapis.com` varies by `User-Agent` and uses shorter cache lifetimes so Google can serve format-specific `@font-face` rules.
- **`unicode-range`:** Native dynamic slicing, including CJK slices for Google-hosted families such as `Noto Sans SC`.
- **Mainland China:** **Blocked** behind the Great Firewall. Requests hang until browser timeout, delaying rendering and falling back to system fonts (`Microsoft YaHei` / `SimSun`).
- **Risk:** Excellent SLA globally; unusable as a single source for mainland China visitors.

### 4.2 Google Fonts China Endpoints (`fonts.googleapis.cn` / `fonts.gstatic.cn`)

- **Ownership:** Registered under Google's local Chinese entity (_Google Advertising (Shanghai) Co., Ltd._).
- **Caching, CORS, `unicode-range`:** Uses the same stylesheet (`fonts.googleapis.cn/css2?...`) and binary (`fonts.gstatic.cn`) architecture with `unicode-range` subsetting. Live response headers could not be probed from this sandbox (see §5).
- **Mainland China:** Reported accessible/unblocked by GreatFire monitoring and community probes, though cross-border/domestic peering latency can fluctuate.
- **Risk:** No formal SLA or long-term uptime guarantee from Google; catalog is strictly limited to Google Fonts (excludes `LXGW WenKai`, `HarmonyOS Sans`, `MiSans`, `Maple Mono`, `Sarasa Gothic`, etc.).

### 4.3 jsDelivr (`cdn.jsdelivr.net`, `fastly.jsdelivr.net`, `gcore.jsdelivr.net`, `testingcf.jsdelivr.net`)

- **CORS:** `Access-Control-Allow-Origin: *`.
- **Caching & immutability:** Exact pinned versions (e.g., `pkg@1.2.3`) or GitHub commit hashes return 1-year headers (`public, max-age=31536000, s-maxage=31536000, immutable`) and are permanently snapshotted in jsDelivr's S3 backend (cannot be overwritten or purged via API, even if deleted upstream). Floating aliases (`@latest`, `@5`) cache for **7 days** on edge nodes; GitHub branches (`@main`) cache for **12 hours**.
- **Size limits:** Current official default limits are **150 MB max package/repository size** and **20 MB max single file size** (GitHub/custom sources; older docs cited 50 MB package cap) ([jsDelivr Docs](https://www.jsdelivr.com/documentation)).
- **`unicode-range`:** Serves pre-split static files inside npm/GitHub packages (e.g., `@fontsource/*`, `@chinese-fonts/*`); does not subset dynamically.
- **Mainland China:** jsDelivr **lost its ICP license in December 2021**. The primary domain `cdn.jsdelivr.net` is heavily blocked or unstable across Chinese ISPs. Provider subdomains (`fastly.jsdelivr.net`, `gcore.jsdelivr.net`, `testingcf.jsdelivr.net`) route through offshore "Near China" PoPs (Hong Kong, Taiwan, Singapore, etc.) with no ICP license, yielding variable latency, evening congestion, and intermittent filtering.
- **Risk:** Resilient multi-CDN globally with strong sponsorship, though not immune to cross-CDN TLS hiccups; unreliable as primary CDN for mainland China.

### 4.4 unpkg (`unpkg.com`)

- **CORS:** `Access-Control-Allow-Origin: *`.
- **Caching:** Exact-version URLs are immutable and cached at the Cloudflare edge for 1 year (`max-age=31536000` / long `s-maxage`). Unpinned/range/latest URLs issue redirects and are not direct long-term cache hits.
- **`unicode-range`:** Serves raw published npm files only (static).
- **Mainland China:** Backed by Cloudflare's global network (no ICP license, no JD Cloud China Network), so mainland China traffic hits offshore PoPs with typical **200–400 ms+ RTT** and evening packet loss.
- **Risk:** Notable historical outages caused by origin-scaling failures (returning Cloudflare `520` errors) and ongoing community concern over single-operator sustainability compared to multi-CDN jsDelivr. Explicit single-file/package size caps were not found in official docs (see §5).

### 4.5 Cloudflare cdnjs (`cdnjs.cloudflare.com`)

- **CORS:** `Access-Control-Allow-Origin: *`.
- **Caching:** Version-locked immutable URLs cached globally on Cloudflare edge (backed by R2) with ~1-year `max-age` (`30672000+` seconds). Standard Cloudflare Free/Pro/Business edge cache accepts individual files up to **512 MiB**, though cdnjs curation favors lightweight frontend assets.
- **`unicode-range`:** Static only; curated library list has **very sparse CJK font support**.
- **Mainland China:** Same offshore Cloudflare global network limits as unpkg and Workers Free (no ICP license).
- **Risk:** Very high global stability (Cloudflare-operated), poor fit for bilingual CJK font catalogs.

### 4.6 Fontsource (`cdn.jsdelivr.net/fontsource/...` vs. npm Self-Hosting)

- **Architecture:** Fontsource's public CDN endpoints (`https://cdn.jsdelivr.net/fontsource/css/{id}@{version}/{file}.css`, variable fonts via `{id}:vf@{version}`) are **powered by jsDelivr**, not an independent CDN edge ([Fontsource CDN Docs](https://fontsource.org/docs/getting-started/cdn)).
- **Headers, caching, China reachability:** Inherits jsDelivr's exact `Access-Control-Allow-Origin: *`, immutable 1-year caching for exact semver (shorter TTL for `@latest`), **150 MB/20 MB** package limits, and **post-2021 mainland China ICP loss**.
- **`unicode-range`:** Strong static subset splitting across both Latin and CJK packages (e.g., `@fontsource/noto-sans-sc`, `@fontsource-variable/noto-sans-sc`), noting full CJK weights still span several megabytes across slices unless subsetted further.
- **Takeaway:** Using Fontsource as an **npm build-time dependency** (bundling/subsetting only needed glyphs into Workers Static Assets) avoids jsDelivr's China reachability issues completely.

### 4.7 ZeoSeven Fonts API (`fontsapi.zeoseven.com`)

- **Architecture & endpoints:** Free commercial-friendly Chinese WebFonts CDN serving stylesheets at `https://fontsapi.zeoseven.com/{id}/main/result.css` and `.woff2` slices. Legacy `static.zeoseven.com` was retired in **March 2026**, consolidating traffic onto `fontsapi.zeoseven.com`.
- **Mainland China:** Holds mainland China ICP filing (`豫ICP备2024064405号`) and public security filing (`豫公网安备41130302000659号`) with IPv4/IPv6 dual-stack routing.
- **`unicode-range`:** Yes—splits large CJK fonts into incremental `.woff2` chunks referenced from `result.css`.
- **Caching & CORS:** Docs/changelog note long-lived `Cache-Control` (lengthened from ~24 days to ~2.5 months) and CORS headers for cross-origin `@font-face` loads, though exact live header strings could not be verified from this sandbox (see §5).
- **Risk:** Public free service with **no formal commercial SLA**. Operator has applied anti-abuse hardening (e.g., against Slowloris/high-frequency traffic), meaning implicit throttling is possible. Prior domain sunset (`static.zeoseven.com`) demonstrates endpoint churn risk, and dynamic `result.css` cannot be pinned safely with Subresource Integrity (SRI).

### 4.8 Other Chinese Mirrors, Tooling, and Supply-Chain Warnings

- **Unofficial Google Fonts mirrors (`fonts.loli.net` / `gstatic.loli.net`):** Volunteer-operated reverse proxies with no SLA, abrupt outage/domain-lapse risk, occasional CORS misconfigurations, and serious supply-chain risk (a compromised or lapsed mirror can inject arbitrary CSS or track visitors).
- **`npmmirror` (`registry.npmmirror.com` / `cdn.npmmirror.com`):** Successor to `npm.taobao.org`, optimized for China developer package installs. Async sync lag from `npmjs.org`, domain/policy drift risk, and historical edge-caching pitfalls (missing `Vary: Origin` causing cached non-CORS responses) make it unsuitable as a primary production webfont CDN.
- **Academic mirrors (`mirrors.sustech.edu.cn`, USTC, TUNA):** Built for Linux/OS/package mirrors, not webfont delivery or browser CORS compliance.
- **Chinese WebFont Project (`@chinese-fonts/*` / `cn-font-split`):** High-value **tooling and pre-split font ecosystem** (`cn-font-split` + `vite-plugin-font`). Consuming `@chinese-fonts/*` via unpkg/jsDelivr inherits those CDNs' China limits, whereas running `cn-font-split` locally/in CI to output `.woff2` slices into Workers Static Assets captures the chunking benefit with zero third-party runtime dependency.
- **2024 supply-chain warning (`polyfill.io` / `bootcdn` / `staticfile`):** In mid-2024, security investigations linked the malicious takeover of `polyfill.io` by Funnull (CVE-2024-38526 / CVE-2024-38537) to operational footprints associated with popular free Chinese public CDNs (`bootcdn` and `staticfile`). Production apps should avoid trusting arbitrary third-party free CDNs for runtime assets when zero-cost first-party hosting exists.

## 5. Unverified & Uncertain Points

- **Live HTTP header probes blocked:** Outbound HTTP from this research shell timed out, so exact live response headers (`Cache-Control`, `Access-Control-Allow-Origin`, `Vary`, `Server`, `CF-Cache-Status`) could not be directly inspected for `fonts.googleapis.cn`, `fonts.gstatic.cn`, `fontsapi.zeoseven.com`, `fonts.loli.net`, `cdn.npmmirror.com`, `cdn.jsdelivr.net`, `unpkg.com`, or `cdnjs.cloudflare.com`. Verify live with `curl -sI` before baking any third-party CDN into `SPEC-0011`.
- **Cloudflare Workers Cache (`cache.enabled`) + Tiered Cache:** Official docs clearly state `caches.default` (Cache API) is strictly per-colo and incompatible with Tiered Cache. Whether the newer declarative `cache: { "enabled": true }` Workers Cache setting participates in Smart Tiered Cache was not confirmed from primary documentation.
- **unpkg exact file/package size caps:** Official unpkg docs did not publish an explicit hard byte cap per file or npm package in retrieved sources (only Cloudflare edge caching architecture and npm tarball origin).
- **cdnjs exact per-file policy:** cdnjs relies on Cloudflare edge caching (512 MiB on Free/Pro/Business), but no fixed single-file submission cap was verified from official cdnjs policy pages.
- **ZeoSeven exact rate limits & sustainability:** No published requests-per-second limit, bandwidth cap, or SLA exists in retrieved ZeoSeven docs; verify current terms and `Cache-Control` / `ACAO` headers before treating it as a production dependency.

## 6. Sources

- Cloudflare Workers Static Assets — Billing and Limitations: https://developers.cloudflare.com/workers/static-assets/billing-and-limitations/
- Cloudflare Workers Static Assets — Headers (`_headers` limits): https://developers.cloudflare.com/workers/static-assets/headers/
- Cloudflare Workers — Platform Limits: https://developers.cloudflare.com/workers/platform/limits/
- Cloudflare Workers Builds — Limits and Pricing: https://developers.cloudflare.com/workers/ci-cd/builds/limits-and-pricing/
- Cloudflare R2 — Pricing: https://developers.cloudflare.com/r2/pricing/
- Cloudflare R2 — Public Buckets (`r2.dev` vs. Custom Domain): https://developers.cloudflare.com/r2/buckets/public-buckets/
- Cloudflare Cache — Default Cache Behavior (cached extensions including `.woff2`): https://developers.cloudflare.com/cache/concepts/default-cache-behavior/
- Cloudflare Workers Runtime APIs — Cache API (`caches.default` per-colo, Tiered Cache incompatibility): https://developers.cloudflare.com/workers/runtime-apis/cache/
- jsDelivr Documentation (size limits, exact-version immutability, multi-CDN, purge API): https://www.jsdelivr.com/documentation
- Fontsource CDN Documentation: https://fontsource.org/docs/getting-started/cdn
- unpkg Architecture & Guides: https://unpkg.com/
- cdnjs: https://cdnjs.com/
- ZeoSeven Fonts (ZSFT / `fontsapi.zeoseven.com`): https://fonts.zeoseven.com/
- `cn-font-split` (Chinese WebFont Project): https://github.com/KonghaYao/cn-font-split
- `chinese-free-web-font-storage`: https://github.com/KonghaYao/chinese-free-web-font-storage
- Local repository files inspected: `wrangler.jsonc`, `src/worker/index.ts`, `src/worker/routes/catalog.ts`, `src/worker/http.ts`, `package.json`, `index.html`, `AGENTS.md`, `docs/tix/TIX-0011-cjk-font-serving/map.md`, `docs/tix/TIX-0011-cjk-font-serving/issues/01-research-hosting-and-cdn-quotas.md`
