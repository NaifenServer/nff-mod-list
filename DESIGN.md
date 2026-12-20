---
version: alpha
name: NFF Mod Directory
description: Bilingual (en / zh-CN) Minecraft multi-server mod directory built on neutral/zinc OKLCH surfaces, native web-platform overlays, CJK-first typography, and high-density scannability.
---

# NFF Mod Directory — Design System

**Status:** Locked | **Related:** `@AGENTS.md`, `@GLOSSARY.md`, `@docs/spec/SPEC-0001-nff-mod-list.md`, `@docs/spec/SPEC-0004-command-palette-query-sections.md`

## Overview

This document is the single source of truth for visual tokens, interaction patterns, tooltip/toggletip/toast rules, copy conventions, and baseline accessibility in `nff-mod-list`. Feature PRs that introduce new UI surfaces or page views must extend `DESIGN.md` in the same PR.

- **Directory-first clarity**: Keep mod names, versions, side requirements, categories, and platform actions scannable without hover-only mystery meat or redundant instructional prose.
- **Native web-platform primitives**: Prefer semantic HTML (`<aside>`, `<main>`, `<search>`, `<time>`, `<ul>`/`<li>`), `popover`, `interestfor`, `<dialog>`, `color-scheme`, and `@starting-style`, backed by lazy polyfills or JS fallbacks (`@oddbird/popover-polyfill`, `interestfor`, Floating UI) where browser support varies.
- **Bilingual parity**: English (`en`) is the base copy language with Simplified Chinese (`zh-CN`) localization; both locales use canonical `@GLOSSARY.md` terminology and maintain exact key and placeholder parity.

## Colors

The neutral surface system uses Tailwind CSS v4 zinc OKLCH tokens defined in `@src/style.css` (`--background`, `--foreground`, `--card`, `--popover`, `--primary`, `--secondary`, `--muted`, `--accent`, `--destructive`, `--border`, `--input`, `--ring`), paired with semantic accents for side requirements, Hybrid Server loader splits, external platform actions, and Command Palette query tokens.

- **Semantic accents**: Side badges (`@src/ui/shadcn/badge/variants.ts`) use emerald for `serverOnly`, amber for `clientOptional`, and muted neutral for `unknown`, sharing `leading-[1.35]` (prevents descender clipping) with variant-matched border hover highlights (neutral variants use `hover:border-ring`, while colorful semantic badges highlight with matching `emerald`, `amber`, `sky`, or `violet` borders); active/selected clickable `SideBadge` filters switch to solid fills (`serverOnlyActive`, `clientOptionalActive`, and `unknownActive` for `unknown`, which uses the solid `bg-muted-foreground` neutral fill with `text-background` so it stays visibly filled yet less prominent than the selected category and emerald/amber active fills) matching selected category pills; Hybrid Server sections and badges (`@src/ui/components/HybridModList.svelte`, `@src/ui/components/Sidebar.svelte`, `@src/ui/components/FilterView.svelte`) use `sky-*` for Mods and `violet-*` for Plugins; Platform actions (`@src/ui/components/PlatformLinks.svelte`) use emerald for Modrinth, orange for CurseForge, and sky for MCMOD (direct links use tinted solid borders, while search-fallback links use dashed borders at `opacity-80`, full on hover, with a zero-layout bottom-right corner magnifier badge so direct and search buttons share identical per-platform sizing in both default and `compact` icon-only modes); Command Palette query tokens (`.queryToken0`–`.queryToken3`) paint `color-mix(in oklab, ...)` at `30%` resting fill and `55%` active/caret fill over `--popover`.
- **Brand icons (`@src/ui/components/LoaderIcon.svelte`, `@src/ui/components/PlatformIcon.svelte`, registry `@src/ui/shared/brandIcons.ts`)**: Loader and platform glyphs share a normalized `24×24` box rendered through `xs`/`sm`/`md` (`12`/`14`/`16px`) tokens. Loader glyphs stay monochrome with `currentColor` tinted by surrounding badge/text color; platform glyphs default to monochrome `currentColor` on standard surfaces and switch to brand color only in colorful contexts such as the pixel mod book.
- **Theme modes (`light`, `dark`, `auto`)**: `auto` is always labeled `Follow system` / `跟随系统` without appending `(Dark)` or `(Light)`.
- **FOUC-free dark mode & OS sync**: `<meta name="color-scheme" content="light dark">` and a blocking pre-paint script in `@index.html` resolve initial `.dark` class and `meta[name="color-scheme"]` content before first paint; `@src/style.css` maps `color-scheme` via `:has(> head > meta[name="color-scheme"])` and `@media (prefers-color-scheme: dark)` fallback; `@src/state/catalog.svelte.ts` keeps `matchMedia` and cross-tab `storage` listeners synchronized.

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

- **Progressive font loading (`@src/ui/shared/fonts.ts`)**: Render immediately with native CJK-first `--font-sans-stack` (`"PingFang SC"`, `"Hiragino Sans GB"`, `"Helvetica"`, `"Noto Sans CJK SC"`, `"Microsoft YaHei UI"`, `"Microsoft YaHei"`, `system-ui`, `-apple-system`, `sans-serif`) and `--font-mono-stack`, upgrading to remote `Inter` and `JetBrains Mono` via `.fonts-ready` to prevent scroll/render flicker.
- **Universal CJK/ASCII spacing**: Unlayered `:root, *, *::before, *::after` in `@src/style.css` applies `text-autospace: normal` and `text-spacing-trim: space-all`.
- **Numeric & code trim**: `.font-mono` applies `font-variant-numeric: tabular-nums`, `line-height: 1`, `text-box-trim: trim-both`, and `text-box-edge: cap alphabetic` for single-line counters, versions, and ports; `.font-mono-multiline` resets `line-height: 1.35` and `text-box-trim: none` for wrapping filenames and IDs.
- **Wrapping & measure**: Headings (`h1`–`h3`) use `text-wrap: balance`, body paragraphs use `text-wrap: pretty`, descriptions cap line length at `max-w-[70ch]`, `code` uses `overflow-wrap: anywhere`, and UI font sizes use `rem` units rather than hard-coded sub-12px pixel overrides.

```yaml
typography:
  headline-lg:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 1.125rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.015em
  headline-md:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 1rem
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: -0.015em
  headline-sm:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 600
    lineHeight: 1.35
  body-md:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 0.875rem
    fontWeight: 400
    lineHeight: 1.43
  body-sm:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 0.75rem
    fontWeight: 400
    lineHeight: 1.4
  label-md:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 0.75rem
    fontWeight: 500
    lineHeight: 1.2
  label-sm:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 0.6875rem
    fontWeight: 500
    lineHeight: 1.2
  label-xs:
    fontFamily: "Inter, PingFang SC, Hiragino Sans GB, Noto Sans CJK SC, Microsoft YaHei UI, system-ui, sans-serif"
    fontSize: 0.625rem
    fontWeight: 500
    lineHeight: 1.2
  mono-inline:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 0.6875rem
    fontWeight: 400
    lineHeight: 1
    fontFeature: "tnum"
  mono-multiline:
    fontFamily: "JetBrains Mono, ui-monospace, SFMono-Regular, Menlo, monospace"
    fontSize: 0.625rem
    fontWeight: 400
    lineHeight: 1.35
    fontFeature: "tnum"
```

## Layout

The application renders inside a viewport-locked `h-dvh overflow-hidden` frame (`flex-col lg:flex-row`) with a persistent left `Sidebar` (`lg:w-68` / `17rem`) and a scrollable virtualized main list (`@src/ui/components/ModVirtualList.svelte` or `@src/ui/components/HybridModList.svelte`). Mobile viewports render a compact top bar with `env(safe-area-inset-top)` padding and an expandable drawer (`max-h-[55vh]`, `aria-expanded`, `aria-controls`, `Escape` dismiss).

Under `@media (pointer: coarse)`, `.touch-target` enforces `min-block-size: 2.75rem; min-inline-size: 2.75rem` (`44px`) and `.touch-target-compact` enforces `min-block-size: 2.25rem; min-inline-size: 2.25rem` (`36px`).

### Page Views & Extension Contract

Alternative full-page views register in `@src/ui/views/registry.ts` and switch in `@src/ui/components/SettingsModal.svelte`. `list` (**List View**, the default server/filter shell), `table` (**Data Table View**, the full-page spreadsheet shell), and `pixel` (**Pixel Inventory View**) ship as selectable page views in `PAGE_VIEWS`. Subsequent PRs adding views or new global surfaces must document their view-specific visual tokens, interactions, and exceptions here.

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

### `table` — Data Table View (`src/ui/views/table/`)

- **Chrome**: Viewport-locked shell with top `TableHeader` workbook header (text-only app title without icon, active server name, neutral `secondary` loader badges matching List View and `MC <version>` badge, always-reachable copy-port `Copy` -> `Check` feedback with `Port:` label hidden below `sm`, hover-expand `ExpandableIconButton` exports wrapped in `ExpandableIconGroup` so sibling buttons stay expanded while the pointer moves across the group, and a native `popover="manual"` Floating UI `Columns` visibility menu using `role="menuitemcheckbox"`/`aria-checked`/`aria-haspopup="menu"`/`aria-controls` with open and `Escape` focus management; no header active filter chips), `<main>` landmark wrapping the `flex-wrap` search/filter toolbar (List View search bar styling with `/` shortcut hint, mobile-visible Hybrid `Mods` / `Plugins` jump buttons respecting `motionMode` and `prefers-reduced-motion`, and `Reset all filters` gated strictly to `store.hasActiveFilters`) and sticky-header scrollable grid (`border-separate border-spacing-0`, `role="region"`, `aria-label`, `tabindex="0"`, `scope="col"`, active `aria-sort` header highlight with `"Ascending"` / `"Descending"` direction tooltip and hover affordance animation, full-bleed integrated header filter triggers with `aria-haspopup="dialog"`/`aria-expanded`/`aria-controls`), sticky Hybrid Server section dividers (`TableHybridGroupRow` inside separate `tbody` groups with measured `theadHeight` offset reusing exact `HybridModList` translucent glass `sky-*`/`violet-*` styling), bottom `TableSheetTabs` (`<nav><ul><li>` with `aria-current="page"`, server name + rounded pill with loader icon(s) and MC version, no trailing counts or top accent bar, plus a leading Filter View re-entry tab with clear button when `store.paletteQuery` is active), and bottom `TableStatusBar` (bottom-left hover-expand `Settings` then `Command Palette` buttons inside `ExpandableIconGroup`; bottom-right `tabular-nums` sans-serif pluralized showing count via `tp()` and mobile-visible `<time datetime>` sync timestamp).
- **Columns & cells**: Locale-aware TanStack Table columns (`icon`, `name`, `secondaryName`, `version`, `side`, `categories`, `filename`, `links`) in `columns.ts` with widened defaults (`min-w-[1040px]`, `side: 176px`, `categories: 224px`, `links: 124px`); `icon` header stays visually blank with `sr-only` text while `ModIcon` (`size="sm"`) uses `alt=""`; `name` and `secondaryName` follow `getModDisplayNames(mod, locale)` with uniform primary `font-medium text-foreground` styling; `secondaryName` and `categories` sort empty values last on both ascending and descending directions (`sortUndefined: "last"`); the dedicated `Version` column renders raw `{mod.version}` while `TableDetailRow` renders `v{version}`; truncated cells use `data-tooltip-overflow=""`; Hybrid Plugin rows omit redundant `SideBadge` (rendering `—` in the `side` cell); `SideBadge` and `TableCategoryPills` stay clickable filter controls inheriting unified `badgeVariants` (`leading-[1.35]`, `hover:border-ring`, solid active fills for `server`/`client` and solid neutral `unknownActive` for selected `unknown`) with no hover tooltips; overflow `+N` / `−` category buttons carry localized `aria-label` values and expand all row categories inline without opening `TableDetailRow`; platform links reuse `PlatformLinks` in `compact` mode (equal-size icon squares with bottom-right corner magnifier badge for search fallbacks) with symmetric `"Open on {platform}"` / `"Search on {platform}"` (`"在{platform}打开"` / `"在{platform}搜索"`) tooltips and matching `aria-label`; missing zh-CN badge follows `showMissingZhBadge` in `zh-CN`.
- **Mod Display settings integration**: All 11 `Mod Display` `UserSettings` apply in Data Table View and `TableDetailRow`: `showModIcons`, `showSecondaryName`, `showVersion`, `showSideBadges`, `showCategories`, `showFilenames`, and `platformLinksVisibility !== "hidden"` drive column visibility defaults (per-session `Columns` menu overrides clear automatically when their backing setting changes), `platformLinksVisibility === "hidden"` hides the `links` column and detail-row links while both `"hover"` and `"always"` keep compact-row platform links always visible on every row, `listDensity` adjusts row heights and cell padding, `descriptionLines` controls `TableDetailRow` description visibility/clamping, and `showMissingZhBadge` / `showSearchFallbacks` control badge and fallback link rendering. Sorting via Command Palette clears any active local column sort, and exports pass the currently displayed sorted row order.
- **Expandable detail row (`TableDetailRow`)**: Clicking a row (ignoring active text selections so filenames/descriptions stay copyable) replaces the compact row in-place with a compositor-only CSS expand reveal (`opacity` + `translateY` content glide, `scaleY` primary left accent bar unfold, and chevron pivot), zero-delay collapse with compact-row chevron pivot and background tint settle, and keyboard focus preservation across the swap via `data-row-toggle` (honoring `data-motion` and `prefers-reduced-motion`; never animates row `height`), showing the collapse chevron (`aria-expanded="true"`), optional `ModIcon`, primary and secondary names, optional missing zh-CN badge, optional `v{version}`, optional clickable `SideBadge` (omitted for Hybrid Plugin rows), optional description (`max-w-[70ch]`), optional clickable `TableCategoryPills`, optional full `filename` (`font-mono-multiline`), and optional reused `PlatformLinks` with symmetric tooltips and `aria-label` — omitting raw `sideDetail`, `Mod ID`, and `Loader` metadata.
- **Column filter popovers (`TableHeaderFilterPopover`)**: Header filter controls open Top Layer `popover="manual"` dialogs matched to their column header's inner width and aligned to the trigger's right edge (`placement: "bottom-end"`) via Floating UI `autoUpdate`, with `role="checkbox"`/`aria-checked` option rows, 0-count dimming (`opacity-45`) for side options, initial focus inside the popover, `Escape` dismissal restoring trigger focus, outside-click dismissal, localized multi-select clear count (`table.clearSelected`), and category search when more than 8 options.
- **Touch targets & `ExpandableIconButton`**: Interactive controls across `TableHeader`, `DataTableView`, `TableDetailRow`, `TableHeaderFilterPopover`, `TableSheetTabs`, and `ExpandableIconButton` apply `.touch-target-compact` under `@media (pointer: coarse)`. `ExpandableIconButton` expands labels on desktop hover/focus-visible while ignoring `pointerType === "touch"` and keeping `aria-label` on the button.

### `pixel` — Pixel Inventory View (`src/ui/views/pixel/`)

- **Visual system, frame & font**: Minecraft-inspired stone/dirt GUI surfaces (`#1f160f` dirt backdrop, `mc-gui-panel`, `mc-btn-stone`, `mc-creative-tab`, `mc-chest-box`, crisp inset bevels, `mc-text-shadow`) set in `Fusion Pixel 12px Proportional SC` from `@fontsource/fusion-pixel-12px-proportional-sc` with `font-smooth: never` and pixelated icon rendering (`ModIconPixel`); procedural 16×16 sprites (`pixelSprites.ts`) keyed by category, kind, and `modId` hash. `PixelInventoryView` fills the App frame/dock (`h-full w-full min-h-0 min-w-0 overflow-hidden`) instead of viewport sizing, so Settings Preview dock framing works alongside both page views.
- **Responsive sidebar & header chrome**: `ServerSidebar` uses `w-full min-w-0` with a bounded scrollable mobile variant (`max-h-[45dvh] overflow-y-auto pr-1`) inside the stacked `flex-col` shell, then restores the fixed desktop rail (`lg:h-full lg:w-[290px] xl:w-[320px]`, `lg:max-h-none lg:overflow-visible lg:pr-0`); it lists servers (loader badges, Hybrid split counts/bar, pixel sprite) plus side filters. Header actions include copy-port, export buttons, a visible Command Palette trigger (`Terminal` icon, `palette.title`, matching `aria-label`/`data-tooltip`, styled as `mc-btn-stone`) available even when keyboard shortcuts are disabled, and Settings.
- **Navigation & grid**: The main panel adds creative category tabs with sprites, search/sort toolbar (`Name`, `Side`, show/hide slot names, Hybrid `Mods`/`Plugins` jump controls), rarity legend, `ModSlotGrid` responsive slot grid (54px icon slots or 96px named slots, trailing empty slots, `aria-pressed` selection/focus outline, hover/focus inspect), persistent footer inspect strip with `Open Codex`; Filter View keeps the normal list shell. `/` focuses the Pixel Inventory View search input when keyboard shortcuts are enabled.
- **Rarity encoding**: `SIDE_RARITY_META` maps each `SideRequirement` to a colored slot pip and legend/text color (`both_required` cyan, `server_only` green, `client_optional` magenta, `client_only` amber, `unknown` gray); `ModBookModal` and `McTooltip` reuse the same side colors.
- **Top Layer tooltip & codex dialog**: `McTooltip` renders `popover="hint"` positioned with Floating UI (`computePosition`, `offset`, `flip`, `shift`), `Escape` dismissal, and `role="tooltip"` with `id="pixel-tooltip"`; it attaches `aria-describedby="pixel-tooltip"` to the trigger only when `shouldAttachDescribedBy` finds supplemental detail (preserving an existing attribute and cleaning up only its own), and uses a `120ms` WCAG 1.4.13 hoverable grace where slot leave schedules hide, tooltip `pointerenter` cancels it, and tooltip `pointerleave` re-schedules it so the pointer can enter the tooltip. `ModBookModal` is a native `<dialog>` opened with `showModal()`, `closedby="any"` with backdrop-click fallback, two-column book spread, description/categories/version/`modId`/copyable filename, external links, prev/next navigation, and focus/Escape close.
- **Main-policy adaptations & Settings exceptions**: The codex honors `showSearchFallbacks` via `getModDisplaySettings` (fallback-only platform rows hide when disabled, and the external-links section is omitted when no rows remain), with symmetric localized link labels/tooltips (`在{name}打开` / `在{name}搜索` and `在{platform}打开` / `在{platform}搜索`; English `Open on {name}` / `Search on {name}` and `Open on {platform}` / `Search on {platform}`) matching `aria-label` and no manual English-only tooltip mismatch; missing zh-CN names fall back to `pixel.noZhTranslation` (`无中文名` / `No zh-CN name`) and the optional `mod.missingZhBadge` follows `showMissingZhBadge` in `zh-CN`. The Pixel Inventory View owns slot presentation (icon/name slots, rarity pips, inspect strip) rather than mirroring every List View Mod Display option, while the Data Table View owns column visibility; both views still honor `showMissingZhBadge` and `showSearchFallbacks`.

## Elevation & Depth

Hierarchy relies on tonal surface layering and crisp `1px` `--border` strokes rather than heavy drop shadows.

- **Tonal & bordered containment**: The base canvas (`--background`) separates from container surfaces (`--card` in `ServerHeader`, `HybridModList`, `ModVirtualList`, `FilterView`, and `SettingsModal` options) using a `1px` `--border` and `shadow-xs`, while the `Sidebar` uses `bg-card/60` with a right/bottom divider.
- **Sticky section headers**: Hybrid Server group headers stick at `top-0 z-10` with matching translucent glass fills (`bg-sky-500/[0.08]` for Mods, `bg-violet-500/[0.08]` for Plugins) and `backdrop-blur`.
- **Modals & Top Layer overlays**: `CommandPalette` and `SettingsModal` render at `z-50` with `shadow-lg` over a `bg-black/50 backdrop-blur-[1px]` scrim; `SettingsModal` Preview mode docks non-modally at `bottom-0 z-50` (`h-[34dvh]`) while framing the live app viewport (`h-[calc(66dvh-12px)]`) above over `--muted`; Top Layer `[popover].tooltip` and `[popover].toggletip` use `--popover` with `1px` `--border` and `0 4px 14px rgb(0 0 0 / 0.14)`, and `[popover="manual"].app-toast` anchors at bottom-right `env(safe-area-inset-*)` with `shadow-md`.

## Shapes

A `--radius: 0.625rem` (`10px`) base radius in `@src/style.css` drives a unified corner scale (`--radius-sm` `6px`, `--radius-md` `8px`, `--radius-lg` `10px`), paired with `rounded-xl` (`12px`) for cards and dialogs, `rounded-lg` (`10px`) for sidebar nav items, query bars, and toasts, `rounded` (`4px`) for checkboxes and `<kbd>` hints, `rounded-full` (`9999px`) for badges and hybrid loader progress bars, and `3px` for `.queryToken` mirror highlights. Direct links and active states use solid borders, while search fallbacks and inactive cross-server filter entries use dashed borders.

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

## Motion & Micro-interaction

- **Top Layer transitions**: `[popover].tooltip`, `[popover].toggletip` (`140ms ease-out`, `translateY(2px)`), and `[popover="manual"].app-toast` (`160ms ease-out`, `translateY(4px)`) animate opacity and subtle vertical entry via `@starting-style` and `transition-behavior: allow-discrete`.
- **Scroll-reactive `ServerHeader` condensation**: Switches cleanly using hysteresis (`scrollTop > 36 && maxScroll >= 96` to condense; `scrollTop < 12 || maxScroll < 64` to expand; resets on server switch) and animates container padding (`200ms ease-out`) plus metadata collapse via `grid-template-rows` and opacity — never transitions `font-size`.
- **Row hover & desktop link reveal (`ModRow`)**: Row background transitions on hover and keyboard `:has(:focus-visible)` (`150ms`); desktop `PlatformLinks` reveal (`opacity`, `150ms ease-out`, no horizontal movement, triggered by hover or keyboard `:has(:focus-visible)` so mouse clicks on badges never pin the row highlighted or links open) is gated strictly under `[@media(hover:hover)]:sm:` so touch devices always keep platform links visible.
- **Command Palette, Settings Modal & toggletip timing**: Both `CommandPalette` and `SettingsModal` share `.dialogOverlay`/`.dialogContent` `[data-state]` open/close keyframes under `@media (prefers-reduced-motion: no-preference)` (`140ms`/`160ms` open, `100ms` close); `.commandPaletteRow` uses a `75ms ease-out` non-spatial highlight, palette empty/hint keyframes run under the same media query (`140ms`/`100ms`), `.commandPaletteChevron` shifts `2px` over `110ms`, `.queryToken` fills transition over `80ms`, and `[interestfor]` toggletip triggers use `--interest-delay-start: 0.25s` and `--interest-delay-end: 0.15s`.
- **Reduced motion**: Under `@media (prefers-reduced-motion: reduce)` or `:root[data-motion="reduce"]`, Top Layer transitions shorten to `60ms` opacity fades with no spatial displacement, component transitions opt out via `motion-reduce:transition-none`, shared `.dialogOverlay`/`.dialogContent` and palette keyframes run only inside `@media (prefers-reduced-motion: no-preference)`, and `:root[data-motion="reduce"]` collapses remaining animation/transition durations to `0ms` (covering Settings Modal/Dock motion).
- **Settings Preview Dock transition**: Entering Preview mode from `SettingsModal` plays `.settingsModalOut` (`170ms`, overriding `.dialogContent` open/close keyframes via higher specificity), frames the real app container (`350ms cubic-bezier(0.16, 1, 0.3, 1)`), and reveals `.settingsDockIn` (`360ms cubic-bezier(0.16, 1, 0.3, 1)`) with staggered `.settingsDockColIn` columns (`20ms`/`65ms`/`110ms`); returning reverses via `.settingsDockOut` (`180ms`) and `.settingsModalIn` (`280ms`).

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

## Voice & Content Strategy

- **Tone of voice**: Concise, scannable, and utilitarian. Avoid trailing hints, parenthetical qualifiers, and redundant instructional prose (`Settings`, `Follow system` / `跟随系统`, `Ascending` / `Descending`, concise search placeholders).
- **Canonical domain terms**: Follow `@GLOSSARY.md` (`Server`, `Hybrid Server`, `Mod`, `Plugin`, `Side Requirement`, `Enrichment`, `Published Catalog`, `Mod Override`).
- **Unknown terminology**: Always use `"Unknown"` (`"未知端侧"`), including `resolveSideRequirement` fallback (`detail: "Unknown"`), sidebar help copy (`"Side requirement is unknown."`), and legacy `translateSideDetail` mapping (`"Side unverified"` / `"待确认端侧"` to `t(locale, "side.unknown")`).
- **Localization parity**: English (`en`) is the base locale and Simplified Chinese (`zh-CN`) is localized in `src/i18n/locales/`; locale files must pass key and placeholder parity checks in `tests/i18n/index.test.ts`.
- **Versions, counts & timestamps**: Format mod versions as `v{version}`, counts in `tabular-nums`, and sync timestamps inside semantic `<time datetime>`.

## Components

### Shell & Directory Controls

- **Brand icons (`@src/ui/components/LoaderIcon.svelte`, `@src/ui/components/PlatformIcon.svelte`, registry `@src/ui/shared/brandIcons.ts`)**: Loader and platform glyphs share a normalized `24×24` box rendered through `xs`/`sm`/`md` (`12`/`14`/`16px`) tokens. Loader glyphs stay monochrome with `currentColor` tinted by surrounding badge/text color; platform glyphs default to monochrome `currentColor` on standard surfaces and switch to brand color only in colorful contexts such as the pixel mod book.
- **Sidebar (`@src/ui/components/Sidebar.svelte`)**: Lists active Filter View entry, servers (with Hybrid loader summary and hover/active split bar), Side Requirement multi-select checkboxes, category filter pills, Command Palette trigger, and footer Settings button (displays `<Settings>` icon + `Settings` (`settings.open`) only — never append inline theme badges or status pills inside the button).
- **Server Header (`@src/ui/components/ServerHeader.svelte`)**: Displays server name, loader badges, MC version badge, `<time datetime>` sync timestamp, copy-port button (`Copy` -> `Check` feedback for `2000ms`), and `@src/ui/components/ExportMenu.svelte`.
- **Toolbar & Sort (`@src/ui/components/SortControls.svelte`)**: `<search>` landmark with `type="search"` input and conditional clear/`<kbd>` `/` swap, `Reset` button shown only when `hasActiveFilters` is true, Hybrid quick-jump buttons (`Mods`, `Plugins`), and directional sort buttons (`Name`, `Side`).
- **Mod Row (`@src/ui/components/ModRow.svelte`, `@src/ui/components/ModIcon.svelte`, `@src/ui/components/SideBadge.svelte`, `@src/ui/components/PlatformLinks.svelte`)**: `ModIcon` (`alt=""`), primary/secondary bilingual names (`Missing zh-CN` badge when `locale === "zh-CN"` without `nameZh`), `v{version}`, clickable `SideBadge` and category filter pills (unified `badgeVariants` with `leading-[1.35]` and `hover:border-ring`), `line-clamp-2` description, `<code>` filename, and `PlatformLinks` (supporting `compact` equal-size squares and bottom-right corner magnifier badges for search fallbacks).
- **Settings Modal (`@src/ui/components/SettingsModal.svelte`, `@src/ui/components/SettingsRow.svelte`, `@src/ui/components/ThemePreviewGraphic.svelte`, `@src/ui/components/ViewPreviewGraphic.svelte`)**: Two-pane sidebar settings modal (`Search settings` + `Settings`: `General`, `Appearance`, `Mod Display`, `Shortcuts`) switching `en`/`zh-CN` locale, `keyboardShortcuts`, `auto`/`light`/`dark` theme with vertical-split `Follow system` miniature graphic, `List View` / `Data Table View` / `Pixel Inventory View` previews (all selectable), `Motion mode`, and persisted `Mod Display` toggles (`UserSettings` in `localStorage`) with a bottom `Preview` bar that docks controls into a 3-column bottom bar above the live app viewport. Standard single-control rows — General language, Appearance motion, all Mod Display naming/element/link rows (including the dimmed translated-description row with badge/help and dimmed disabled search-fallback row), and Shortcuts (`<kbd>`) — reuse `SettingsRow` (`px-3.5`, `gap-3`, `text-xs font-medium`, `min-h-14 py-3` standard / `min-h-11 py-2` compact dock, optional description hidden when compact, optional muted badge, optional `opacity-55` dimmed, and `shrink-0` control area) inside `divide-y` `rounded-xl` cards; special preview grids, Reset card, General Features block with link, and dock grid remain bespoke. Both `CommandPalette` and `SettingsModal` share `.dialogOverlay`/`.dialogContent` open-close animations and `data-state` presence exit transitions.
- **Vendored shadcn-svelte primitives**: `@src/ui/shadcn/button/variants.ts`, `@src/ui/shadcn/badge/variants.ts`, `@src/ui/shadcn/input/input.svelte`, `@src/ui/shadcn/checkbox/checkbox.svelte`, `@src/ui/shadcn/separator/separator.svelte`, `@src/ui/shadcn/dialog/`, `@src/ui/shadcn/select/`, and `@src/ui/shadcn/switch/`.

### Tooltips, Toggletips & Toasts

- **Delegated tooltip infrastructure (`@src/ui/shared/tooltip.ts`)**: Uses Top Layer `popover="hint"` positioned via Floating UI (`computePosition` with `offset`, `flip`, `shift`), WCAG 1.4.13 `120ms` hoverable grace timer, `Escape` dismissal, Safari `hint` fallback, ARIA deduplication (`shouldAttachDescribedBy`), and lazy `@oddbird/popover-polyfill` loading.
- **Required & permitted tooltips**: `PlatformLinks` requires symmetric tooltips on every link (`"Open on {platform}"` / `"在{platform}打开"` for direct links, `"Search on {platform}"` / `"在{platform}搜索"` for search fallbacks); active sort button shows concise direction only (`"Ascending"` / `"Descending"`, `"正序"` / `"倒序"`); icon-only and state-changing controls show concise labels (mobile Settings icon `"Settings"`, copy-port `"Copy port"` -> `"Copied"`); truncated text uses `data-tooltip-overflow=""` (`el.scrollWidth > el.clientWidth`).
- **Toggletips**: Structured multi-line help (`#side-help` in `Sidebar`) uses declarative `popover="hint"` + `interestfor` + `popovertarget`, CSS Anchor Positioning (`@supports (position-area: block-end)`) with Floating UI fallback, `--interest-delay-start: 0.25s`, and `--interest-delay-end: 0.15s`.
- **Toasts**: Notification feedback uses Top Layer `[popover="manual"].app-toast` (`role="status"`, `aria-live="polite"`, `aria-atomic="true"`), anchored at bottom-right `env(safe-area-inset-*)`, pausing its `2400ms` timer on hover/focus, with an explicit dismiss button and `success`/`error` icon states.

### Command Palette & Cross-Server Filter View

- **Triggers & shortcuts**: `@src/ui/components/CommandPalette.svelte` opens via global `⌘K` / `Ctrl K` when keyboard shortcuts are enabled, or via visible trigger buttons in `Sidebar` above Settings, the full-page Data Table View `TableStatusBar` chrome, and the Pixel Inventory View header actions (so the Command Palette stays reachable when keyboard shortcuts are disabled); `/` focuses in-view search when keyboard shortcuts are enabled inside `FilterView`, the Data Table View toolbar, the Pixel Inventory View search input, or the active server search input, and opens the Command Palette when no server or view search is active. All `<kbd>` shortcut badges hide under `@media (pointer: coarse)`.
- **Palette modal & query tokens**: Uses `overscroll-contain`, `rem`-based type sizes, a `75ms` non-spatial row highlight (`.commandPaletteRow`), and opt-in panel/empty/hint entrance animations; mirror spans (`.queryToken`, `.queryToken0`–`.queryToken3`, `.queryTokenActive`) mirror paint-only properties so glyphs keep exact input advance without shifting caret alignment.
- **`FilterQueryBar` & `FilterView`**: `@src/ui/components/FilterQueryBar.svelte` uses overflow-only tooltips (`data-tooltip-overflow=""`) and a `min-h-6 min-w-6` clear button; `FilterView.svelte` wraps search in `<search>` with conditional clear/`<kbd>` swap, reuses locked `Ascending`/`Descending` sort tooltips on the active sort button, and groups results into collapsible per-server sections (`aria-expanded`). See `@docs/spec/SPEC-0004-command-palette-query-sections.md` for full query grammar and section completion semantics.

### Baseline Accessibility

Preserve semantic lists (`<ul>`/`<li>`), `aria-current`, `aria-pressed`, `aria-expanded`, `aria-controls`, `aria-hidden="true"` on decorative icons/SVGs, `alt=""` on icons paired with text labels, visible `2px` `:focus-visible` outline (`outline-offset: 2px`), and `Escape` dismissal for drawers and overlays.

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

- Do keep `DESIGN.md` tokens and prose updated in the same PR whenever adding new UI surfaces or page views.
- Do apply symmetric tooltips across every link in `PlatformLinks` (`"Open on {platform}"` for direct links, `"Search on {platform}"` for fallbacks) — never tooltip only one state in a paired link group.
- Do show concise direction-only tooltips (`"Ascending"` / `"Descending"`, `"正序"` / `"倒序"`) on the active sort button — never `"Ascending — click to sort descending"`.
- Do use `data-tooltip-overflow=""` for truncation-only tooltips, `rem` units for UI font sizes, and `44px` / `36px` touch targets under `@media (pointer: coarse)`.
- Do honor `prefers-reduced-motion` across Top Layer popovers, `ServerHeader`, `ModRow`, and `CommandPalette`.
- Don't attach hover tooltips to `SideBadge`, category pills, `Unknown` side badges, or self-explanatory labeled buttons (`Export Text`, `Export Markdown`, `Settings`, `Reset`, category chips).
- Don't display raw enrichment provenance strings (e.g., `"Modrinth: client=required, server=required"`), `"click to filter"` hints, or `"Side unverified"` anywhere in the UI.
- Don't append inline theme badges or status pills inside the Sidebar footer Settings button, or append `(Dark)` / `(Light)` to `Follow system` / `跟随系统`.
- Don't transition `font-size` during `ServerHeader` condensation, or add layout-affecting CSS properties (`padding`, `border`, `margin`, `letter-spacing`) to `.queryToken` mirror spans.
- Don't gate `PlatformLinks` visibility behind hover on touch devices (keep reveal strictly inside `[@media(hover:hover)]:sm:`).
