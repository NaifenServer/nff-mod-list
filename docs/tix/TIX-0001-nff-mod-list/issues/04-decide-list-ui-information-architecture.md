---
id: 04
title: Decide mod list UI layout, filters, sorting, badges, and export interactions
label: wayfinder:grilling
status: closed
assignee: user+agent
blocked_by: []
---

## Question

Settle the user-facing UX decisions for the `zh-CN` shadcn-svelte mod directory before prototyping: (1) server-first switcher pattern (tabs vs sidebar vs selector) and server header bar fields, (2) mod list row/card density and visual hierarchy (`zh-CN` primary name, English secondary name, version, icon, description, categories, granular side badge, Modrinth/CurseForge/mcmod.cn quick-jump buttons), (3) search fields, filter facets, and sort orders, (4) fallback display when `zh-CN` name or external links are missing, and (5) filtered-list export/copy formats and light/dark theme defaults.

## Resolution

Locked via prototype review (2026-12-10):

- **Layout**: Variant B — persistent left sidebar (server switcher + side-requirement facets + category facets) paired with a main pane holding the server header card, search/sort bar, and rich mod list rows (`40px` icon, `zh-CN` primary name, English secondary name, version, description, category tags, filename, side badge, and 3 labeled quick-jump buttons).
- **Theme**: Single icon-only cycling button (`auto -> light -> dark`), defaulting to system auto-detect (`prefers-color-scheme`) and persisted in `localStorage`, with a hover tooltip indicating the current state and no text label.
- **Granular Side Badges**: Locked exact 4 UI labels: `服务端`, `双端`, `客户端`, `未知端侧`.
- **Non-mod / shader files**: Skipped silently during sync without showing a UI alert banner.
- **Server header metadata**: Displays loader, MC version, mod count, last-synced time, and `端口: <port>` where `<port>` (e.g. `25565`) is the 1-click copyable target. Internal/infrastructure jargon (e.g. "多服只读清单 · R2 缓存") is omitted from user-facing chrome.
- **Export actions**: `导出文本` (`.txt`) and `导出Markdown` (`.md`) trigger file downloads for the currently filtered mod list.
