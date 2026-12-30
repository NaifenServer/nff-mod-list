# SPEC-0011: Bilingual CJK Sans & Mono Font Serving

**Status:** Ready for Implementation **Related:** [ADR-0011](../adr/ADR-0011-self-hosted-cjk-font-serving.md), [TIX-0011](../tix/TIX-0011-cjk-font-serving/map.md), [DESIGN.md](../../DESIGN.md), [SPEC-0001](./SPEC-0001-nff-mod-list.md), [SPEC-0010](./SPEC-0010-command-palette-query-builder.md), [GLOSSARY.md](../../GLOSSARY.md), [03-font-hosting-and-cdn-quotas.md](../research/03-font-hosting-and-cdn-quotas.md), [04-cjk-sans-and-mono-typeface-candidates.md](../research/04-cjk-sans-and-mono-typeface-candidates.md), [05-cjk-font-subsetting-and-preload-mechanics.md](../research/05-cjk-font-subsetting-and-preload-mechanics.md)

---

## 1. Overview & Scope

This specification defines the self-hosted, zero-cost, bilingual (`en` base + `zh-CN`) webfont serving architecture covering both sans-serif and monospace typography across `List View`, `Data Table View`, `Minecraft View`, `Filter View`, `CommandPalette`, and Export preview. It eliminates `Microsoft YaHei` and `SimSun` degradation on 1080p 100% (96 DPI) Windows displays, structurally prevents mid-scroll Firefox FOIT and WebRender tile-invalidation reflows during virtual scrolling in `ModVirtualList.svelte` (issue #6), keeps Cloudflare Workers Free usage unaffected, and remains reachable from mainland China wherever the app itself loads.

### 1.1 In Scope

- Reproducible font build script `scripts/build-fonts.py` (`pnpm fonts:build`), pinned upstream font-build config, canonical `《通用规范汉字表》一级字表` 3,500-character UTF-8 text file, and SIL OFL 1.1 license notices.
- Three committed script-hashed `.woff2` binaries in `public/fonts/<name>.<hash8>.woff2`, auto-generated `src/styles/fonts.generated.css`, and machine-readable `src/styles/fonts.manifest.json`.
- `public/_headers` scoped strictly to `/fonts/*` immutable caching and CORS.
- `index.html` cleanup (removing Google Fonts tags) and script-synced Tier-1 `<link rel="preload">` block.
- `src/style.css` and `src/ui/components/minecraft/minecraft.css` migration (4-state root stacks, `800 -> 700` weight normalization across 9 rules, `.font-mono` OpenType feature scoping, opt-in `.font-mono-trim`, mono `font-size-adjust: none`, and `CommandPalette` mirror parity).
- Runtime preload refactor in `src/ui/shared/fontsSample.ts`, `src/ui/shared/fontsPreload.ts`, `src/ui/components/App.svelte`, and `src/ui/defaults/caret.ts`.
- `lefthook.yml` `pre-push` glob updates (`public/fonts/**`, `public/_headers`).
- Automated Vitest suites (`tests/ui/shared/fonts.test.ts` and a Node-only font-contract suite) plus pre-lock binary and manual browser acceptance gates.

### 1.2 Out of Scope

- `PublishedCatalog` (`schemaVersion: 1`) schema changes and `GLOSSARY.md` edits (no new domain entities are introduced).
- `vite.config.ts` modifications (assets stay under `public/fonts/` rather than Vite bundling).
- `/assets/*` cache rules in `public/_headers` (separate scope).
- Non-typography visual redesign (colors, layout, spacing, view structure, and motion outside typography stacks, font delivery, metric overrides, and weight alignment).
- Dynamic per-catalog subsetting or `cn-font-split` chunked runtime fetching.

---

## 2. Hosting Origin, Caching & Cross-Platform Delivery

- **Hosting origin**: Self-host all 3 `.woff2` binaries on Cloudflare Workers Static Assets under `public/fonts/` (served at `/fonts/*`), outside `wrangler.jsonc`'s `assets.run_worker_first: ["/catalog.json", "/api/*", "/health"]`. This guarantees unlimited $0 static asset requests, zero Worker invocations, zero R2 Class B operations, same-origin multiplexing, zero third-party CDN supply-chain risk, and mainland China reachability via Cloudflare offshore PoPs without blocked `fonts.googleapis.com` / `fonts.gstatic.com` requests or post-2021 jsDelivr ICP issues. File counts (3 files) and sizes (each `<= 2.5 MB`) sit far below Cloudflare's 20,000 files/version and 25 MiB/file caps.
- **`public/_headers` immutable cache rule**: Create `public/_headers` scoped strictly to `/fonts/*` (leaving `/assets/*` untouched), well within Cloudflare's 100-rule and 2,000-character-per-line limits:

```text
/fonts/*
  Cache-Control: public, max-age=31536000, immutable
  Access-Control-Allow-Origin: *
```

- **Cross-platform delivery (no OS-gating)**: Deliver both CJK sans and CJK mono webfonts to all operating systems (Windows, macOS, Linux, iOS, Android) for uniform typography, optical weights, and baseline metrics. Native OS CJK fonts (`Noto Sans CJK SC`, `PingFang SC`, `Hiragino Sans GB`, `Microsoft YaHei UI`, `Microsoft YaHei`) remain behind the webfonts as pre-ready, rare-glyph, and offline fallbacks.

---

## 3. Typeface Architecture, Weight Inventory & 3-File Split

- **Unified sans-serif family (dropping `Inter`)**: Derive both `"Noto Sans SC Latin"` and `"Noto Sans SC"` from the exact same clamped `Noto Sans SC` Variable Font (`wght 350..700`, SIL OFL 1.1; shared outlines with Adobe `Source Han Sans SC`), giving native Latin+CJK stroke, proportion, and baseline harmony with zero cross-family seam.
- **Monospace pairing (0 extra CJK mono bytes)**: Keep self-hosted `"JetBrains Mono"` (`wght 350..700`, SIL OFL 1.1) as the primary Latin monospace face and reuse `"Noto Sans SC"` as the CJK monospace fallback (`--font-mono-stack: "JetBrains Mono", "Noto Sans SC", ...`), eliminating Windows `SimSun` / `Microsoft YaHei` fallback on mono CJK surfaces (`FilterQueryBar`, Export preview, `ModIcon`, filenames, `Minecraft View` Command Palette). Strict 2:1 CJK:ASCII alignment is intentionally relaxed (`0.6em` ASCII vs `1.0em` full-width CJK ≈ `1.67:1`).
- **Continuous weight range (`350..700`)**: Clamped Variable Fonts preserve light weights (`400`/`500`/`600`), dark-mode optical halation thinning (`--weight-body: 365`, `--weight-medium: 470`, `--weight-heading: 560`), and bold (`700`) with zero faux-bold at a smaller CJK payload than shipping 2–3 static weights. Existing CSS `font-weight: 800` rules normalize to `700` (§5.3).
- **Exact `unicode-range` issue #6 guarantee**: Emit exact cmap-derived `unicode-range` descriptors for each subset. `"Noto Sans SC"` excludes ASCII (so it is safe to prepend under `.cjk-fonts-ready` alone), and rare hanzi outside `一级字表` (~0.52% of general Chinese text) miss its `unicode-range` and fall straight through to OS CJK fallbacks with zero network fetch.

| File Path | `@font-face` `font-family` | Weight Axis | `font-display` | Subset Scope | Expected Size | CI Budget | HTML Preload |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `public/fonts/noto-sans-sc-latin.<hash8>.woff2` | `"Noto Sans SC Latin"` | `350 700` | `swap` | ASCII printable `U+0020-007F`, Latin-1/common Latin, General Punctuation `U+2000-206F` | ~20–40 KB | `<= 60 KB` | Yes (Tier 1) |
| `public/fonts/noto-sans-sc-cjk.<hash8>.woff2` | `"Noto Sans SC"` | `350 700` | `swap` | `《通用规范汉字表》一级字表` (3,500 hanzi, ~99.48% coverage), CJK Symbols & Punctuation `U+3000-303F`, Halfwidth & Fullwidth Forms `U+FF00-FFEF` | ~1.4–2.2 MB | `<= 2.5 MB` | No (Tier 2 JS) |
| `public/fonts/jetbrains-mono.<hash8>.woff2` | `"JetBrains Mono"` | `350 700` | `swap` | Latin monospace subset | ~30–45 KB | `<= 80 KB` | Yes (Tier 1) |

- Baseline measured unique CJK counts in the repository are `ui.json`: 419, all `zh-CN` locales: 427, `public/catalog.json`: 133, union: 478; the immutable 3,500-char `一级字表` subset is decoupled from catalog and `Locale Catalog` churn so cache keys remain stable across deploys.

---

## 4. Font Build Pipeline, Artifact Pinning & Licensing

- **Artifact ownership**: Commit the 3 prebuilt script-hashed `.woff2` files under `public/fonts/`, auto-generated `src/styles/fonts.generated.css`, and `src/styles/fonts.manifest.json` in the repository. `pnpm build`, `pnpm dev`, GitHub Actions CI, and Cloudflare Workers Builds remain fast, deterministic, offline-safe, and Node-only.
- **Reproducible script**: Run `scripts/build-fonts.py` via `pnpm fonts:build` (`uv run scripts/build-fonts.py`) using PEP 723 inline pinned dependencies (`fonttools`, `brotli`, `chws_tool`).
- **Upstream pinning & licensing**:
  - Pin exact upstream release URLs and SHA-256 checksums in a committed font-build config/manifest for raw `Noto Sans SC` VF and `JetBrains Mono` VF.
  - Prefer `notofonts/noto-cjk` / Google Fonts TTF VF over CFF2 after pre-lock binary verification (§7.2) confirming `.woff2` size, 12–14 px 96 DPI Windows DirectWrite clarity, `OS/2.sxHeight`, and `OFL.txt` no-RFN terms; fall back to Adobe `Source Han Sans SC` 2.005R TTF VF with an internal `name`-table rename per SIL OFL 1.1 RFN `'Source'` if required.
  - Commit the canonical UTF-8 `《通用规范汉字表》一级字表` 3,500-character text file with source citation and an exact unique-character-count assertion.
  - Ship SIL OFL 1.1 license notices alongside `public/fonts/`.
- **Build steps**:
  1. Download or read cached upstream font binaries and verify pinned SHA-256 checksums.
  2. Inspect `Noto Sans SC` `GPOS` table for `chws`; if absent, inject `chws` automatically via `chws_tool` prior to instancing and subsetting.
  3. Clamp both Variable Fonts to `wght=350:700` via `fontTools.varLib.instancer`.
  4. Subset each output via `pyftsubset` with `--flavor=woff2`, retaining TrueType hinting by default (`--no-hinting` is permitted only if 1080p 96 DPI Windows visual verification proves equal or better clarity), using additive layout feature flags: `--layout-features+="tnum,cv05,cv08,zero"` for `JetBrains Mono`, and `--layout-features+="tnum,chws,vchw,halt,vhal,palt"` for both `Noto Sans SC` Latin and CJK.
  5. Compute 8-character content hashes, write `public/fonts/noto-sans-sc-latin.<hash8>.woff2`, `public/fonts/noto-sans-sc-cjk.<hash8>.woff2`, and `public/fonts/jetbrains-mono.<hash8>.woff2`, and purge stale `public/fonts/*.woff2` files so zero orphans remain.
  6. Generate `src/styles/fonts.generated.css` with exact cmap-derived `unicode-range` descriptors, `url("/fonts/<name>.<hash8>.woff2")`, `font-display: swap`, and shared auto-computed vertical metric overrides (`ascent-override`, `descent-override`, `line-gap-override`, dividing by `size-adjust` per CSS Fonts 5 / CSSWG #8967 whenever `size-adjust` is used) directly from `Noto Sans SC`'s binary `OS/2`/`hhea` tables to align `"JetBrains Mono"` with `"Noto Sans SC"` and minimize vertical line-box shift across class flips (without emitting synthetic `local()` OS fallback `@font-face` blocks).
  7. Generate `src/styles/fonts.manifest.json` recording exact filenames, content hashes, byte sizes, Tier-1 preload flags, and `unicode-range` metadata.
  8. Synchronize the delimited Tier-1 preload block (`<!-- fonts:preload:start -->` / `<!-- fonts:preload:end -->`) in `index.html`.
- **Git hook integration**: Extend `lefthook.yml` `pre-push` `build` and `tests` globs to include `public/fonts/**` and `public/_headers`.

---

## 5. HTML, Stylesheet Wiring & CSS Typography Contract

### 5.1 `index.html` & Stylesheet Import

- Remove `<link rel="preconnect" href="https://fonts.googleapis.com">`, `<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>`, and `<link rel="stylesheet" data-remote-fonts ...>` from `index.html`.
- Maintain a script-synced delimited block strictly for Tier-1 assets (`noto-sans-sc-latin.<hash8>.woff2` and `jetbrains-mono.<hash8>.woff2`), explicitly excluding `noto-sans-sc-cjk.<hash8>.woff2` so pure-`en` visits download 0 CJK bytes:

```html
<!-- fonts:preload:start -->
<link rel="preload" href="/fonts/noto-sans-sc-latin.<hash8>.woff2" as="font" type="font/woff2" crossorigin>
<link rel="preload" href="/fonts/jetbrains-mono.<hash8>.woff2" as="font" type="font/woff2" crossorigin>
<!-- fonts:preload:end -->
```

- Import `./styles/fonts.generated.css` from `src/style.css` so Vite bundles all `@font-face` rules into the main stylesheet and eliminates runtime stylesheet wait logic.

### 5.2 Four-State Root Font Stacks

Define `--font-sans-fallback` and `--font-mono-fallback` on `:root` (dropping `"Helvetica"`, placing `"Segoe UI"` only behind native CJK fonts, and using a CJK-safe mono tail to eliminate Windows `SimSun`):

```css
:root {
  --font-sans-fallback:
    "Noto Sans CJK SC", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei UI", "Microsoft YaHei",
    "Segoe UI", system-ui, sans-serif;
  --font-mono-fallback:
    ui-monospace, "SFMono-Regular", "Menlo", "Consolas", "Noto Sans CJK SC", "PingFang SC",
    "Microsoft YaHei UI", monospace;
  --font-sans-stack: var(--font-sans-fallback);
  --font-mono-stack: var(--font-mono-fallback);
}

.fonts-ready {
  --font-sans-stack: "Noto Sans SC Latin", var(--font-sans-fallback);
  --font-mono-stack: "JetBrains Mono", var(--font-mono-fallback);
}

.cjk-fonts-ready {
  --font-sans-stack: "Noto Sans SC", var(--font-sans-fallback);
  --font-mono-stack: "Noto Sans SC", var(--font-mono-fallback);
}

.fonts-ready.cjk-fonts-ready {
  --font-sans-stack: "Noto Sans SC Latin", "Noto Sans SC", var(--font-sans-fallback);
  --font-mono-stack: "JetBrains Mono", "Noto Sans SC", var(--font-mono-fallback);
}
```

Because `"Noto Sans SC"` carries a CJK-only `unicode-range`, `.cjk-fonts-ready` without `.fonts-ready` remains ASCII-safe and falls through to OS Latin/Mono fallbacks when Tier 1 fails.

### 5.3 Weight Normalization (`800 -> 700`)

Normalize all 9 existing `font-weight: 800` rules down to `700` so every rendered weight sits inside the clamped `350..700` Variable Font range:

- `src/style.css` (3 rules): `.vtParen`, `.companion-doze-bubble`, `.mcChatSlash`.
- `src/ui/components/minecraft/minecraft.css` (6 rules): `.mc-rail-srv-title`, `.mc-pop-header`, `.mc-detail-title`, `.mc-srv-card-name`, `.mc-opt-title`, `.mc-export-title`.

### 5.4 OpenType Feature Scoping, `text-box-trim`, `font-size-adjust` & Mirror Parity

- **OpenType scoping**: Remove `"cv05" 1, "cv08" 1, "zero" 1` from `:root, body` and from the general `:where(:lang(zh), :lang(ja), :lang(ko))` / `[data-script="cjk"|"mixed"]` rule (preserving `text-spacing-trim: trim-start` and `font-feature-settings: "chws" 1` on CJK/mixed scopes). Apply `font-feature-settings: "cv05" 1, "cv08" 1, "zero" 1` on `.font-mono`, `.mcChatInputBar`, and Minecraft View `--mc-mono` surfaces. Add `font-feature-settings: "cv05" 1, "cv08" 1, "zero" 1, "chws" 1` for `.font-mono`, `.mcChatInputBar`, and Minecraft View `--mc-mono` surfaces inside `:where(:lang(zh), :lang(ja), :lang(ko))` or `[data-script="cjk"|"mixed"]` so non-additive `font-feature-settings` never drops `chws`.
- **`text-box-trim` opt-in**: Remove global `line-height: 1; text-box-trim: trim-both; text-box-edge: cap alphabetic;` from `.font-mono` (keeping `font-variant-numeric: tabular-nums;`). Move `line-height: 1; text-box-trim: trim-both; text-box-edge: cap alphabetic;` to an opt-in `.font-mono-trim` class applied strictly to guaranteed Latin/numeric badges, `<kbd>`, and counters so `ModIcon`, `PaletteResultRow`, `FilterQueryBar`, and `.font-mono-multiline` never clip CJK glyphs with zero `MutationObserver` cost.
- **`font-size-adjust` guard**: Keep `font-size-adjust: from-font` on `:root, body` (verified against the pinned `Noto Sans SC` binary's `OS/2.sxHeight` per CSSWG #6384, using `@font-face` metric overrides as fallback for unsupported browsers or `sxHeight` mismatches). Set `font-size-adjust: none` on `.font-mono`, `.mcChatInputBar`, and Minecraft View `--mc-mono` surfaces so `JetBrains Mono`'s x-height never distorts inline CJK glyphs.
- **`CommandPalette` mirror parity**: Preserve strict `<textarea>` vs highlight mirror parity in `PaletteInputBar.svelte` and `.mcChatInputBar` across `font-family`, `font-feature-settings`, `font-size-adjust`, `text-autospace`, and `text-spacing-trim`.

---

## 6. Runtime Preload Lifecycle & Caret Resync

- **`src/ui/shared/fontsSample.ts`**: Replace `collectLatinFontSample` with `catalogNeedsCjkFont(catalog: PublishedCatalog | null, locale: Locale): boolean`, scanning active-locale rendered server display names (`getServerDisplayName`), mod localized names (`getModLocalizedName`), mod localized descriptions (`getModLocalizedDescription`), and categories via `hasCjk` from `src/ui/defaults/script.ts`.
- **`src/ui/shared/fontsPreload.ts`**:
  - Export `FONTS_READY_CLASS = "fonts-ready"`, `CJK_FONTS_READY_CLASS = "cjk-fonts-ready"`, `preloadLatinFonts(doc?)`, and `preloadCjkFonts(doc?)`.
  - Remove `waitForRemoteFontStylesheet` and any `link[data-remote-fonts]` dependency.
  - `preloadLatinFonts(doc?)` loads `'400 12px "Noto Sans SC Latin"'` and `'400 12px "JetBrains Mono"'` with sample `"Aa0"` (1 call per VF covering `350..700`), adding `.fonts-ready` only when all returned face groups are non-empty and every face reports `status === "loaded"`.
  - `preloadCjkFonts(doc?)` loads `'400 12px "Noto Sans SC"'` with sample `"中"`, adding `.cjk-fonts-ready` only when loaded.
  - Deduplicate concurrent in-flight promises per document and tier via `WeakMap` (no test-only global reset seam).
  - Short-circuit to `true` when the corresponding ready class is already present on `<html>`.
  - Clear the cached `WeakMap` entry on failure or rejection so a subsequent call (for example, an `en -> zh-CN` switch after transient offline) retries cleanly.
  - Omit any artificial short JavaScript timeout: OS fallback paints immediately with zero FOIT, flipping once when loading finishes; failure leaves the corresponding class off `<html>` without blocking the other tier.
- **`src/ui/components/App.svelte`**:
  - Inside `onMount`, immediately after `store.initLocale()`, call `void preloadLatinFonts()` in parallel with `store.load()`.
  - When initial `store.locale === "zh-CN"`, also call `void preloadCjkFonts()` immediately on mount in parallel with Tier 1 and `store.load()`.
  - After `store.load()` resolves, if `store.locale !== "zh-CN"` and `catalogNeedsCjkFont(store.catalog, store.locale)`, call `void preloadCjkFonts()`.
  - Add an `$effect` calling `void preloadCjkFonts()` whenever `store.locale === "zh-CN"` (handling runtime `en -> zh-CN` switches).
- **`src/ui/defaults/caret.ts`**: Defer `onFontDone`'s `syncCaret(true)` call to `requestAnimationFrame` (matching `underline.ts`) so the gliding caret re-measures cleanly after `.fonts-ready` or `.cjk-fonts-ready` flips on `<html>`.

---

## 7. Verification & Acceptance Contract

### 7.1 Layer 1 — Automated Vitest Suites (Node-only under `pnpm test` / `pnpm verify`)

- **`tests/ui/shared/fonts.test.ts`**:
  - `catalogNeedsCjkFont`: null/empty catalog returns `false`; pure-`en` catalog returns `false`; `en` locale with CJK server display name, mod name, description, or category returns `true`; `zh-CN` localized strings return `true`.
  - `preloadLatinFonts` / `preloadCjkFonts`: Tier-1/Tier-2 decoupling; pure-`en` flow performs zero CJK `fonts.load` calls; `zh-CN` eager parallel load; `en -> zh-CN` on-demand load; bidirectional failure isolation (Tier 2 failure never blocks `.fonts-ready`, Tier 1 failure never blocks `.cjk-fonts-ready`); failure cache-clear enables clean retry; concurrent promise deduplication per document and tier via `WeakMap`; already-ready short-circuit; zero `link[data-remote-fonts]` dependency.
- **Node-only font-contract suite (`tests/build/fontsContract.test.ts`)**:
  - Exact 3-file hash synchronization across `public/fonts/*.woff2`, `src/styles/fonts.generated.css` `url("/fonts/...")`, `src/styles/fonts.manifest.json`, and `index.html` Tier-1 `<link rel="preload">` block, with zero orphaned `.woff2` files in `public/fonts/` and zero CJK `<link rel="preload">` tags in `index.html`.
  - Per-file byte-size budgets (`noto-sans-sc-latin <= 60 KB`, `jetbrains-mono <= 80 KB`, `noto-sans-sc-cjk <= 2.5 MB`, all far below Cloudflare's 25 MiB asset cap).
  - `public/_headers` `/fonts/*` rule sets `Cache-Control: public, max-age=31536000, immutable` and `Access-Control-Allow-Origin: *` within Cloudflare's 100-rule and 2,000-character line limits.
  - `wrangler.jsonc` `assets.run_worker_first` excludes `/fonts/*`.
  - Committed `《通用规范汉字表》一级字表` text file asserts exact 3,500 unique characters.
  - SIL OFL 1.1 license notices are present alongside `public/fonts/`.

### 7.2 Layer 2 — Pre-Lock Binary & Manual Browser Acceptance Gates

- **Pre-lock binary check**: Inspect the pinned `Noto Sans SC` Variable Font (TTF VF vs CFF2 VF) for exact `.woff2` size, 12–14 px 96 DPI Windows DirectWrite clarity, `OS/2.sxHeight` compatibility with `font-size-adjust: from-font`, `GPOS` `chws` presence (or automatic injection via `chws_tool`), and `OFL.txt` no-RFN confirmation.
- **Firefox Profiler fast-scroll trace (`ModVirtualList.svelte`)**: Verify 0 mid-scroll `.woff2` fetches, 0 Gecko 100 ms FOIT blocks, and 0 WebRender tile-invalidation reflows (issue #6).
- **1080p 100% (96 DPI) Windows DirectWrite check**: Inspect 12–14 px text in both light and dark modes (`365`/`470`/`560`/`700`), confirming elimination of `Microsoft YaHei` and `SimSun` degradation across primary sans and mono CJK surfaces.
- **`CommandPalette` cross-browser parity**: Verify mixed CJK/Latin/punctuation `<textarea>` vs highlight mirror alignment and spring-caret parity (including post-class-flip rAF caret resync) in standard `PaletteInputBar.svelte` and `.mcChatInputBar` across Firefox, Chrome, and Safari.
- **Cold-cache Network waterfalls**: Confirm pure-`en` visits download 0 CJK bytes (only Tier-1 preloads) and `zh-CN` visits download all 3 `.woff2` files with `Cache-Control: public, max-age=31536000, immutable` and zero Worker invocations.
