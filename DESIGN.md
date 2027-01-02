---
version: alpha
name: NFF Mod Directory
description: Bilingual (en / zh-CN) Minecraft multi-server mod directory built on neutral/zinc OKLCH surfaces, native web-platform overlays, CJK-first typography, and high-density scannability.
---

# Design System

**Related:** `@AGENTS.md`, `@GLOSSARY.md`, `@docs/spec/SPEC-0001-nff-mod-list.md`, `@docs/spec/SPEC-0010-command-palette-query-builder.md`, `@docs/spec/SPEC-0011-cjk-font-serving.md`

## Overview

`nff-mod-list` favors high-density directory scannability over decorative chrome. Mod names, versions, side requirements, categories, and platform links stay readable at a glance without hover-only discovery.

Prefer native web-platform primitives (`<aside>`, `<main>`, `<search>`, `<time>`, `<ul>`/`<li>`, `popover`, `interestfor`, `<dialog>`, `color-scheme`, `@starting-style`), backed by lazy polyfills or Floating UI positioning only where browser support varies.

## Colors

Neutral zinc OKLCH surfaces (`@src/styles/app.css`) carry the UI, reserving saturated hues for semantic status, Hybrid Server splits, and external platforms.

- **Semantic accents**: Emerald for `serverOnly`, amber for `clientOptional`, muted neutral for `unknown` (active pills switch to solid fills). Sky for Hybrid Mods, violet for Hybrid Plugins.
- **External platforms**: Modrinth emerald, CurseForge orange, MCMOD sky. Direct links use solid tinted borders; search-fallback links use dashed borders at `80%` opacity (`100%` on hover) with a zero-layout magnifier badge so both states share identical sizing.
- **Query tokens & icons**: Command Palette tokens use soft `color-mix(in oklab, ...)` fills (`30%` resting, `55%` active) and a paint-only destructive tint with a `1px` wavy underline for syntax errors. Loader and platform SVGs share a `24×24` box (`12`/`14`/`16px`) in monochrome `currentColor`.
- **Theme modes**: `list` and `table` views support `light`, `dark`, and `auto`; `minecraft` view locks dark mode (`color-scheme: only dark`) while preserving the saved preference for other views. Resolve `.dark` and `<meta name="color-scheme">` before first paint.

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

Render immediately with a CJK-first system stack, upgrading progressively via `.fonts-ready` (Tier 1: self-hosted `Noto Sans SC Latin` + `JetBrains Mono`) and `.cjk-fonts-ready` (Tier 2: self-hosted `Noto Sans SC` 3,500-char CJK subset) clamped to `wght 350..700` (see `@docs/spec/SPEC-0011-cjk-font-serving.md`).

- **Script & optical rules**: Use `rem` for all UI font sizes, `text-autospace: normal` globally, `text-spacing-trim: trim-start` + `chws` on CJK/mixed scopes, and `font-size-adjust: none` on monospace so `JetBrains Mono` never distorts inline CJK glyphs. Thin weights optically in dark mode (`365`/`470`/`560`, max `700`, no `800`); keep negative display tracking (`-0.025em`) Latin-only and use `+0.015em` on CJK/mixed headings.
- **Wrapping, trim & figures**: Balance headings, cap body descriptions at `70ch`, and wrap bilingual copy in `<BilingualText>` for WCAG 3.1.2 `lang` tagging and kinsoku line breaking. Limit `text-box-trim: trim-both` strictly to pure-Latin action buttons and opt-in `.font-mono-trim` badges/counters; keep plain `.font-mono` and `.font-mono-multiline` untrimmed so CJK never clips. Use `<RollingNumber>` (`tabular-nums`) for live counters.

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

Desktop uses a viewport-locked `100dvh` frame centered inside a `90rem` max-width stage, pairing a `17rem` left sidebar with a virtualized main list. On short desktop heights (`< 45rem`) and mobile drawers (`< 64rem`), scroll the sidebar as one container rather than nesting cramped section scrollbars, and keep both `Command Palette` and `Settings` labels visible in the footer.

- **Registered views**: Full-page views (`list`, `table`, `minecraft`) register in `@src/ui/settings/settingsCatalog.ts`, each hosting its own native Filter View (server-filter toggles stay visually distinct from normal server switches and list only query-eligible servers). Responsive breakpoints and view-specific shells are owned by `@docs/spec/SPEC-0001-nff-mod-list.md`.
- **Touch targets**: Under `@media (pointer: coarse)`, enforce `44px` (`2.75rem`) minimum targets on primary controls and `36px` (`2.25rem`) on compact controls, hide `<kbd>` shortcut badges, and hide the desktop-only companion overlay.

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

Hierarchy relies on tonal surface shifts, `1px` `--border` strokes, and shadows derived from one shared virtual light source (`--light-x: 0.2`, `--light-y: 1`) across light and dark modes.

- **Layering**: Separate `--card` containers from `--background` with `1px` borders and `shadow-xs`. Sticky Hybrid headers sit at `z-10` with translucent `backdrop-blur`; the desktop companion sits at `z-30`; modals (`CommandPalette`, `SettingsModal`, preview dock) sit at `z-50`; Top Layer popovers, tooltips, and toasts sit above all app chrome.
- **Anchor stability**: Freeze `CommandPalette`'s top/horizontal edges in `list`/`table` views (and bottom/horizontal edges in `minecraft` view) with `scrollbar-gutter: stable` on the listbox so dynamic hints and results never cause layout jitter.

## Shapes

A `10px` (`0.625rem`) base radius scales from `3px` query tokens and `4px` checkboxes/`<kbd>` up to `12px` cards/dialogs and `full` badges/pills. Solid borders indicate direct links and active states; dashed borders indicate search fallbacks and inactive cross-server filters.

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

Keep motion brief (`75ms`–`200ms`) and compositor-friendly: animate opacity, transforms, and grid-row collapses rather than `font-size` or row `height`. Only `<RollingNumber>` digit tracks run longer (`550ms` odometer slide).

- **Progressive-enhancement springs**: One lazy-loaded spring scheduler (`@src/ui/enhancements/`) drives the traveling `:focus-visible` ring, mixed-script selection overlay (normal-blended, never `mix-blend-mode`), and IME-safe gliding caret. Native cursors, focus outlines, selections, and carets stay intact before JS loads, in forced-colors mode, and after teardown.
- **Reduced motion**: Under `prefers-reduced-motion: reduce` or `:root[data-motion="reduce"]`, shorten Top Layer popovers to `60ms` opacity fades, skip dialog/palette animations, snap rolling digits and springs immediately, collapse remaining durations to `0ms`, and rest the companion in `idle`.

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

Keep UI copy concise, utilitarian, and consistent with `@GLOSSARY.md` across `en` (base) and `zh-CN`. Label unknown side requirements `"Unknown"` / `"未知端侧"`, format versions as `v{version}` (raw `{mod.version}` in dedicated version columns), counts in `tabular-nums`, and sync timestamps inside `<time datetime>`.

## Components

- **Vendored primitives** → `@src/ui/shadcn/` — buttons, badges, inputs, checkboxes, separators, dialogs, selects, switches (`button-*`, `card-surface`, `popover-surface`, `input-field`, `separator`, `focus-ring`).
- **Shared components** → `@src/ui/components/` — `BilingualText`, `RollingNumber`, `SideBadge`, `ModIcon`, `ModDescription`, `PlatformLinks`, `ExpandableIconGroup`, `ExpandableIconButton`.
- **Views & surfaces** → `@src/ui/views/` (`list`, `table`, `minecraft`, `filter`), `@src/ui/command-palette/`, `@src/ui/settings/`, `@src/ui/companion/`.
- **Overlays & accessibility**: Delegated tooltips use Top Layer `popover="hint"` + Floating UI (`120ms` hover grace, `Escape` dismiss); toasts use `[popover="manual"]` (`role="status"`, `2400ms` timer paused on hover/focus). Keep user content selectable (`select-text`) and restrict `user-select: none` to UI chrome; guard row/description click handlers when text is selected. Preserve semantic lists, `aria-current`/`aria-pressed`/`aria-expanded`, `alt=""` on labeled icons, and visible `2px` `:focus-visible` outlines.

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

- Do update `DESIGN.md` only when changing design tokens, global visual/a11y rules, or adding a registered View (keep per-component DOM details in `docs/spec/`).
- Do apply symmetric tooltips across every link in `PlatformLinks` (`"Open on {platform}"` / `"在{platform}打开"` for direct links, `"Search on {platform}"` / `"在{platform}搜索"` for fallbacks).
- Do show direction-only tooltips (`"Ascending"` / `"Descending"`, `"正序"` / `"倒序"`) on the active sort button.
- Do use `data-tooltip-overflow=""` for truncation-only tooltips, `rem` for UI font sizes, and `44px` / `36px` touch targets under `@media (pointer: coarse)`.
- Do honor `prefers-reduced-motion` across all popovers, transitions, Web Animations, and the companion overlay.
- Don't attach hover tooltips to `SideBadge`, category pills, `Unknown` badges, companion action buttons, or self-explanatory labeled buttons (`Export Text`, `Export Markdown`, `Settings`, `Reset`).
- Don't display raw enrichment provenance strings, `"click to filter"` hints, `"Side unverified"`, or `机器翻译` badges/tooltips anywhere in the UI.
- Don't append inline theme badges inside the Sidebar Settings button, or append `(Dark)` / `(Light)` to `Follow system` / `跟随系统`.
- Don't transition `font-size` during header condensation, animate `height` on expandable table detail rows, or add layout-affecting CSS properties (`padding`, `border`, `margin`, `letter-spacing`) to `.queryToken` mirror spans.
- Don't gate `PlatformLinks` visibility behind hover on touch devices (keep hover reveal strictly inside `@media (hover: hover)`).
- Don't apply `mix-blend-mode` to `[data-selection-overlay]`; keep selection highlights normal-blended so sticky `backdrop-blur` headers retain their glass effect.
