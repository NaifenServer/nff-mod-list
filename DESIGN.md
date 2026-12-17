# DESIGN.md — Locked UI & UX Design System

**Status:** Locked **Related:** [AGENTS.md §2](AGENTS.md), [GLOSSARY.md](GLOSSARY.md), [SPEC-0001](docs/spec/SPEC-0001-nff-mod-list.md)

This document is the single source of truth for visual tokens, interaction patterns, tooltip/toggletip/toast rules, copy conventions, and baseline accessibility in `nff-mod-list`. Feature PRs that introduce new UI surfaces or page layouts must extend `DESIGN.md` in the same PR.

---

## 1. Design Principles

- **Directory-first clarity**: Keep mod names, versions, side requirements, categories, and platform actions scannable without hover-only mystery meat or redundant instructional prose.
- **Native web-platform primitives**: Prefer semantic HTML (`<aside>`, `<main>`, `<search>`, `<time>`, `<ul>`/`<li>`), `popover`, `interestfor`, `<dialog>`, `color-scheme`, and `@starting-style`, backed by lazy polyfills or JS fallbacks (`@oddbird/popover-polyfill`, `interestfor`, Floating UI) where browser support varies.
- **Bilingual parity**: English (`en`) is the base copy language with Simplified Chinese (`zh-CN`) localization; both locales use canonical [GLOSSARY.md](GLOSSARY.md) terminology and maintain exact key and placeholder parity.

---

## 2. Color System & Dark Mode

- **Surface & neutral tokens (`src/style.css`)**: Standard neutral/zinc OKLCH palette (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`) with `--radius: 0.625rem`.
- **Semantic accents**:
  - **Side badges (`src/ui/shadcn/badge/variants.ts`)**: `serverOnly` uses emerald, `clientOptional` uses amber, and `unknown` uses muted neutral.
  - **Hybrid loader split**: Mod sections/badges use sky accents (`sky-*`); Plugin sections/badges use violet accents (`violet-*`).
  - **Platform actions**: Modrinth uses emerald, CurseForge uses orange, and MCMOD uses sky; direct links use solid borders with platform hover accents, while search-fallback links use dashed borders at muted contrast (`opacity-75`, full on hover).
- **Theme modes (`light`, `dark`, `auto`)**: `auto` is always labeled `Follow system` / `跟随系统` without appending `(Dark)` or `(Light)`.
- **FOUC-free dark mode & OS sync**: `<meta name="color-scheme" content="light dark">` and a blocking pre-paint script in `index.html` resolve initial `.dark` class and `meta[name="color-scheme"]` content before first paint; `src/style.css` maps `color-scheme` via `:has(> head > meta[name="color-scheme"])` and `@media (prefers-color-scheme: dark)` fallback; `src/state/catalog.svelte.ts` keeps `matchMedia` and cross-tab `storage` listeners synchronized.

---

## 3. Typography & CJK Rules

- **Progressive font loading**: Render immediately with native CJK-first `--font-sans-stack` (`"PingFang SC"`, `"Hiragino Sans GB"`, `"Helvetica"`, `"Noto Sans CJK SC"`, `"Microsoft YaHei UI"`, `"Microsoft YaHei"`, `system-ui`, `sans-serif`) and `--font-mono-stack`, upgrading to remote `Inter` and `JetBrains Mono` via `.fonts-ready` (`src/ui/shared/fonts.ts`) to prevent scroll/render flicker.
- **Universal CJK/ASCII spacing**: Unlayered `:root, *, *::before, *::after` applies `text-autospace: normal` and `text-spacing-trim: space-all`.
- **Numeric & code trim**: `.font-mono` applies `font-variant-numeric: tabular-nums`, `line-height: 1`, `text-box-trim: trim-both`, and `text-box-edge: cap alphabetic` for single-line counters, versions, and ports; `.font-mono-multiline` resets `line-height: 1.35` and `text-box-trim: none` for wrapping filenames and IDs.
- **Wrapping & measure**: Headings (`h1`–`h3`) use `text-wrap: balance`, body paragraphs use `text-wrap: pretty`, descriptions cap line length at `max-w-[70ch]`, `<code>` uses `overflow-wrap: anywhere`, and UI font sizes use `rem` units rather than hard-coded sub-12px pixel overrides.

---

## 4. Layout Shell & Controls (Default List)

- **App frame**: Viewport-locked `h-dvh overflow-hidden` shell (`flex-col lg:flex-row`) with persistent `Sidebar` (`lg:w-68`) and scrollable virtualized main list (`ModVirtualList` or `HybridModList`). Mobile viewports render a compact top bar with `safe-area-inset-top` padding and an expandable drawer (`aria-expanded`, `aria-controls`, `Escape` dismiss).
- **Sidebar footer Settings button**: Displays the `<Settings>` icon + `Settings` (`settings.open`) only — never append inline theme badges or status pills inside the button.
- **`ServerHeader`**: Displays server name, loader badges, MC version, `<time datetime>` sync timestamp, copy-port button (`Copy` -> `Check` feedback for `2000ms`), and `ExportMenu`.
- **Toolbar**: `<search>` landmark with `type="search"` input and conditional clear button, `Reset` button shown only when `hasActiveFilters` is true, Hybrid quick-jump buttons (`Mods`, `Plugins`), and directional sort buttons (`Name`, `Side`).
- **`ModRow`**: `ModIcon` (`alt=""`), primary/secondary bilingual names (`Missing zh-CN` badge when `locale === "zh-CN"` without `nameZh`), `v{version}`, clickable `SideBadge` and category filter pills, `line-clamp-2` description, `<code>` filename, and `PlatformLinks`.

---

## 5. Tooltips, Toggletips & Toasts (Locked Policy)

- **Delegated tooltip infrastructure (`src/ui/shared/tooltip.ts`)**: Uses Top Layer `popover="hint"` positioned via Floating UI (`computePosition` with `offset`, `flip`, `shift`), WCAG 1.4.13 `120ms` hoverable grace timer, `Escape` dismissal, Safari `hint` fallback, ARIA deduplication (`shouldAttachDescribedBy`), and lazy `@oddbird/popover-polyfill` loading.
- **Required / permitted tooltips**:
  - **`PlatformLinks`**: Symmetric tooltips on EVERY link — `"Open on {platform}"` (`"在{platform}查看"`) for direct links and `"Search on {platform}"` (`"在{platform}搜索"`) for search fallbacks; never tooltip only one state in a paired link group.
  - **Active sort button**: Show concise direction only (`"Ascending"` / `"Descending"`, `"正序"` / `"倒序"`) on the active sort button — never `"Ascending — click to sort descending"`.
  - **Icon-only & state-changing controls**: Mobile Settings icon button (`"Settings"`), copy-port button (`"Copy port"` -> `"Copied"`).
  - **Overflow-only truncation**: Use `data-tooltip-overflow=""` so tooltips appear only when `el.scrollWidth > el.clientWidth`.
- **Strictly forbidden tooltips**:
  - **Filter badges (`SideBadge` & category pills)**: NEVER attach hover tooltips to side or category badges, NEVER display raw enrichment provenance strings (e.g. `"Modrinth: client=required, server=required"`) on hover, and NEVER show `"click to filter"` hints.
  - **`Unknown` side badge**: NEVER add a tooltip (and never display `"Side unverified"`).
  - **Self-explanatory labeled buttons**: Never duplicate visible labels on `Export Text`, `Export Markdown`, `Settings`, `Reset`, or category chips.
- **Toggletips**: Structured multi-line help (`#side-help` in `Sidebar`) uses declarative `popover="hint"` + `interestfor` + `popovertarget`, CSS Anchor Positioning (`@supports (position-area: block-end)`) with Floating UI fallback, `--interest-delay-start: 0.25s`, and `--interest-delay-end: 0.15s`.
- **Toasts**: Notification feedback uses Top Layer `[popover="manual"].app-toast` (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`), anchored at bottom-right `env(safe-area-inset-*)`, pausing its `2400ms` timer on hover/focus, with an explicit dismiss button and `success`/`error` icon states.

---

## 6. Copy & Terminology Discipline

- **Canonical domain terms**: Follow [GLOSSARY.md](GLOSSARY.md) (`Server`, `Hybrid Server`, `Mod`, `Plugin`, `Side Requirement`, `Enrichment`, `Published Catalog`, `Mod Override`).
- **Unknown terminology**: Always use `"Unknown"` (`"未知端侧"`), including `resolveSideRequirement` fallback (`detail: "Unknown"`), sidebar help copy (`"Side requirement is unknown."`), and legacy `translateSideDetail` mapping (`"Side unverified"` / `"待确认端侧"` -> `t(locale, "side.unknown")`).
- **Concise labels**: Avoid trailing hints or parenthetical qualifiers (`Settings`, `Follow system`, `Ascending`/`Descending`, concise search placeholders). Locale files must pass key and placeholder parity checks in `tests/i18n/index.test.ts`.

---

## 7. Motion, Touch Targets & Baseline Accessibility

- **Top Layer transitions**: `[popover].tooltip`, `[popover].toggletip` (`140ms ease-out`), and `[popover="manual"].app-toast` (`160ms ease-out`) animate opacity and subtle `translateY` using `@starting-style` and `transition-behavior: allow-discrete`.
- **Scroll-reactive `ServerHeader` condensation**: Switches cleanly using hysteresis (`scrollTop > 36 && maxScroll >= 96` to condense; `scrollTop < 12 || maxScroll < 64` to expand; resets on server switch) and animates container padding (`200ms ease-out`) plus metadata collapse via `grid-template-rows` and opacity — never transitions `font-size`.
- **Row hover & desktop link reveal (`ModRow`)**: Row background transitions on hover/focus-within (`150ms`); desktop `PlatformLinks` reveal (`opacity`, `150ms ease-out`, no horizontal movement) is gated strictly under `[@media(hover:hover)]:sm:` so touch devices always keep platform links visible.
- **Reduced motion**: Under `@media (prefers-reduced-motion: reduce)`, Top Layer transitions shorten to `60ms` opacity fades with no spatial displacement, and component transitions opt out via `motion-reduce:transition-none`.
- **Coarse-pointer touch targets**: Under `@media (pointer: coarse)`, `.touch-target` enforces `min-block-size: 2.75rem; min-inline-size: 2.75rem` (`44px`) and `.touch-target-compact` enforces `min-block-size: 2.25rem; min-inline-size: 2.25rem` (`36px`).
- **Baseline a11y**: Preserve semantic lists (`<ul>`/`<li>`), `aria-current`, `aria-pressed`, `aria-expanded`, `aria-controls`, `aria-hidden="true"` on decorative icons/SVGs, `alt=""` on icons paired with text labels, visible `2px` `:focus-visible` outline, and `Escape` dismissal for drawers and overlays.

---

## 8. Page Layouts & Extension Contract

- Alternative full-page layouts register in `src/ui/layouts/registry.ts` and switch in `SettingsModal`.
- PR #17 ships `default` (**Default List**). Subsequent PRs adding layouts or new global surfaces must document their layout-specific visual tokens, interactions, and exceptions as subsections here.

---

## 9. Command Palette & Cross-Server Filter View

See [SPEC-0004](docs/spec/SPEC-0004-command-palette-query-sections.md) for full query grammar and section completion semantics.

- **Triggers & keyboard shortcuts**: Opens via global `⌘K` / `Ctrl K` or the Sidebar trigger button placed above Settings; `/` focuses in-view search inside `FilterView`. All `<kbd>` shortcut badges hide under `@media (pointer: coarse)`.
- **Palette modal (`CommandPalette.svelte`)**: Uses `overscroll-contain`, `rem`-based type sizes, a `75ms` non-spatial row highlight (`.commandPaletteRow`), and opt-in panel/empty/hint entrance animations gated under `@media (prefers-reduced-motion: no-preference)` (`140ms`/`160ms` open, `100ms` close).
- **Inline query token highlighting**: Mirrors paint-only properties (`.queryToken`, `.queryToken0`–`.queryToken3`, `.queryTokenActive`) using `color-mix(in oklab, ...)` (`30%` resting fill, `55%` active/caret fill) so mirror glyphs keep exact input advance without shifting caret alignment.
- **`FilterQueryBar` & `FilterView`**: `FilterQueryBar.svelte` uses overflow-only tooltips (`data-tooltip-overflow=""`) and a `min-h-6 min-w-6` clear button; `FilterView.svelte` wraps search in `<search>` with conditional clear/`<kbd>` swap, reuses locked `Ascending`/`Descending` sort tooltips on the active sort button, and groups results into collapsible per-server sections (`aria-expanded`).
