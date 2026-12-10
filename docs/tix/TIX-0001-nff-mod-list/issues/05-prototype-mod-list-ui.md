---
id: 05
title: Build interactive shadcn-svelte UI prototype for multi-server mod list
label: wayfinder:prototype
status: closed
assignee: user+agent
blocked_by:
  - 04-decide-list-ui-information-architecture.md
---

## Question

Build a throwaway Svelte 5 + vendored shadcn-svelte UI prototype (using the `prototype` skill UI branch with switchable layout variations and realistic multi-server mixed-loader fixture data including 150+ mods, missing `zh-CN` names, unmapped links, and light/dark modes) to validate visual hierarchy, density, bilingual naming, granular side badges, search/sort/filter, quick-jump buttons, and export before locking ADRs and specs.

## Resolution

Prototype built and validated against real mods from `temp/11.7z` plus two companion servers (`public/prototype/catalog.json`, `scripts/prototype/build-fixture.py`).

- **Winning variant**: Variant B (`src/prototype/variants/VariantBSidebarList.svelte`), updated with `light/dark/auto` theme switch (`ThemeSwitch.svelte`), locked 4 side badge names (`服务端`, `双端`, `客户端`, `未知端侧`), silent shader skipping, `端口: <port>` copy target, and `导出文本` / `导出Markdown` downloads (`ExportMenu.svelte`).
- **Default route**: `src/App.svelte` defaults to Variant B (`?variant=B`), keeping `?variant=A|B|C` switcher available during `DEV`.
