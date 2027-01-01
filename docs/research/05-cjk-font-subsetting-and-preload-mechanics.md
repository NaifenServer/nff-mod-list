# Research: CJK Font Subsetting, Chunking, Preload Mechanics, and CSS Metric Overrides

**Issue:** [03-research-subsetting-and-preload-mechanics.md](../tix/TIX-0011-cjk-font-serving/issues/03-research-subsetting-and-preload-mechanics.md) | **Date:** 2026-12-30

Primary-source investigation of W3C CSS Fonts Level 4/5, W3C CSS Font Loading API Level 3, W3C CSS Inline Layout Level 3, W3C CSS Text Level 4, MDN, Gecko/Firefox source & Bugzilla, `fonttools`/`pyftsubset`, and `cn-font-split` for delivering CJK sans and mono webfonts with zero mid-scroll Firefox FOIT / WebRender tile-invalidation reflows (issue #6).

**Repo Baseline Read:** `src/style.css`, `src/ui/shared/fontsPreload.ts`, `src/ui/shared/fontsSample.ts`, `src/ui/components/ModVirtualList.svelte`, `src/ui/components/commandPalette/PaletteInputBar.svelte`, `docs/spec/SPEC-0010-command-palette-query-builder.md`, `docs/tix/TIX-0011-cjk-font-serving/map.md`, and `index.html`. Measured baseline unique CJK characters from `TIX-0011` map: `ui.json` 419, all `zh-CN` locales 427, `public/catalog.example.json` 133, union **478**.

## Executive Summary

- **Only a preloaded single static subset (or OS-gated native fallback) structurally guarantees zero mid-scroll `.woff2` fetches.** Any dynamic `unicode-range` slicing scheme (including `cn-font-split` 50–70 KB chunks) still risks uncached chunk encounters when users scroll to newly rendered mod rows in `ModVirtualList.svelte` or type arbitrary CJK characters into `CommandPalette` / `FilterView`, because `collectLatinFontSample` cannot predict runtime user input and `fontsPreload.ts` currently ignores all CJK code points.
- **`font-display: optional` does NOT eliminate the 100 ms Gecko block period for uncached chunks.** Firefox uses `gfx.downloadable_fonts.fallback_delay_short` (`100` ms default) per downloadable font face load, and Bugzilla 1486158 documents cached fonts falsely timing out if disk/decode latency exceeds 100 ms. With `optional`, a late chunk stays invisible/blocked for up to 100 ms before falling back with zero swap period; with `swap`, it triggers a late glyph swap and WebRender tile invalidation / reflow.
- **`src/style.css` line 193 (`font-size-adjust: from-font`) is a latent CJK scaling hazard.** Single-value `from-font` defaults to `ex-height` (Latin lowercase x-height) taken from the **first available font** (`Inter` post-`.fonts-ready`, or `PingFang SC` / `Microsoft YaHei` pre-`.fonts-ready`), not a CJK metric (`ic-width` / `ic-height`). Any CJK fallback mismatch needs verification before adding `@font-face` metric overrides.
- **`document.fonts.load(spec, sample)` bypasses CSS `font-family` OS-gating completely.** If a CJK `@font-face` sits behind `PingFang SC` / `Noto Sans CJK SC` in `--font-sans-stack`, normal rendering skips downloading it on macOS/Linux/iOS when earlier local fonts hit every glyph—**unless** (a) a single missing glyph falls through to the `@font-face`, or (b) JS calls `document.fonts.load()` referencing the webfont family name unconditionally.
- **Tooling note for `pyftsubset`:** `fontTools` >= v4.44.0 retains `chws`/`vchw`/`halt`/`vhal`/`palt` by default, but `tnum`, `cv05`, `cv08`, and `zero` are **not** in the default set and must be explicitly retained with `--layout-features+="tnum,cv05,cv08,zero"` (or `*`).

## 1. Single Immutable Static Subset `.woff2`

### 1.1 Subset Tiers, Coverage, and Realistic WOFF2 Sizes (Per Static Weight)

Exact compressed sizes depend heavily on contour format (quadratic `glyf`/TTF vs cubic `CFF`/`CFF2`/OTF), hinting retention (`--hinting` vs `--no-hinting`), stroke complexity (geometric sans vs mono/humanist), and included OpenType GSUB/GPOS tables. Exact numbers for the repository's eventual typeface choice are **unverified until measured directly on the selected font binary**; the ranges below synthesize published `pyftsubset` / Noto Sans SC / Source Han Sans / HarmonyOS Sans SC / Sarasa Mono SC benchmarks.

| Subset Tier | Hanzi + Extra Glyphs (Approx.) | Modern Chinese Corpus Coverage | Static Sans `.woff2` / Weight (Est.) | Static Mono (CJK+Latin) `.woff2` / Weight (Est.) | Pros / Cons for `nff-mod-list` |
| --- | --- | --- | --- | --- | --- |
| **Catalog + Locale exact** | **~478** CJK measured today (grows as mods/translations expand; + ASCII + CJK punct) | 100% of built catalog/UI; **0% guarantee** for unindexed user input | **~100–200 KB** (literature estimate for single-page/app exact subset) | **~120–240 KB** (unverified; adds Latin mono + tabular/ligature tables) | Smallest byte size, zero mid-scroll fetches for catalog rows; **cache invalidates on every mod/locale update** and misses arbitrary typed query chars in `CommandPalette` / `FilterView`. |
| **《通用规范汉字表》一级字表** | **3,500** hanzi + ASCII + CJK punctuation/symbols (~3,800–4,000 total) | **~99.48%** ([《现代汉语常用字表》/一级字表 stats](https://zh.wikisource.org/wiki/%E9%80%9A%E7%94%A8%E8%A7%84%E8%8C%83%E6%B1%89%E5%AD%97%E8%A1%A8)) | **~1.0–1.4 MB** (Noto Sans SC / Source Han Sans; HarmonyOS Sans SC can skew lower ~0.8–1.2 MB) | **~1.2–1.8 MB** (unverified; Sarasa Mono SC / Maple Mono CN depends on Iosevka/Latin glyph set & hinting) | **Immutable long-lived cache** (`max-age=31536000, immutable`), decoupled from catalog churn; covers almost all UI + mod names; ~0.5% rare hanzi fall back to system font. |
| **GB2312 Level 1** | **3,755** hanzi + ASCII + CJK punctuation (~4,000–4,200 total) | **>99.9%** of everyday written Chinese (frequency-selected) | **~1.1–1.5 MB** (unverified interpolation between 3,500 and 6,763 tiers) | **~1.3–1.9 MB** (unverified) | Slightly larger than 一级字表 for very high coverage of common text; misses some post-1980 simplified chars in 一级字表. |
| **GB2312 Levels 1 + 2** | **6,763** hanzi + ASCII + punctuation/symbols (~7,000–7,500 total) | **~99.7–99.9%+** of general Chinese text ([GB2312 – Wikipedia](https://en.wikipedia.org/wiki/GB_2312)) | **~1.8–2.4 MB** (common real-world WOFF2 range ~1.95–2.3 MB) | **~2.0–3.0+ MB** (Sarasa Mono SC full-feature range can hit 1.5–4.5 MB depending on features/hinting) | Covers nearly all mod names and gamer/Minecraft jargon, but 2× the download cost per weight. |
| **《通用规范汉字表》全部** | **8,105** hanzi + ASCII + punctuation | Official full normative set (Levels 1–3) | **~2.4–2.8 MB** | **~2.8–3.8+ MB** (unverified) | Heavy for a single static weight when multiplied across 2–3 weights (`400`/`500`/`600`). |
| **Full SC font (no subset)** | **~45,000–65,000+** glyphs | Effectively 100% CJK + Trad/Rare | **~5.8–7.5 MB** WOFF2 (10–17 MB raw TTF/OTF) | **Tens of MB** (full Sarasa TTC/TTF packages exceed 10s–100s MB) | Completely impractical for cold-cache web delivery. |

**Important caveat on static weights vs variable fonts:** Every additional static weight (`400`, `500`, `600`) multiplies the static subset download linearly (e.g., 3 weights × 1.1 MB = **3.3 MB**). Also note `src/style.css` sets dark-mode optical weights (`--weight-body: 365`, `--weight-medium: 470`, `--weight-heading: 560`), which snap to nearest discrete weights on static faces instead of interpolating smoothly.

**Recommended character-set detail if choosing a static tier:** For any static subset, always union the baseline CJK set with ASCII printable (`U+0020-007F`), General Punctuation (`U+2000-206F`), CJK Symbols and Punctuation (`U+3000-303F`), Halfwidth and Fullwidth Forms (`U+FF00-FFEF`), and Minecraft/repo-specific symbols used in `ui.json`/`servers.json`/`mods.json` (plus any rare hanzi appearing in the current catalog union that fall outside Level 1). **Flag:** adding catalog-specific outliers invalidates the immutable hash only if the font is rebuilt per catalog update; keeping a pure static standard tier (`一级字表` + punctuation) keeps cache keys truly immutable.

### 1.2 Build Tooling: `fonttools` / `pyftsubset`

Primary documentation: [fontTools `subset` Docs](https://fonttools.readthedocs.io/en/latest/subset/index.html).

```bash
pyftsubset input-font.ttf \
  --output-file=cjk-sans-400.woff2 \
  --flavor=woff2 \
  --unicodes="U+0020-007F,U+2000-206F,U+3000-303F,U+FF00-FFEF" \
  --text-file=tongyong-level1-3500.txt \
  --layout-features+="tnum,cv05,cv08,zero"
```

Critical `pyftsubset` flags and traps:

| Option | Behavior & Primary-Source Notes |
| --- | --- |
| `--flavor=woff2` | Compresses output to WOFF2 using Brotli; requires the Python `brotli` (or `brotlipy`) package installed alongside `fonttools`. |
| `--unicodes=...` / `--text-file=...` | Union of allowed code points. Note: `--text-file` reads UTF-8 characters directly; safer than maintaining huge hex lists for 通用规范汉字表. |
| `--layout-features+=...` | **Critical:** `+=` appends to `pyftsubset`'s default feature list (`calt`, `ccmp`, `clig`, `curs`, `dnom`, `frac`, `kern`, `liga`, `locl`, `mark`, `mkmk`, `numr`, `rclt`, `rlig`, `rvrn`). Using `=` instead of `+=` **drops** `kern`, `liga`, and East Asian spacing features unless re-listed. |
| `chws`, `vchw`, `halt`, `vhal`, `palt` | **Retained by default since `fontTools` v4.44.0 (PR #3305)** ([fontTools PyPI changelog](https://pypi.org/project/fonttools/)). Older CI pins (< v4.44.0) silently drop `chws` unless added manually via `--layout-features+="chws,vchw,halt,vhal,palt"`. |
| `tnum`, `cv05`, `cv08`, `zero` | **NOT retained by default.** Must be explicitly passed with `--layout-features+="tnum,cv05,cv08,zero"` (for Latin/mono/sans faces that implement them; harmless no-op on fonts lacking those tables). Use `--layout-features=?` to inspect what tags a source font actually contains. |
| `--desubroutinize` / `--no-hinting` | Optional size optimization flags; verify 1080p 100% Windows DirectWrite/ClearType legibility **before** stripping hinting (`--no-hinting`), because unhinted CJK stems often blur/wash out at 12–14 px on 1× Windows displays (which is the exact degradation TIX-0011 aims to solve!). |

**Node vs Python toolchain for CI / Cloudflare Workers Builds:**

- **Cloudflare Workers Builds default build image** provisions both **Node.js** (22.x / 24.x) and **Python** (3.14.x with `pip`, `uv`, `poetry`) ([Cloudflare Workers Builds – Languages & Tools](https://developers.cloudflare.com/workers/ci-cd/builds/configuration/)); versions can be pinned via `NODE_VERSION` / `.nvmrc` and `PYTHON_VERSION` / `.python-version`.
- **Recommendation for build hygiene:** Install `fonttools` and `brotli` in Python (e.g., pinned via `uv`/`pip` in CI or GitHub Actions), **or** build static immutable font artifacts once via a reproducible script / GitHub Actions workflow and commit/pin them to static assets or R2 rather than re-subsetting megabytes of CJK fonts on every Cloudflare Workers Build. Note that Node-only packages like `subset-font` (WASM HarfBuzz) exist, though `pyftsubset` remains the canonical reference tool for hinting preservation and OpenType feature inspection.

## 2. Coarse `unicode-range` Chunking, Preload & `font-display`

### 2.1 How `cn-font-split` Works

Repository: [KonghaYao/cn-font-split](https://github.com/KonghaYao/cn-font-split) (Chinese WebFont Project ecosystem).

| Aspect | Detail |
| --- | --- |
| **Engine & Runtime** | **Rust native core** (using HarfBuzz bindings) with WebAssembly/FFI bindings; since v8.0, npm distributes platform-specific native binaries via **`optionalDependencies`** (`@cn-font-split/<platform>`), avoiding post-install network fetches in Node/pnpm. Compatible with Node.js, Deno, Bun, Python, and browsers. |
| **License** | **Apache-2.0**. |
| **Default Chunk Size** | `chunk_size` / `chunkSize` defaults to **`71680` bytes (~70 KiB)** target compressed size (`auto_subset: true`). Typical deployments tune between ~50 KB and 70 KB. |
| **OpenType Feature Safety** | `font_feature: true` (default) automatically bundles glyphs linked via `GSUB`/`GPOS` tables into the same chunk to avoid broken shaping/ligatures across slice boundaries. **Unverified detail:** confirm against the exact target font whether `chws`, `tnum`, `cv05`, `cv08`, and `zero` tables survive `cn-font-split` v8 untouched and do not bloat cross-chunk dependencies. |
| **Manual Subsets** | Accepts `subsets` (`number[][]` codepoint arrays; length must be a multiple of 4 or `InvalidSubsets` is thrown). |
| **CSS Output & `font-display`** | Emits **`result.css`** containing `@font-face` declarations with exact `unicode-range`, `src` (hashed `{blake3}.woff2` files plus optional `local_family`), and `font-display` (via `css.font_display`, default **`"swap"`** — configurable to `"optional"`, `"fallback"`, etc.). Also outputs optional `index.html` test page and `reporter.bin` protobuf metadata report. |
| **Comparison vs Google Fonts** | Google Fonts splits Noto Sans SC into ~100+ frequency-clustered slices averaging roughly **1–15 KB** (typically 3–9 KB for frequent blocks). `cn-font-split` produces fewer, coarser **50–70 KB** chunks, trading slightly larger per-chunk payloads for fewer HTTP requests and lower `@font-face` CSS overhead. |

### 2.2 W3C & Gecko/Firefox `font-display` Behavior

Primary sources: [W3C CSS Fonts Level 4 § `font-display`](https://drafts.csswg.org/css-fonts-4/#font-display-desc), [MDN `font-display`](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/font-display), Gecko source [`layout/style/nsFontFaceLoader.cpp`](https://searchfox.org/mozilla-central/source/layout/style/nsFontFaceLoader.cpp) & [`gfx/thebes/gfxUserFontSet.cpp`](https://searchfox.org/mozilla-central/source/gfx/thebes/gfxUserFontSet.cpp), and prefs (`all.js`).

| `font-display` | Block Period (FOIT) | Swap Period (FOUT / Reflow) | Failure Period | Firefox Internal Prefs |
| --- | --- | --- | --- | --- |
| `block` | Short (~3 s) | Infinite | None | `fallback_delay` = `3000` ms |
| `swap` | Extremely short (~100 ms; spec says "extremely small") | Infinite | None | `fallback_delay_short` = `100` ms |
| `fallback` | Extremely short (~100 ms) | Short (~3 s) | After 3 s (stays on fallback) | `fallback_delay_short` = `100` ms; `fallback_delay` = `3000` ms |
| `optional` | Extremely short (~100 ms) | **None (0 s)** | Immediate after block period | `fallback_delay_short` = `100` ms |

**Exact Gecko/Firefox mechanics for an uncached chunk encountered mid-scroll (`ModVirtualList.svelte`) or during typing (`CommandPalette`):**

1. **Block period triggers per newly activated `@font-face` entry, not once per page load.** In Gecko, each chunk is its own `@font-face` rule with its own `gfxUserFontEntry`. The first time a newly scrolled-in virtual row or typed character hits a `unicode-range` belonging to an uncached chunk, Firefox starts fetching that `.woff2` and enters the **100 ms block period** (`gfx.downloadable_fonts.fallback_delay_short`). During that 100 ms window, text matched to that face can briefly render invisibly (FOIT) if it is not already loaded.
2. **With `font-display: optional`:**
   - If the chunk finishes loading within **100 ms**, Gecko renders the chunk and invalidates WebRender text tiles for the newly available font.
   - If the chunk takes **> 100 ms**, Gecko marks that `gfxUserFontEntry` timed out for the current page load (`LOADING_TIMED_OUT`), falls back to the next font in `font-family`, and **never swaps it in** for the rest of the document lifetime (preventing late reflow/FOUT). The download typically continues in the background to populate HTTP cache for _future_ page loads.
   - **Critical Firefox cache edge case ([Bugzilla 1486158](https://bugzilla.mozilla.org/show_bug.cgi?id=1486158)):** Even when a `.woff2` chunk IS already stored in Firefox's disk cache, main-thread congestion, disk I/O, or WOFF2 decompression can push load completion past 100 ms, causing Firefox to falsely time out (`download timed out`) and stick with the fallback font!
   - **Browser divergence on `optional` background fetch:** Chrome reliably completes background fetches for caching (and maximizes hit rate when paired with `<link rel="preload">`). Firefox generally allows in-flight requests to populate cache for subsequent visits. Safari (WebKit) may deprioritize or stall background fetches for `optional` fonts on very slow connections.
3. **With `font-display: swap`:**
   - Gecko blocks up to ~100 ms, paints the fallback font, and then—when the uncached chunk arrives (e.g., 150–800 ms later during a virtual scroll flick)—**swaps the glyphs unconditionally**, triggering line-box/glyph-metric recomputation, WebRender tile invalidation, and `ModVirtualList.svelte` `measureElement` height churn (exactly issue #6!).
4. **In `CommandPalette` / `FilterView` typing:** Uncached chunks encountered when a user types a CJK character outside the preloaded catalog sample trigger the exact same 100 ms block window and (under `swap`) a mid-keystroke advance-width shift that temporarily desyncs `PaletteInputBar.svelte`'s `<textarea>` and mirror `<div>` if either element repaints across a font transition.

### 2.3 Interaction with Existing `.fonts-ready` Gating (`src/ui/shared/fontsPreload.ts`)

Current repo behavior observed in `src/ui/shared/fontsPreload.ts` and `src/ui/shared/fontsSample.ts`:

- `collectLatinFontSample()` explicitly **skips all CJK code points** (`0x3000–0x9fff`, `0xf900–0xfaff`, `0xff00–0xffef`, `>= 0x20000`).
- `REMOTE_FONT_SPECS` only preloads `'400/500/600 12px "Inter"'` and `'400/500/600 12px "JetBrains Mono"'`.
- `preloadRemoteFonts()` uses an **all-or-nothing gate**: `loadedGroups.every((faces) => faces.length > 0 && faces.every((face) => face.status === "loaded"))`. Only after every requested face resolves `"loaded"` does it add `.fonts-ready` to `<html>`.

Consequences if CJK chunked fonts are placed behind `.fonts-ready`:

1. **Pre-catalog blind spot:** Preloading `catalog + locale` characters at startup fetches only the chunks covering those ~478 chars (potentially just 3–8 chunks out of 50–100). If `.fonts-ready` then exposes all 50–100 `@font-face` rules on `--font-sans-stack` / `--font-mono-stack`, **any new mod added after deploy or any user-typed CJK character** outside those preloaded chunks still hits an uncached chunk mid-scroll or mid-typing!
2. **All-or-nothing stall:** If any single CJK chunk fails or stalls, `.fonts-ready` is never added—meaning Latin `Inter` and `JetBrains Mono` also remain blocked behind the same gate unless Latin and CJK gates are decoupled (e.g., `.fonts-ready` vs `.cjk-fonts-ready`).
3. **Why single static subset pairs cleanly with `.fonts-ready`:** Preloading 1 static `.woff2` (e.g., Level 1 3,500 chars) loads a single immutable resource into memory/font cache once before adding the class; scrolling and typing then hit zero additional network requests for 99.48% of Chinese characters. (Characters outside Level 1 are absent from the `@font-face` cmap / `unicode-range`, so if `unicode-range` is properly set to the exact code points inside the static `.woff2`, browsers fall straight to system fonts with zero network request!)
4. **Warning about `unicode-range` + `document.fonts.load()` sample mismatch:** Calling `doc.fonts.load('400 12px "MyCJK"', sample)` on a chunked font only loads chunks whose `unicode-range` intersects `sample`. With `font-display: optional`, if a non-preloaded chunk is later hit mid-scroll, Firefox will either block 100 ms or fall back permanently to the system font for that chunk, creating **mixed-typeface ransom-note lines** (half webfont, half Microsoft YaHei).

## 3. CSS `@font-face` Metric Overrides & Modern CSS Interactions

### 3.1 `@font-face` Metric Overrides (`ascent-override`, `descent-override`, `line-gap-override`, `size-adjust`)

Primary sources: [W3C CSS Fonts Level 5](https://www.w3.org/TR/css-fonts-5/), [W3C CSSWG Issue #8967](https://github.com/w3c/csswg-drafts/issues/8967), [MDN `size-adjust`](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/size-adjust), [MDN `ascent-override`](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/ascent-override).

- **Browser support:** `ascent-override`, `descent-override`, `line-gap-override`, and `size-adjust` have broad, long-standing cross-browser support (Chrome/Edge 87+, Firefox 89+, Safari 11.1+/17+ for newer descriptors — verify exact Safari baseline for `size-adjust` before relying on older Safari versions; unverified exact minimum for Safari `size-adjust`).
- **Critical spec interaction (`size-adjust` × overrides):** Per **W3C CSS Fonts Module Level 5** (clarified in CSSWG Issue #8967), percentage values of `ascent-override`, `descent-override`, and `line-gap-override` are multiplied by the **effective font size _after_ adjustment** (i.e., after `size-adjust` and `font-size-adjust` scaling), **not** the nominal CSS `font-size`:

  ```text
  effective_ascent = ascent-override × (computed font-size × size-adjust)
  ```

  Therefore, when matching a fallback `@font-face` whose `size-adjust` is `S` (e.g., `0.90` = `90%`) to a target metric `A` (relative to nominal `font-size`), authors **must divide by `S`**: `ascent-override: (A / S) * 100%`. Setting `ascent-override` without dividing causes line-box height to shrink/grow by an extra factor of `size-adjust`!
- **Note on CJK em-boxes:** `size-adjust` scales **both** glyph outlines and advance widths uniformly. Scaling a Latin fallback (`Arial`) or a CJK fallback (`Microsoft YaHei`) shifts horizontal wrap points in addition to vertical line-box height.

### 3.2 Interactions With Properties Actually Used in `src/style.css`

| Property / Rule (Location in Repo) | Browser Support | Interaction with `@font-face` Metric Overrides & CJK Fallbacks | Risk / Action |
| --- | --- | --- | --- |
| **`font-size-adjust: from-font`** (`src/style.css:193`, on `:root, body`) | **Baseline 2024** (Chrome/Edge 127+, Firefox 118+, Safari 17.0+, ~91%+ global). | **HIGH-IMPACT CJK TRAP:** Single-value `from-font` defaults to the **`ex-height`** metric extracted from the **first available font** in `font-family` ([CSS Fonts Level 5](https://drafts.csswg.org/css-fonts-5/)). Once `.fonts-ready` activates, the first font is `"Inter"` (Latin); before `.fonts-ready`, it is `"PingFang SC"` / `"Hiragino Sans GB"` / `"Helvetica"` / `"Noto Sans CJK SC"` / `"Microsoft YaHei"`. Because CJK ideographs lack lowercase letters and fill a ~1em square box, normalizing CJK fallback glyphs by an unrelated Latin `ex-height` ratio can unexpectedly enlarge or shrink CJK text relative to Latin text! CSS Fonts 5 adds CJK-aware `ic-width` / `ic-height` (based on `水`, U+6C34), **but** missing OS/2 metric tables trigger fallback quirks (tracked in [W3C CSSWG Issue #6384](https://github.com/w3c/csswg-drafts/issues/6384)). Also note: `font-size-adjust` composes with `size-adjust` to determine the "effective font size after adjustment" used by `ascent-override`/`descent-override`. | **Audit required.** Verify whether `font-size-adjust: from-font` scales `Microsoft YaHei` / `Noto Sans CJK SC` / any CJK webfont when `"Inter"` or `"JetBrains Mono"` is first in stack; consider scoping `font-size-adjust` off CJK fonts or verifying visually across Firefox/Chrome/Safari with real target fonts. |
| **`text-box-trim: trim-both; text-box-edge: cap alphabetic`** (`src/style.css:289` Latin buttons; `src/style.css:535` `.font-mono`; disabled at lines 308, 527, 541) | Chrome/Edge 133+, Safari 18.2+, Firefox **154+**. | Trims block-start/end half-leading to the font's **`cap` height** and **`alphabetic` baseline**, bypassing `ascent-override`/`descent-override`/`line-gap-override` for the trimmed outer box edges (though untrimmed lines and line-height calculations still use metric overrides). **CJK hazard:** CJK ideographs sit above the `cap` line and descend below the `alphabetic` baseline (CSS Inline 3 defines `ideographic` / `ideographic-ink` for CJK instead). `src/style.css` already turns off `text-box-trim: none` for CJK/mixed buttons (line 308), `.font-mono-multiline` (line 541), and `.data-table-root .font-mono.truncate` (line 527), **but plain `.font-mono` (line 535) remains trimmed globally**—any CJK glyphs inside unadorned `.font-mono` badges/headers/counts could clip vertically once a browser supports `text-box-trim`. | Keep `text-box-trim: none` on CJK/mixed mono elements (or scope `.font-mono` trim strictly to Latin/numeric elements like `[data-script="latin"]` / counts). |
| **`font-feature-settings: "cv05" 1, "cv08" 1, "zero" 1, "chws" 1`** (`src/style.css:255`, on `:lang(zh/ja/ko)` and `[data-script="cjk"\|"mixed"]`) | Supported in Chrome, Firefox, and Safari whenever the active font embeds those OpenType tables. | `chws` (Contextual Half-Width Spacing) only takes effect if the CJK font contains `chws` tables (or `halt`/`vhal`). Subsetting with `fontTools` >= v4.44.0 preserves `chws` automatically; older subsetters or stripping tools break it. Note: `font-feature-settings` overrides `font-variant-*` **only for the same feature tag**, so keeping `tnum` out of `font-feature-settings` lets `.font-mono` / `.figures` keep `font-variant-numeric: tabular-nums` working independently. | Verify chosen CJK font actually ships `chws` (or inject via `chws_tool`) and check whether `pyftsubset` / `cn-font-split` retains it. |
| **`text-autospace: normal`** (`src/style.css:243`, universal `*`) | **Broad support:** Chrome/Edge, Firefox **145+**, Safari **18.4+**. | Automatically inserts spacing between CJK and Latin/digit runs at the layout engine level. Changes visual horizontal advance at script boundaries independently of `@font-face` metric overrides. | Safe as long as both mirror and `<textarea>` in `CommandPalette` compute identical `text-autospace` (they both match `*`). |
| **`text-spacing-trim: trim-start`** (`src/style.css:250`, CJK/mixed scopes) | Chrome/Edge **123+**; **NOT supported in Firefox**; **NOT supported in Safari**. | Relies on embedded `chws`/`halt` OpenType tables in Chromium to collapse full-width punctuation whitespace; no-op in Firefox/Safari (which fall back to `font-feature-settings: "chws" 1` if present in the font). | Keep `font-feature-settings: "chws" 1` alongside `text-spacing-trim: trim-start` for cross-engine parity. |

### 3.3 `CommandPalette` `<textarea>` / Mirror Glyph-Advance Parity Invariant (`SPEC-0010`)

From `SPEC-0010` §6.1 and `src/ui/components/commandPalette/PaletteInputBar.svelte`:

- Standard Command Palette renders both `<textarea>` and its transparent highlight mirror `<div>` with `text-sm leading-5 [overflow-wrap:anywhere]` inheriting `var(--font-sans)`.
- Minecraft View Command Palette (`.mcChatInputBar` in `src/style.css:1725`) switches **both** `<textarea>` and mirror to `font-family: var(--font-mono-stack)`.
- Only **paint-only** properties are allowed on `.queryToken*` (`background-color`, `box-shadow`, `text-decoration`, `border-radius`); never `padding`, `border`, `margin`, `letter-spacing`, or `font-weight`.

**Implications for CJK webfont delivery & metric overrides:**

1. **Both elements must inherit the exact same font stack, `lang`, `data-script`, `font-feature-settings`, `text-autospace`, `text-spacing-trim`, and `font-size-adjust`.** Notice `PaletteInputBar.svelte` currently does not set explicit `data-script` on mirror vs `<textarea>`, so both inherit from ancestors—keep it symmetric!
2. **Mid-input font swaps desync caret/highlight overlay.** If a user types a CJK character that triggers a chunk fetch with `font-display: swap`, mirror and `<textarea>` can paint slightly out of phase or jump horizontally on swap (especially when `size-adjust` or `chws` differs between fallback and webfont). Preloaded single static subset (or OS-gated native fallback) avoids this completely.
3. **Unverified engine edge case to test at implementation time:** Chromium/Gecko/WebKit handling of `text-autospace: normal`, `text-spacing-trim: trim-start`, and `chws` inside `<textarea>` form controls versus normal `<div>` mirrors with `<span>`-wrapped tokens (remember `<span>` boundaries around tokens like `.queryToken` can sometimes affect contextual OpenType shaping / `chws` / `text-autospace` across element boundaries!). Verify mixed CJK + `:` + `"` + `Filters:(模组:"...")` alignment in real Firefox, Chrome, and Safari.

## 4. OS-Gated Font-Fallback Download Behavior

Suppose `--font-sans-stack` puts native OS CJK fonts **before** a downloadable CJK `@font-face`:

```css
font-family: "Inter", "PingFang SC", "Hiragino Sans GB", "Noto Sans CJK SC", "MyCJKWebFont", sans-serif;
```

Primary specs: [W3C CSS Fonts Level 4 §5.2 Matching Font Styles & Character Handling](https://drafts.csswg.org/css-fonts-4/#font-style-matching), [MDN `unicode-range`](https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/unicode-range), and [W3C CSS Font Loading API Level 3 – "find the matching font faces"](https://www.w3.org/TR/css-font-loading-3/#find-the-matching-font-faces).

### 4.1 Normal CSS Rendering (`font-family` Ordering)

| Scenario | Chrome (Blink) | Firefox (Gecko) | Safari (WebKit) |
| --- | --- | --- | --- |
| **(a) Every rendered glyph hits `PingFang SC` / `Hiragino Sans GB` / `Noto Sans CJK SC`** | **Does NOT download** `@font-face`. Per-character matching stops at the first available family containing the glyph. | **Does NOT download** `@font-face`. | **Does NOT download** `@font-face`. |
| **(b) Even ONE glyph misses all earlier families** (e.g., rare hanzi, CJK punctuation variant, symbol, or combining cluster mismatch in cluster matching) | **Downloads** the matching `@font-face` (either the matching `unicode-range` chunk, or the **entire** static subset `.woff2` if no `unicode-range` excludes that glyph!). | **Downloads** the matching `@font-face` for that glyph/cluster. | **Downloads** the matching `@font-face` (also sensitive to exact PostScript/family matching if `src: local(...)` is used). |
| **(c) Windows user without `PingFang SC` / `Hiragino Sans GB` / `Noto Sans CJK SC`** (before `Microsoft YaHei`) | Skips absent local fonts, hits `"MyCJKWebFont"`, and downloads it! | Same: hits `"MyCJKWebFont"` and downloads it! | Same (if ever on a system lacking those local families). |

**Subtle cluster-matching & punctuation trap:** Under CSS Fonts 4 **cluster matching**, a base character + combining mark or variation sequence searches for a family covering the _entire_ cluster. If an earlier OS font lacks an obscure symbol, full-width dash/bracket variant, or emoji/variation sequence present inside the `@font-face`'s `unicode-range`, a macOS/Linux user who already has `PingFang SC` / `Noto Sans CJK SC` can **accidentally download the entire 1–2 MB static CJK subset just to render one missing punctuation glyph!**

**Mitigation if OS-gating is chosen:** Narrow the `@font-face` `unicode-range` strictly to the exact code points inside the subset, avoid bundling rare non-CJK symbols/emoji that earlier CJK OS fonts omit, or gate Windows-only via platform/local-font detection before injecting the `@font-face` / class.

### 4.2 Does `document.fonts.load(spec, sample)` Bypass OS-Gating?

**YES — unconditionally.**

Per the W3C CSS Font Loading Module Level 3 specification's **"find the matching font faces"** algorithm:

1. `document.fonts.load(font, text)` parses the `font` shorthand string (`family`, `weight`, `style`, etc.).
2. It searches **only the `FontFace` objects registered in `document.fonts` (`FontFaceSet`)**, filtering by family list, style descriptors, and `unicodeRange` overlap with `text`.
3. It does **NOT** evaluate the page's CSS `font-family` fallback order and does **NOT** check whether `"PingFang SC"`, `"Hiragino Sans GB"`, or `"Noto Sans CJK SC"` already cover those characters locally! (The only way `document.fonts.load()` avoids a network fetch is if the matched `FontFace` itself uses `src: local("InstalledFont")` pointing at an installed local font, or is already `"loaded"`/`"loading"`.)

Therefore, if `preloadRemoteFonts()` in `src/ui/shared/fontsPreload.ts` calls `document.fonts.load('400 12px "MyCJKWebFont"', sample)` unconditionally, **macOS, iOS, and Linux users with `PingFang SC` / `Noto Sans CJK SC` will eagerly download the CJK `.woff2` even when CSS `font-family` puts native CJK fonts ahead of it.**

### 4.3 `local()` Inside `@font-face src:` Nuance

- Using `src: local("PingFang SC"), url(...)` directly inside a single `@font-face` prevents downloads when the local font exists, **but** Safari/WebKit is strict about matching exact PostScript or full font names inside `local()`.
- **Trade-off warning:** `src: local("PingFang SC"), url(...)` treats the installed font as the face for that `@font-face`'s descriptors — meaning metric overrides (`ascent-override`, `size-adjust`) intended for `url(...)` would also apply to the `local()` hit if defined in the same `@font-face` block! Putting local fallbacks as separate entries in `font-family` (not `src: local(...)`) keeps metric overrides cleanly scoped.

## 5. Summary Comparison of Delivery Strategies for Issue #6

| Strategy | Mid-Scroll Firefox FOIT / Reflow (Issue #6) | Cold-Cache Payload (Single Weight) | Arbitrary Typed CJK (`CommandPalette` / Search) | Cache Lifetime | Complexity |
| --- | --- | --- | --- | --- | --- |
| **1. Preloaded static `一级字表` (3,500) + punct `.woff2`** | **Zero** for 99.48% of Chinese; rare misses fall straight to system font if `unicode-range` is exact | ~1.0–1.4 MB sans; ~1.2–1.8 MB mono (per weight) | **Covered** (99.48%) with zero mid-typing fetch | **Immutable** (never churns with catalog) | Low (1–2 static files, simple `fontsPreload.ts` gate) |
| **2. Preloaded catalog-exact `.woff2` (~478+ CJK)** | **Zero** for catalog/UI; misses typed query chars | ~100–240 KB per weight | **Misses** unindexed user input (falls back to OS font) | **Churns** on every catalog/locale change | Medium (build pipeline must read live catalog/locales) |
| **3. `cn-font-split` 50–70 KB chunks + `font-display: optional`** | **No late swap/reflow**, _but_ uncached chunks hit Gecko 100 ms block + risk mixed-typeface lines (Bugzilla 1486158 even on cache!) | Smaller initial (only hit chunks), total larger if many chunks hit | Uncached typed chars stay on fallback font for entire session | Immutable hashed chunks | High (chunk manifest, `result.css`, preload coupling) |
| **4. `cn-font-split` 50–70 KB chunks + `font-display: swap`** | **Violates issue #6** on uncached chunks (100 ms block + late swap + WebRender tile invalidation + virtual-row height shift) | Smaller initial | Swaps mid-typing (risks mirror/caret desync) | Immutable hashed chunks | High |
| **5. OS-gated native fallback (no CJK download on macOS/Linux/iOS; Windows only gets subset)** | **Zero** on macOS/Linux/iOS; follows chosen strategy (1–4) on Windows | **0 KB** on macOS/Linux/iOS | Same as chosen Windows strategy | Immutable | Medium (must avoid unconditional `document.fonts.load()`, narrow `unicode-range`, handle detection carefully) |

## 6. Open / Unverified Details to Confirm Before `SPEC-0011`

1. **Exact `.woff2` byte sizes for the selected typeface candidates:** Measure directly via `pyftsubset` (`fontTools` >= 4.44.0) with and without `--no-hinting` at 1080p 100% Windows DirectWrite/ClearType before locking weight counts.
2. **Minimum Safari version for `size-adjust`:** Confirm exact WebKit/Safari support floor from Can I Use / MDN BCD if older Safari support matters.
3. **`cn-font-split` v8 OpenType feature preservation:** Confirm whether `chws`, `tnum`, `cv05`, `cv08`, and `zero` are preserved verbatim in generated chunks without cross-chunk bloat.
4. **`font-size-adjust: from-font` on CJK fallback text:** Test in real Firefox, Chrome, and Safari whether `src/style.css:193` currently distorts `Microsoft YaHei` / `PingFang SC` / `Noto Sans CJK SC` relative to `Inter` once `.fonts-ready` applies.
5. **`CommandPalette` `<textarea>` vs `<span>`-split mirror parity:** Test mixed CJK + Latin + punctuation strings (e.g., `筛选:(模组:"机械动力")`) under `text-autospace: normal`, `text-spacing-trim: trim-start`, and `chws` in Firefox, Chrome, and Safari to confirm `<span>` token wrappers do not break shaping parity against the raw `<textarea>`.
6. **Exact OS detection strategy if Windows-only gating is adopted:** Decide whether to rely on CSS `font-family` ordering (knowing the single-missing-glyph download leak risk and never calling `document.fonts.load()` unconditionally) vs explicit local font/platform probing before loading the CJK `@font-face` stylesheet.

## 7. Primary Sources

- W3C CSS Fonts Module Level 4 (`font-display`, font matching, cluster matching, `unicode-range`): https://drafts.csswg.org/css-fonts-4/
- W3C CSS Fonts Module Level 5 (`font-size-adjust`, `from-font`, `ic-width`/`ic-height`, metric overrides): https://drafts.csswg.org/css-fonts-5/
- W3C CSSWG Issue #8967 (`[css-fonts-5] font-size-adjust and font metrics overrides`): https://github.com/w3c/csswg-drafts/issues/8967
- W3C CSSWG Issue #6384 (`font-size-adjust` missing font metrics): https://github.com/w3c/csswg-drafts/issues/6384
- W3C CSS Font Loading Module Level 3 (`FontFaceSet.load()`, "find the matching font faces"): https://www.w3.org/TR/css-font-loading-3/
- W3C CSS Inline Layout Module Level 3 (`text-box-trim`, `text-box-edge`, ideographic edges): https://www.w3.org/TR/css-inline-3/
- MDN `font-display`: https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/font-display
- MDN `unicode-range`: https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/unicode-range
- MDN `size-adjust`: https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/size-adjust
- MDN `ascent-override`: https://developer.mozilla.org/en-US/docs/Web/CSS/@font-face/ascent-override
- MDN `font-size-adjust`: https://developer.mozilla.org/en-US/docs/Web/CSS/font-size-adjust
- MDN `text-box-trim`: https://developer.mozilla.org/en-US/docs/Web/CSS/text-box-trim
- MDN `text-autospace`: https://developer.mozilla.org/en-US/docs/Web/CSS/text-autospace
- MDN `text-spacing-trim`: https://developer.mozilla.org/en-US/docs/Web/CSS/text-spacing-trim
- Mozilla Gecko Searchfox (`nsFontFaceLoader.cpp`, `gfxUserFontSet.cpp`, `fallback_delay_short`): https://searchfox.org/mozilla-central/source/layout/style/nsFontFaceLoader.cpp and https://searchfox.org/mozilla-central/source/gfx/thebes/gfxUserFontSet.cpp
- Mozilla Bugzilla 1486158 (`font-display: optional` timing out on cached fonts): https://bugzilla.mozilla.org/show_bug.cgi?id=1486158
- `fontTools` `pyftsubset` docs: https://fonttools.readthedocs.io/en/latest/subset/index.html
- `fontTools` PyPI changelog (v4.44.0 PR #3305 keeping `chws`/`vchw`/`halt`/`vhal`): https://pypi.org/project/fonttools/
- `cn-font-split` GitHub repository & `CONFIG.md`: https://github.com/KonghaYao/cn-font-split
- Cloudflare Workers Builds build image runtimes (Node.js / Python / `uv`): https://developers.cloudflare.com/workers/ci-cd/builds/configuration/
- 《通用规范汉字表》 (一级字表 3,500 chars): https://zh.wikisource.org/wiki/%E9%80%9A%E7%94%A8%E8%A7%84%E8%8C%83%E6%B1%89%E5%AD%97%E8%A1%A8
- GB2312 (6,763 chars: 3,755 Level 1 + 3,008 Level 2): https://en.wikipedia.org/wiki/GB_2312
