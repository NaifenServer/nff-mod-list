---
version: alpha
name: NFF Mod Directory
description: Bilingual (en / zh-CN) Minecraft multi-server mod directory built on neutral/zinc OKLCH surfaces, native web-platform overlays, CJK-first typography, and high-density scannability.
---

# Design System

**Status:** Locked | **Related:** `@AGENTS.md`, `@GLOSSARY.md`, `@docs/spec/SPEC-0001-nff-mod-list.md`, `@docs/spec/SPEC-0010-command-palette-query-builder.md`, `@docs/spec/SPEC-0011-cjk-font-serving.md`, `@docs/adr/ADR-0011-self-hosted-cjk-font-serving.md`

## Overview

`nff-mod-list` prioritizes high-density directory scannability over decorative chrome. Mod names, versions, side requirements, categories, and platform links stay readable at a glance without hover-only discovery or explanatory filler.

- **Native web-platform primitives**: Prefer semantic HTML (`<aside>`, `<main>`, `<search>`, `<time>`, `<ul>`/`<li>`), `popover`, `interestfor`, `<dialog>`, `color-scheme`, and `@starting-style`, backed by lazy polyfills or JS positioning fallbacks where browser support varies.
- **Voice & bilingual copy**: Keep UI copy concise, utilitarian, and consistent with `@GLOSSARY.md` across `en` (base) and `zh-CN`. Always label unknown side requirements `"Unknown"` / `"未知端侧"`, format versions as `v{version}` (raw `{mod.version}` in dedicated version columns), counts in `tabular-nums`, and sync timestamps inside `<time datetime>`.

## Colors

Neutral zinc OKLCH surfaces (`@src/style.css`) carry the layout, reserving saturated hues strictly for semantic status, Hybrid Server splits, and external platforms.

- **Semantic accents**: Emerald signals `serverOnly`, amber signals `clientOptional`, and muted neutral signals `unknown`; active filter pills switch to solid fills (`bg-muted-foreground` + `text-background` for active `unknown`). Hybrid Server sections use sky for Mods and violet for Plugins.
- **External platforms**: Modrinth uses emerald, CurseForge uses orange, and MCMOD uses sky. Direct links use solid tinted borders; search-fallback links use dashed borders at `80%` opacity (`100%` on hover) with a zero-layout bottom-right magnifier badge so both states share identical sizing.
- **Query tokens & brand icons**: Command Palette query tokens use soft `color-mix(in oklab, ...)` fills (`30%` resting, `55%` active) and a paint-only destructive tint plus `1px` wavy underline for syntax errors. Loader and platform SVGs share a `24×24` box (`12`/`14`/`16px`), staying monochrome `currentColor` on standard surfaces.
- **Theme modes**: Support `light`, `dark`, and `auto` on `list` and `table` views; `minecraft` view is dark-mode-only, locking `.dark` and `<meta name="color-scheme" content="dark">` (plus `color-scheme: only dark` on its surfaces), disabling light/auto controls while active, preserving the saved theme preference for `list`/`table`. Resolve `.dark` and `<meta name="color-scheme">` before first paint to prevent FOUC.

```yaml
colors:
  primary: "oklch(0.21 0.006 285.885)"
  light:
    background: "oklch(1 0 0)"
    foreground: "oklch(0.141 0.005 285.823)"
    card: "oklch(1 0 0)"
    card-foreground: "oklch(0.141 0.005 285.823)"
    popover: "oklch(1 0 0)"
    popover-foreground: "oklch(0.141 0.005 285.823)"
    primary: "oklch(0.21 0.006 285.885)"
    primary-foreground: "oklch(0.985 0 0)"
    secondary: "oklch(0.967 0.001 286.375)"
    secondary-foreground: "oklch(0.21 0.006 285.885)"
    muted: "oklch(0.967 0.001 286.375)"
    muted-foreground: "oklch(0.552 0.016 285.938)"
    accent: "oklch(0.967 0.001 286.375)"
    accent-foreground: "oklch(0.21 0.006 285.885)"
    destructive: "oklch(0.577 0.245 27.325)"
    border: "oklch(0.92 0.004 286.32)"
    input: "oklch(0.92 0.004 286.32)"
    ring: "oklch(0.705 0.015 286.067)"
    server-only: "#047857"
    client-optional: "#92400e"
    hybrid-mod: "#0369a1"
    hybrid-plugin: "#6d28d9"
    platform-modrinth: "#059669"
    platform-curseforge: "#ea580c"
    platform-mcmod: "#0284c7"
  dark:
    background: "oklch(0.141 0.005 285.823)"
    foreground: "oklch(0.985 0 0)"
    card: "oklch(0.175 0.006 285.885)"
    card-foreground: "oklch(0.985 0 0)"
    popover: "oklch(0.175 0.006 285.885)"
    popover-foreground: "oklch(0.985 0 0)"
    primary: "oklch(0.92 0.004 286.32)"
    primary-foreground: "oklch(0.21 0.006 285.885)"
    secondary: "oklch(0.24 0.006 286.033)"
    secondary-foreground: "oklch(0.985 0 0)"
    muted: "oklch(0.24 0.006 286.033)"
    muted-foreground: "oklch(0.705 0.015 286.067)"
    accent: "oklch(0.24 0.006 286.033)"
    accent-foreground: "oklch(0.985 0 0)"
    destructive: "oklch(0.704 0.191 22.216)"
    border: "oklch(1 0 0 / 11%)"
    input: "oklch(1 0 0 / 15%)"
    ring: "oklch(0.552 0.016 285.938)"
    server-only: "#6ee7b7"
    client-optional: "#fcd34d"
    hybrid-mod: "#7dd3fc"
    hybrid-plugin: "#c4b5fd"
    platform-modrinth: "#34d399"
    platform-curseforge: "#fb923c"
    platform-mcmod: "#38bdf8"
```

## Typography

Render immediately with a CJK-first system sans stack (`Noto Sans CJK SC`, `PingFang SC`, `Hiragino Sans GB`, `Microsoft YaHei UI`, `Microsoft YaHei`, `Segoe UI`, `system-ui`, `sans-serif`, dropping `Helvetica`) and a CJK-safe system mono stack (`ui-monospace`, `SFMono-Regular`, `Menlo`, `Consolas`, `Noto Sans CJK SC`, `PingFang SC`, `Microsoft YaHei UI`, `monospace`), upgrading progressively via decoupled `.fonts-ready` (Tier 1 Latin/Mono) and `.cjk-fonts-ready` (Tier 2 CJK) to self-hosted clamped variable webfonts (`350..700`): unified `Noto Sans SC Latin` + `Noto Sans SC` (`一级字表` 3,500-char CJK subset, dropping `Inter`) and `JetBrains Mono` paired with reused `Noto Sans SC` for mono CJK.

- **CJK/ASCII spacing & scale**: Apply `text-autospace: normal` globally, `text-spacing-trim: trim-start` and `chws` on CJK/mixed scopes, `font-size-adjust: from-font` on sans body (`:root, body`), and `font-size-adjust: none` on `.font-mono` / `.mcChatInputBar` so `JetBrains Mono`'s x-height never distorts inline CJK glyphs. Scope Latin disambiguation OpenType features (`cv05`, `cv08`, `zero`) strictly to `.font-mono` / `.mcChatInputBar`, preserving `chws` alongside them on CJK/mixed mono scopes (`:lang(zh)`, `:lang(ja)`, `:lang(ko)`, `[data-script="cjk"]`, `[data-script="mixed"]`). Use `rem` units for all UI font sizes rather than sub-12px pixel overrides.
- **Optical adjustments**: Clamp variable font weights to `350..700` (light `400`/`500`/`600`, dark-mode optical thinning `365`/`470`/`560`, bold `700` with no `800` rules) via `--weight-body`, `--weight-medium`, and `--weight-heading` to reduce halation on dark surfaces (Minecraft View resets weights to `400`/`500`/`600`). Scope negative display tracking (`-0.025em`) strictly to pure Latin headings and use slight positive tracking (`0.015em`) on CJK/mixed headings. Restrict `text-box-trim: trim-both` optical centering on buttons strictly to single-line pure-Latin shadcn action buttons (`[data-slot="button"][data-script="latin"]`), leaving container buttons and CJK/mixed buttons neutral (`text-box-trim: none`).
- **Line wrapping, prose underlines & figures**: Balance headings (`text-wrap: balance`, plus `word-break: auto-phrase` for CJK/mixed), cap body descriptions at `70ch`, and allow wrapping inside `code` (`overflow-wrap: anywhere`). Render bilingual headings and descriptions through `<BilingualText>` for WCAG 3.1.2 `lang` tagging, `Intl.Segmenter` phrase boundaries with kinsoku punctuation attachment (`line-break: strict`), and Latin orphan guards. Keep CJK prose underlines uninterrupted below the em-box (`text-underline-position: under`) while pure-Latin and mixed prose links carve rounded descender gaps via 8× offscreen canvas ink-scanning (`data-underlined`); button and pill links stay excluded. Use `<RollingNumber>` (`tabular-nums` + right-aligned `1lh` rolling digit columns with `aria-hidden` visuals and `sr-only` announcements) for live counters. Use opt-in `.font-mono-trim` (`line-height: 1`, `text-box-trim: trim-both`, `text-box-edge: cap alphabetic`) strictly for guaranteed Latin/numeric versions, ports, badges, `<kbd>`, and counters; keep plain `.font-mono` with `tabular-nums` and no global `text-box-trim` (preventing CJK clipping in `ModIcon`, `FilterQueryBar`, and `PaletteResultRow`), and use untrimmed `.font-mono-multiline` (`line-height: 1.35`) for wrapping filenames and IDs.

```yaml
typography:
  headline-lg:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 1.125rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.015em
  headline-md:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.35
  body-md:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.43
  body-sm:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 1.4
  label-md:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.2
  label-sm:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 0.6875rem
    fontWeight: 500
    lineHeight: 1.2
  label-xs:
    fontFamily: "Noto Sans SC Latin, Noto Sans SC, Noto Sans CJK SC, PingFang SC, Hiragino Sans GB, Microsoft YaHei UI, Microsoft YaHei, Segoe UI, system-ui, sans-serif"
    fontSize: 0.625rem
    fontWeight: 500
    lineHeight: 1.2
  mono-inline:
    fontFamily: "JetBrains Mono, Noto Sans SC, ui-monospace, SFMono-Regular, Menlo, Consolas, Noto Sans CJK SC, PingFang SC, Microsoft YaHei UI, monospace"
    fontSize: 0.6875rem
    fontWeight: 400
    lineHeight: 1
    fontFeature: "tnum"
  mono-multiline:
    fontFamily: "JetBrains Mono, Noto Sans SC, ui-monospace, SFMono-Regular, Menlo, Consolas, Noto Sans CJK SC, PingFang SC, Microsoft YaHei UI, monospace"
    fontSize: 0.625rem
    fontWeight: 400
    lineHeight: 1.35
    fontFeature: "tnum"
```

## Layout

Desktop viewports use a viewport-locked split frame (`100dvh`, `overflow-hidden`) centered inside a framed `max-w-[90rem]` stage on wide screens (`> 90rem`), pairing a `17rem` left sidebar (`container: sidebar-host / size`) with a scrollable virtualized main list (`list-main` container query). Sidebar scrolling adapts deliberately by viewport: on tall desktop viewports (`>= 45rem` sidebar height) the sidebar locks to viewport height (`overflow: clip`) while `Servers`, `Side`, and `Categories` scroll independently with thin scrollbars and sticky radial-gradient scrollability shadow hints (`scroll-state` container queries with scroll-driven animation fallback), and the footer stacks labeled rows (`Command Palette` with `<kbd>` shortcut over `Settings`); on short desktop viewports (`< 45rem`) and inside the mobile drawer, the entire sidebar scrolls as a single container (`overflow-y: auto`) with no cramped inner section scrollbars, and the footer keeps both icon and label visible, laying `Settings` (closest to bottom-left) beside `Command Palette` when horizontal space fits and stacking `Command Palette` over `Settings` otherwise. Short `list-main` viewports (`block-size < 42rem` / `< 36rem` / `< 32rem`) tighten vertical padding and condense `ServerHeader` without transitioning `font-size`. Mobile viewports (`< 64rem`) collapse the sidebar into a safe-area-padded top bar (drawer toggle with active filter count badge, Command Palette, and Settings triggers) that opens a full-height left slide-in overlay drawer (`w-[min(20rem,84vw)]`, `180ms` slide-in animation respecting reduced motion, backdrop scrim, close button, and `Escape` dismiss), collapse the List View search input into a flexible icon+placeholder button so search, Hybrid jumps, and sort controls share one row, and condense `ServerHeader` on scroll into a single horizontal line (truncated title, compact loader icon and MC version badges hidden only below `20.5rem`/`18rem` extreme widths, port copy button without label text, and square icon-only `ExportMenu` buttons).

- **Full-page views**: Alternative page views (`list` default, `table` data grid, `minecraft` vanilla Minecraft split-pane browser) register in `@src/ui/shared/settingsCatalog.ts` and switch from Settings. Data Table View allocates column widths with a left-to-right content-priority waterfall (`src/ui/views/table/columnSizing.ts`) so truncated columns expand to show full content before short columns gain whitespace, scaling visible category pills with allocated width while keeping `icon` and `links` fixed. On narrow viewports (`<= 51.25rem`), Data Table View (and its Filter View) keeps a single-row safe-area-padded header (`flex-nowrap`) that moves `Command Palette` and `Settings` icon buttons to the top-right (hiding the duplicate bottom-left `TableStatusBar` controls), folds Export and Visible Columns (plus Port copy below `40rem`) into a single `[⋮]` overflow menu beside them with a primary dot when columns are hidden, and hides the app title below `40rem` so the active server or Filter View title stays readable. Minecraft View caps `.mc-shell` seamlessly at `max-width: 90rem` (`margin-inline: auto`, adding side borders only past `90rem` with zero sudden shrink/padding jump) over the dark dirt backdrop. On narrow viewports (`inline-size <= 51.25rem` / `<= 820px`), Minecraft View keeps the mod rail visible (right-aligned `.mc-rail-count`, top `Command Palette` left / `Settings` right icon buttons) and opens mod details as a `67dvh` bottom sheet sliding up over a scrim (`200ms` animation respecting reduced motion, chunky stone `Back` bar, and `Prev`/`Next` stepper controls). On short landscape viewports (`block-size <= 36rem` and `inline-size > 51.25rem`), Minecraft View uses a compact `42% / 58%` Game-HUD split that moves `Command Palette` and `Settings` icon buttons into the top rail row (hiding the 2-row rail footer while keeping Server Select, Search, Filter, and Sort intact), aligns bottom-flush sliding tabs beside a compact detail header, and moves platform links inside the Overview tab. Each View hosts its own native Filter View when `activeMode === "filter"`: List View renders collapsible per-server cards beside the Sidebar, Data Table View renders the shared Filter Query bar as its Formula Bar with a sticky `Server` column inside its spreadsheet chrome and a raised, rounded-top Filter sheet tab beside server filter chips, and Minecraft View renders the shared Filter Query logic in an obsidian Minecraft command bar with its clear filter view button as row 1, creative-style beveled server filter tabs as row 2, a dark rail with search plus Minecraft Filter and Sort icon buttons and no active filter/sort chip row, and a settings/Command Palette footer matching the normal Minecraft rail beside its detail pane. In all three views, Filter View server selectors show only servers eligible under the applied query, reflect selection back into `FilterQueryBar` as `AND Server:"..."`, and visually distinguish server-filter toggles from normal server switching (nested dashed primary rail in List Sidebar, dashed toggle chips beside the raised Filter View sheet tab in Data Table View, and creative server-filter tabs in Minecraft View).
- **Touch targets**: Under `@media (pointer: coarse)`, enforce `44px` (`2.75rem`) minimum touch targets on primary controls and `36px` (`2.25rem`) on compact controls, hide `<kbd>` shortcut badges, and hide the desktop-only companion overlay.

```yaml
spacing:
  xs: 0.25rem
  sm: 0.5rem
  md: 1rem
  lg: 1.5rem
  sidebar-width: 17rem
  header-condensed-y: 0.625rem
  header-expanded-y: 1rem
  touch-target: 2.75rem
  touch-target-compact: 2.25rem
```

## Elevation & Depth

Hierarchy relies on tonal surface shifts, crisp `1px` `--border` strokes, and layered elevation shadows derived from a single shared virtual light source (`--light-x: 0.2`, `--light-y: 1`, `--shadow-color`, `--shadow-strength`, mapped to Tailwind `--shadow-2xs` through `--shadow-2xl`) so cards, popovers, and dialogs share consistent lighting in both light and dark modes.

- **Surfaces & sticky headers**: Separate `--card` containers from `--background` with `1px` borders and `shadow-xs`. Sticky Hybrid group headers (`z-10`) use translucent tinted fills with `backdrop-blur`.
- **Overlays & stacking**: Modals (`CommandPalette`, `SettingsModal`) sit at `z-50` over a dimmed blurred scrim; Settings Preview mode docks non-modally at `bottom-0 z-50` below the framed live viewport. To prevent jitter as hints or suggestions change, `CommandPalette` in `list`/`table` views freezes top, left, and right via layout centering (`translate: none`) so only the bottom edge moves, while `minecraft` view freezes bottom, left, and right so only the suggestion panel top edge moves; both keep the input count badge height aligned to a single text line, reserve `scrollbar-gutter: stable` on `#command-palette-listbox`, and keep the key-hint footer strictly single-line with container-queried trailing syntax hints. The optional desktop companion sits at `z-30` below dialogs and Top Layer popovers. Top Layer tooltips, toggletips, and bottom-right toasts use `--popover`, `1px` `--border`, and soft elevation shadows.

## Shapes

A `10px` (`0.625rem`) base radius drives the scale: `4px` for checkboxes and `<kbd>`, `6px`–`10px` for controls and inputs, `12px` for cards and dialogs, `full` for badges and pills, and `3px` for query token highlights. Direct links and active states use solid borders; search fallbacks and inactive cross-server filters use dashed borders.

```yaml
rounded:
  token: 3px
  xs: 0.25rem
  sm: 0.375rem
  md: 0.5rem
  lg: 0.625rem
  xl: 0.75rem
  full: 9999px
```

## Motion

Motion stays brief (`75ms`–`200ms`) and compositor-friendly: animate opacity, transforms, and grid-row collapses rather than `font-size` or row `height`. As the sole exception, `<RollingNumber>` digit tracks use a `550ms` odometer slide (snapping immediately under reduced motion).

- **Micro-interactions**: Top Layer tooltips, toggletips, and toasts enter with subtle opacity and `2px`–`4px` vertical transitions via `@starting-style`. Scroll-reactive header condensation uses hysteresis so rapid scroll jitter never flickers. Description swaps and post-load locale switches fade over `150ms ease-out`.
- **Interactive progressive-enhancement defaults**: A single lazy-loaded damped spring scheduler (`src/ui/defaults/`) drives a traveling concentric `:focus-visible` ring (preserving square `#ffff55` styling in Minecraft View), mixed-script selection highlights normalized across Latin/CJK font metrics, and an IME-safe mirrored-div gliding caret (hiding and restoring native `caret-color: auto` during CJK composition). The selection overlay mounts inside positioned scroll containers for compositor-locked scrolling and overflow clipping (falling back to fixed viewport plus ancestor-overflow clipping for cross-container selections), snaps directly during active pointer drags, and stays normal-blended with translucent fills (no `mix-blend-mode`) so sticky `backdrop-blur` dividers keep their glass effect during text selection. The traveling focus ring and gliding caret track active ancestor CSS animations and transitions so dialogs and docks stay aligned on first open. Native cursors are always preserved, and native focus outlines, selections, and carets remain intact before JavaScript loads, in forced-colors mode, and after teardown.
- **Reduced motion**: Under `@media (prefers-reduced-motion: reduce)` or `:root[data-motion="reduce"]`, shorten Top Layer popovers to `60ms` opacity-only fades, skip dialog/palette keyframes and Web Animations, snap rolling digits and all spring targets immediately, collapse remaining durations to `0ms`, and rest the companion statically in `idle`.

```yaml
motion:
  state-change:
    duration: 150ms
    delay: 0ms
    timingFunction: ease-out
  palette-row:
    duration: 75ms
    delay: 0ms
    timingFunction: ease-out
  popover-enter:
    duration: 140ms
    delay: 0ms
    timingFunction: ease-out
  toast-enter:
    duration: 160ms
    delay: 0ms
    timingFunction: ease-out
  header-condense:
    duration: 200ms
    delay: 0ms
    timingFunction: ease-out
  palette-open:
    duration: 160ms
    delay: 0ms
    timingFunction: "cubic-bezier(0.16, 1, 0.3, 1)"
  palette-close:
    duration: 100ms
    delay: 0ms
    timingFunction: ease-in
  reduced-motion-fade:
    duration: 60ms
    delay: 0ms
    timingFunction: ease-out
```

## Components

Shared UI primitives live under `@src/ui/shadcn/` (vendored shadcn-svelte buttons, badges, inputs, checkboxes, separators, dialogs, selects, switches) and `@src/ui/components/`.

- **Shared expandable icon actions**: `ExpandableIconGroup` and `ExpandableIconButton` (`@src/ui/components/`) render compact icon-only controls side by side that expand their labels smoothly on hover or `:focus-visible` (touch-guarded, `140ms` leave grace) for Data Table View's desktop `TableHeaderActions` (`TableHeader` / `DataTableFilterView`), which keep port copy, Export Text, Export Markdown, and Columns on one non-wrapping row whenever the viewport exceeds `51.25rem`, and `TableStatusBar`. On narrow viewports (`<= 51.25rem`), `TableHeaderActions` replaces desktop Export and Columns controls with a single `[⋮]` overflow popover menu beside top-right `Command Palette` and `Settings` icon buttons using the `Settings` gear icon shared across all three views. List View's Sidebar footer always keeps icon and label text visible on both `Command Palette` and `Settings`: tall desktop sidebars stack them with `<kbd>` shortcuts on fine pointers; short desktop sidebars and the mobile drawer place `Settings` (bottom-left) beside `Command Palette` when measured widths fit, stacking `Command Palette` above `Settings` when narrow.
- **Buttons & inputs**: Use the token variants below for primary, secondary, outline, and destructive actions. `ExportMenu` collapses early to square icon-only buttons (`aria-label` preserved) when `list-main` drops below `52rem` (or viewport `<= 56rem`). Search inputs sit inside `<search>` landmarks with a conditional clear button and `/` `<kbd>` hint; on narrow List View (`< 40rem`), the search bar collapses into a flexible icon+placeholder button on the same row as the Hybrid jump and sort controls, expanding to a full-width input on click, `/`, or non-empty query.
- **Settings appearance cards**: Theme and View option cards in `AppearanceSettingsSection` stay three across (`grid-cols-3`) at every viewport, including narrow mobile, with compact card padding and wrapping labels/descriptions instead of stacking one per row.
- **Badges & rows**: `SideBadge` and category pills share `leading-[1.35]` to prevent descender clipping and highlight borders on hover. List View `ModRow` keeps `PlatformLinks` on the right side across all widths, stacking compact icon-only buttons vertically on narrow viewports (`< 40rem`) and laying labeled buttons horizontally at `>= 40rem`. Desktop `ModRow` reveals `PlatformLinks` on hover or `:has(:focus-visible)` strictly inside `@media (hover: hover)`; touch devices always keep links visible. Hybrid Plugin rows omit `SideBadge`.
- **Tooltips, toggletips & toasts**: Delegated tooltips use Top Layer `popover="hint"` with Floating UI positioning, WCAG 1.4.13 `120ms` hover grace, and `Escape` dismissal. Structured multi-line help uses `popover="hint"` + `interestfor` + `popovertarget`. Toasts use `[popover="manual"]` (`role="status"`, `aria-live="polite"`) anchored at bottom-right safe areas, pausing their `2400ms` timer on hover or focus with an explicit dismiss control.
- **Text selectability**: Keep user content selectable (`select-text` / default) — mod primary and secondary names, versions, descriptions, filenames, server titles, export previews, help toggletips, toast message text, and error messages. Restrict `user-select: none` to UI chrome — sidebars, toolbars, buttons, badges, pills, tabs, sticky dividers, table headers, status bars, icons, counters, `<kbd>` hints, and hover tooltips. Guard interactive click handlers (`ModDescription` lock toggle, `DataTableView` row expand/collapse) when text is selected, and exclude non-selectable subtrees from the spring selection overlay so drags across mixed siblings never highlight chrome.
- **Accessibility baseline**: Preserve semantic lists (`<ul>`/`<li>`), `aria-current`, `aria-pressed`, `aria-expanded`, `aria-controls`, `aria-hidden="true"` on decorative SVGs, `alt=""` on icons paired with text labels, visible `2px` `:focus-visible` outlines (`outline-offset: 2px`), and `Escape` dismissal for all drawers and overlays.

```yaml
components:
  button-primary:
    backgroundColor: "{colors.light.primary}"
    textColor: "{colors.light.primary-foreground}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-primary-dark:
    backgroundColor: "{colors.dark.primary}"
    textColor: "{colors.dark.primary-foreground}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-secondary:
    backgroundColor: "{colors.light.secondary}"
    textColor: "{colors.light.secondary-foreground}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-secondary-dark:
    backgroundColor: "{colors.dark.secondary}"
    textColor: "{colors.dark.secondary-foreground}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-outline:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-outline-hover:
    backgroundColor: "{colors.light.accent}"
    textColor: "{colors.light.accent-foreground}"
  button-outline-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.foreground}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-outline-dark-hover:
    backgroundColor: "{colors.dark.accent}"
    textColor: "{colors.dark.accent-foreground}"
  button-destructive:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.destructive}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  button-destructive-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.destructive}"
    typography: "{typography.label-md}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  card-surface:
    backgroundColor: "{colors.light.card}"
    textColor: "{colors.light.card-foreground}"
    rounded: "{rounded.xl}"
    padding: 1rem
  card-surface-dark:
    backgroundColor: "{colors.dark.card}"
    textColor: "{colors.dark.card-foreground}"
    rounded: "{rounded.xl}"
    padding: 1rem
  popover-surface:
    backgroundColor: "{colors.light.popover}"
    textColor: "{colors.light.popover-foreground}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 0.375rem
  popover-surface-dark:
    backgroundColor: "{colors.dark.popover}"
    textColor: "{colors.dark.popover-foreground}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 0.375rem
  mod-row-hover:
    backgroundColor: "{colors.light.muted}"
    textColor: "{colors.light.foreground}"
    padding: 1rem
  mod-row-dark-hover:
    backgroundColor: "{colors.dark.muted}"
    textColor: "{colors.dark.muted-foreground}"
    padding: 1rem
  input-field:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.foreground}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  input-field-placeholder:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.muted-foreground}"
  input-field-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.foreground}"
    typography: "{typography.body-sm}"
    rounded: "{rounded.md}"
    padding: 0.5rem
  input-border:
    backgroundColor: "{colors.light.input}"
    height: 1px
  input-border-dark:
    backgroundColor: "{colors.dark.input}"
    height: 1px
  separator:
    backgroundColor: "{colors.light.border}"
    height: 1px
  separator-dark:
    backgroundColor: "{colors.dark.border}"
    height: 1px
  focus-ring:
    backgroundColor: "{colors.light.ring}"
    textColor: "{colors.light.foreground}"
  focus-ring-dark:
    backgroundColor: "{colors.dark.ring}"
    textColor: "{colors.dark.foreground}"
  badge-server-only:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.server-only}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  badge-server-only-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.server-only}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  badge-client-optional:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.client-optional}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  badge-client-optional-dark:
    backgroundColor: "{colors.dark.background}"
    textColor: "{colors.dark.client-optional}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  badge-unknown:
    backgroundColor: "{colors.light.background}"
    textColor: "{colors.light.muted-foreground}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  badge-unknown-dark:
    backgroundColor: "{colors.dark.muted}"
    textColor: "{colors.dark.muted-foreground}"
    typography: "{typography.label-sm}"
    rounded: "{rounded.full}"
  hybrid-mod-header:
    backgroundColor: "{colors.light.card}"
    textColor: "{colors.light.hybrid-mod}"
    typography: "{typography.label-sm}"
  hybrid-mod-header-dark:
    backgroundColor: "{colors.dark.card}"
    textColor: "{colors.dark.hybrid-mod}"
    typography: "{typography.label-sm}"
  hybrid-plugin-header:
    backgroundColor: "{colors.light.card}"
    textColor: "{colors.light.hybrid-plugin}"
    typography: "{typography.label-sm}"
  hybrid-plugin-header-dark:
    backgroundColor: "{colors.dark.card}"
    textColor: "{colors.dark.hybrid-plugin}"
    typography: "{typography.label-sm}"
  platform-link-modrinth-hover:
    textColor: "{colors.light.platform-modrinth}"
  platform-link-modrinth-dark-hover:
    textColor: "{colors.dark.platform-modrinth}"
  platform-link-curseforge-hover:
    textColor: "{colors.light.platform-curseforge}"
  platform-link-curseforge-dark-hover:
    textColor: "{colors.dark.platform-curseforge}"
  platform-link-mcmod-hover:
    textColor: "{colors.light.platform-mcmod}"
  platform-link-mcmod-dark-hover:
    textColor: "{colors.dark.platform-mcmod}"
```

## Do's and Don'ts

- Do update `DESIGN.md` in the same PR whenever adding UI surfaces, tokens, or page views.
- Do apply symmetric tooltips across every link in `PlatformLinks` (`"Open on {platform}"` / `"在{platform}打开"` for direct links, `"Search on {platform}"` / `"在{platform}搜索"` for fallbacks) — never tooltip only one state.
- Do show direction-only tooltips (`"Ascending"` / `"Descending"`, `"正序"` / `"倒序"`) on the active sort button — never `"Ascending — click to sort descending"`.
- Do use `data-tooltip-overflow=""` for truncation-only tooltips, `rem` units for UI font sizes, and `44px` / `36px` touch targets under `@media (pointer: coarse)`.
- Do honor `prefers-reduced-motion` across all popovers, transitions, Web Animations, and the companion overlay.
- Don't attach hover tooltips to `SideBadge`, category pills, `Unknown` badges, companion action buttons, or self-explanatory labeled buttons (`Export Text`, `Export Markdown`, `Settings`, `Reset`).
- Don't display raw enrichment provenance strings, `"click to filter"` hints, `"Side unverified"`, or `机器翻译` badges/tooltips anywhere in the UI.
- Don't append inline theme badges or status pills inside the Sidebar footer Settings button, or append `(Dark)` / `(Light)` to `Follow system` / `跟随系统`.
- Don't transition `font-size` during header condensation, animate `height` on expandable table detail rows, or add layout-affecting CSS properties (`padding`, `border`, `margin`, `letter-spacing`) to `.queryToken` mirror spans.
- Don't gate `PlatformLinks` visibility behind hover on touch devices (keep hover reveal strictly inside `@media (hover: hover)`).
- Don't apply `mix-blend-mode` to `[data-selection-overlay]`; keep selection highlights normal-blended with translucent fills so sticky `backdrop-blur` Hybrid headers retain their glass effect during text selection.
