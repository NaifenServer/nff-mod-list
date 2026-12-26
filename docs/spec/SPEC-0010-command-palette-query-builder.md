# SPEC-0010: Command Palette Interactive Query Builder

**Status:** Implemented **Related:** [ADR-0010](../adr/ADR-0010-strict-query-grammar-and-cursor-local-palette-editing.md), [SPEC-0004](./SPEC-0004-command-palette-query-sections.md) (superseded), [SPEC-0001](./SPEC-0001-nff-mod-list.md), [TIX-0004](../tix/TIX-0004-command-palette-query-builder/map.md), [GLOSSARY.md](../../GLOSSARY.md), [DESIGN.md](../../DESIGN.md)

---

## 1. Overview & Scope

This specification supersedes [SPEC-0004](./SPEC-0004-command-palette-query-sections.md) and defines the text-first Command Palette interactive query builder, strict query grammar, cursor-local editing model, keyboard contract, syntax highlighting, error feedback, dynamic footer hints, and bilingual copy.

### 1.1 In Scope

- Shared query parsing, evaluation, and pool scoping in `src/domain/query/*.ts`.
- Palette suggestion model, cursor-local completion/rewriting, `Query Variants`, and dynamic footer hints in `src/ui/commandPalette/*.ts`.
- Shared syntax highlighting tokens and caret-active span calculation in `src/ui/query/highlightSegments.ts` and `highlightErrors.ts` (consumed by both `CommandPalette.svelte` and read-only `FilterQueryBar.svelte`).
- Command Palette UI behavior, inline diagnostic strip, Formula-first `M1` subgrid variant rows, `<kbd>:</kbd>` empty placeholder, and keyboard/undo/IME handlers in `src/ui/components/commandPalette/CommandPalette.svelte` and its subcomponents.
- Palette shortcut listing updates in `src/ui/components/settings/SettingsModal.svelte` (`settings.subKeybindingsPalette`).
- Bilingual copy and strict key/`{placeholders}` parity in `src/i18n/locales/en/ui.json` and `src/i18n/locales/zh-CN/ui.json`.

### 1.2 Out of Scope

- Inline editing inside `FilterQueryBar` (`FilterQueryBar` remains display-only and opens the Command Palette pop-out on click).
- Visual chip/pill query widgets replacing the text-first query expression.
- Sidebar facets, Filter View card layout, and Data Table View filtering logic.
- `PublishedCatalog` schema changes (`schemaVersion: 1` remains unchanged) and `GLOSSARY.md` edits (no new domain entities are introduced).

### 1.3 Preserved Preview & `FilterView` Invariants

- Palette edits stay local to the palette draft; typing, completing, or selecting values never writes `store.paletteQuery`, `store.searchQuery`, or changes the background list.
- Executing `Apply Query` (or an applying action/value/sort/variant) writes the canonical balanced query to `store.paletteQuery` (never `store.searchQuery` or `store.filterViewSearch`), opens the cross-server Filter View, and closes the palette.
- Preview results apply active `sideFilters` and `categoryFilters`, which remain preserved across both preview and Filter View; without a sort section, results follow the toolbar sort.
- Filter View renders matched results inside collapsible per-server cards, supports cross-server TXT/Markdown export, and stays accessible from the Sidebar Filter View row displaying `matched/total` counts with zero-match dimming when `total > 0` and `matched === 0`.
- The query input wraps and grows vertically with its content so the full expression stays visible instead of scrolling horizontally.
- `ArrowUp` and `ArrowDown` move the caret between wrapped query lines first; at the first or last query line they move listbox selection instead.

---

## 2. Query Grammar & Localization

### 2.1 Boolean Operators & Precedence

- Support exactly three canonical English boolean operators: `NOT`, `AND`, and `OR`. Standard precedence applies: `()` > `NOT` > `AND` > `OR`.
- Drop `-` prefix negation (do not add `!`), drop `&&` and `||` operator aliases completely, and drop single-quoted `'...'` string literals.
- Recognize `not`, `and`, and `or` case-insensitively when acting as operators, and auto-capitalize them to `NOT`, `AND`, and `OR` on Space, valid operator transition, or unmatched `not<Tab>`.
- `NOT` negates a single facet predicate (`NOT Server:"A"`), a parenthesized group (`NOT (Server:"A" OR Server:"B")`), or recursively another `NOT`. `NOT` works identically at root and inside filter sections. Inserting `NOT` after a closed section or completed clause emits explicit `AND NOT`.

### 2.2 Strict `Facet:"value"` Predicates

- Disallow bare free-text `text` query nodes in the query language. Every filter predicate requires a recognized facet prefix (`Server:`, `Side:`, `Category:`, `Mod:`, `Plugin:` or their accepted aliases).
- Enforce double quotes `"..."` on every non-wildcard facet value in both parser and formatter (respecting `\"` and `\\` escapes; keeping colons `:` and apostrophes `'` literal inside quotes).
- Wildcards remain unquoted: `Mod:*`, `Plugin:*`, `模组:*`, and `插件:*`.
- Unquoted non-wildcard facet values do not parse as complete filter predicates until wrapped in double quotes.
- `Server:` matches server names or IDs and retains fallback matching against side aliases when the quoted value resolves to a side tag.

### 2.3 Section Grammar, Localized Emissions & Parser Aliases

- Maintain at most one filter section and one sort section, ordered filter before sort, joined by canonical English `AND`.
- In `en`, completion emits `Filters:(...)` and `Sorts:(...)`, facets `Server:`, `Side:`, `Category:`, `Mod:`, `Plugin:`, sort fields `Name:`, `Side:`, and unquoted sort directions `ASC`, `DESC`.
- In `zh-CN`, completion fully localizes section wrappers and inner tokens to `筛选:(...)` and `排序:(...)`, facets `服务器:`, `端侧:`, `类别:`, `模组:`, `插件:`, sort fields `名称:`, `端侧:`, and unquoted sort directions `升序`, `降序`.
- Boolean operators (`NOT`, `AND`, `OR`, including `AND` joining `筛选:(...) AND 排序:(...)`) remain canonical English in both locales.
- Both English and Simplified Chinese section wrappers, facet keys, sort fields, and sort directions are accepted interchangeably by the parser and highlighter, with ASCII `:` or full-width `：` and optional whitespace before `(`.
- Parser and highlighter aliases are derived deterministically from canonical English keys and `src/i18n/locales/<locale>/ui.json` (no hardcoded locale synonyms, shorthands, or typos).
- Inside the sort section, sort directions remain unquoted keywords and picking a new sort replaces the existing sort rather than appending `AND` clauses.
- Empty section wrappers (`Filters:()`, `Sorts:()`, `筛选:()`, `排序:()`) act as no-op predicates and clear `store.paletteQuery` if the whole query reduces to empty sections on Apply.

### 2.4 Negated `Server:` Pool Subtraction

- Negated `Server:` clauses subtract their matched servers from the server pool used for downstream `Mod:`, `Category:`, and `Side:` completions.
- When both positive and negated `Server:` clauses exist, compute the effective pool by combining them rather than ignoring `NOT` and falling back to `activeServer`.

---

## 3. Section Wrapping, Cursor-Local Editing & Smart Connectors

- **Immediate single-section wrapping**: Completing any filter facet or value immediately wraps into `Filters:(...)` (`en`) or `筛选:(...)` (`zh-CN`); completing any sort field or direction wraps into `Sorts:(...)` (`en`) or `排序:(...)` (`zh-CN`). Only non-empty sections are emitted. During cursor-local edits inside an existing section, preserve that section's existing wrapper token even if the UI locale changed since creation.
- **Strictly cursor-local edits**: Replace whole-query re-parsing and canonical regrouping (`retargetQueryItem` and `buildNextFilterQuery`) with strictly cursor-local insertions and replacements. Completing a facet or value replaces only the active token span at the caret and never reorders, flattens, or rewrites earlier clauses, manual parentheses, or `NOT` groups.
- **Cross-section routing**: Picking a sort while editing inside the filter section (or picking a filter while editing inside the sort section) removes only the active incomplete trigger token at the caret, preserves the remaining section verbatim (collapsing it only if empty), and creates or focuses the target section.
- **Auto-inserted quotes and overtype**: Completing any filter facet prefix inserts empty double quotes with the caret placed inside (`Filters:(Server:"|")`, `筛选:(服务器:"|")`, `Filters:(NOT Server:"|")`). Sort fields remain unquoted (`Sorts:(Name:|)`, `排序:(名称:|)`). Typing `"` immediately before a closing `"` while inside quotes overtypes past the closing quote. Picking `Mod:*` or `Plugin:*` replaces the entire `""` value span with unquoted `*` (`Filters:(Mod:*|)`).
- **Caret placement with no trailing space**: Completing a facet value or sort clause places the caret directly after the closing `"`, `*` wildcard, or direction keyword with no trailing space, staying at the local edit point even mid-query (for example, `Filters:(NOT (Server:"NCraft"|) AND Side:"Client")`) rather than jumping to the end of the section.
- **Smart connector defaults and local parenthesizing**:
  - Cross-field positive appends insert `AND`.
  - Multi-valued same-field positive appends (`Side:`, `Category:`, `Mod:`, `Plugin:`) default to `AND` and activate the `Query Variants` ring (`A AND B`, `A OR B`).
  - Positive `Server:` same-field appends default to `OR` (since each row belongs to only one server) and locally wrap only that adjacent `Server:` pair or adjacent `Server:` `OR` group in parentheses (`(Server:"A" OR Server:"B")`) so `AND` > `OR` precedence holds without touching any other part of the query.
  - Post-`NOT` appends never auto-`OR` across `NOT`; they default to `AND` and activate the `Query Variants` ring with deduplicated logical alternatives: for same-field appends (`NOT A` + `B`), offer `NOT A AND B`, `NOT (A OR B)`, and `NOT A OR B`; for cross-field appends (`NOT A` + `B`), offer `NOT A AND B`, `NOT (A AND B)`, `NOT (A OR B)`, and `NOT A OR B`.

---

## 4. Completion Triggers, Modes & Preview Transitions

### 4.1 Empty Root & Explicit `:` / `：` Triggers

- Empty input (`""`) preserves root ordering: `Actions` -> `Sorts` -> `Filters`.
- Typing an explicit `:` or `：` at any valid non-quoted boundary — root (`:`, `:ser`), after `NOT` (`not:`, `NOT :`), inside parentheses (`Filters:(:)`), immediately after a completed quoted value (`Filters:(Server:"NCraft":)`), wildcard (`Filters:(Mod:*:)`), closing parenthesis (`Filters:(Server:"NCraft"):`), or completed sort (`Sorts:(Name:ASC):`) — opens the command picker with `Filters` first (`Filters` -> `Sorts`). At root, include `Actions` only when a filter term after `:` matches an action; omit `Sorts` after `NOT`.
- Inside `Sorts:(...)` / `排序:(...)` (for example, `Sorts:(Name:ASC:)`), `:` puts `Sorts` first (`Sorts` -> `Filters`) for one-keystroke single-sort replacement while still allowing cross-section routing to filters.
- Inside double quotes (`Mod:"Create:"`), `:` stays a literal character and never triggers command menus.
- Manually typing a recognized `Facet:` prefix (for example, `mod:` or `server:`) opens that facet's value picker directly without auto-inserting `""`. Bare `Side:` / `端侧:` at root shows filter values only; inside `Sorts:(...)` / `排序:(...)` it shows sort directions only.

### 4.2 Operator & Parenthesis Chaining

- After a completed clause (`Filters:(Server:"NCraft"|)`), a lone trailing space stays in completed-query preview until an explicit trigger is typed.
- Typing `:` / `：`, `not:`, `(` (inside the filter section or `not (` at root), or a space followed by `AND` / `OR` / `NOT` (case-insensitive) transitions cleanly into `Filter Facets` (excluding `Sort` after `NOT` or inside nested parentheses).
- Never list standalone `NOT`, `AND`, or `OR` operator rows in palette menus; recognize typed operators and offer valid facets/values immediately.

### 4.3 Literal Substrings, Zero-Match Recovery & Re-Entering Quotes

- Dropdown value lists show only real catalog matches (plus `*` wildcard for `Mod:` and `Plugin:`). Never render synthetic `"Auto-quote free-typed value"` dropdown rows.
- Inside auto-quoted `Facet:"..."` (for example, `Filters:(Mod:"lib|")`), typing `"` (quote overtype) or pressing `ArrowRight` exits the closing quote to `Filters:(Mod:"lib"|)` and switches immediately to completed-query preview (`Apply Query`).
- When zero catalog matches exist inside quotes (`Filters:(Mod:"custom|")`), `Tab` exits the closing quote and stays open, while `Enter` applies the query and closes immediately.
- When zero catalog matches exist for manually typed unquoted `Facet:text` (`Mod:custom`), `Tab` auto-quotes and wraps it into `Filters:(Mod:"custom"|)` (or `筛选:(模组:"custom"|)` in `zh-CN`) and stays open, while `Enter` auto-quotes and applies (closing). When catalog matches exist, `Tab` and `Enter` fill the highlighted catalog item as usual.
- Moving the caret back inside an existing completed quoted value (`Filters:(Server:"NCra|ft" AND Side:"Client")`) re-opens that facet's value picker filtered by the current text inside quotes; picking a suggestion replaces only that quoted value span without disturbing surrounding clauses.

### 4.4 Completed-Query Preview & `Query Variants` Ring

- On any completed query (`Filters:(Server:"NCraft"|)`, `Sorts:(Name:ASC|)`), show only the top group (`Query Variants` ring when active, otherwise `Apply Query` with live match count) followed by up to 40 live cross-server matching Mod rows (`Enter` or click opens the mod's external link; `Tab` is disabled on preview Mod rows). `Filter Facets` and `Sort` stay hidden until an explicit trigger is typed.
- The `Query Variants` ring activates both immediately after completing a clause via `Tab` onto a preceding `NOT` clause or a positive multi-valued same-field clause and reversibly whenever the collapsed caret returns inside an eligible error-free variant block (outside double quotes and explicit `:` triggers). It includes the current active form (marked `✓`) and all deduplicated logical alternatives as a single cycle ring (`0 -> 1 -> ... -> 0`) with no duplicate `Apply Query` row above it.
- Pressing `Tab` cycles forward and `Shift+Tab` cycles backward through the ring while keeping the palette open, updating input text, caret, active indicator, and live match count. `Enter` or mouse click applies the active/clicked variant and closes.
- Moving the caret outside the block, entering double quotes (which re-opens that facet's value picker), creating a range selection, typing a trailing space or `:`, or introducing a hard syntax error dismisses the ring immediately; returning the caret into any eligible variant block re-prompts the ring with the current form marked active.
- Render each variant row with a CSS `subgrid` Formula-first `M1` layout: active check and color-coded operator formula on the left (`NOT A AND B`, `NOT (A OR B)`, `NOT A OR B`, `NOT (A AND B)`), flex spacer, unified `M1` colored-keyword meaning in the middle (dimmed values; rose `exclude`, emerald `include`, amber `and`, sky `or`, violet `()`), and live match count badge on the right. Align the longest meaning flush next to the match count column while shorter meaning lines share its exact left edge. When horizontal space runs tight and the grid would overflow, automatically compress value strings in the meaning column into `A`, `B`, `C`, `D` so formula and count keep priority width without clipping.

### 4.5 Root Bare-Text `search` Mode

- Typing plain bare text at root (for example, `create`, `not`, or `theme`) keeps `Actions` -> `Sorts` -> `Filters` -> matching `Mods`, plus a bottom fallback row `Filter by Mod:"{text}"` (`en`) / `按模组筛选："{text}"` (`zh-CN`), promoted to index 0 when no other items match.
- On a root `Mod` row, `Tab` wraps it into `Filters:(Mod:"<name>"|)` (`筛选:(模组:"<name>"|)`) and stays open; `Enter` or click opens the mod's external link directly.
- Executing the fallback row wraps and applies `Filters:(Mod:"<text>")` (`筛选:(模组:"<text>")`) and closes; `Tab` on the fallback row fills and stays open.
- `Tab` always fills the first/highlighted dropdown suggestion whenever one exists (for example, `not` matching `"Not Enough Items"` fills the mod; unmatched `not<Tab>` auto-capitalizes to `NOT `). Because a valid query cannot end with a dangling operator, applying bare root `not` wraps unambiguously as `Mod:"not"` (`模组:"not"`).

---

## 5. Keyboard Editing Contract

- **Backspace modifier split**: Plain `Backspace` always deletes exactly 1 character (or the active selection) everywhere in the input — even right after `: <Tab>` produces `Filters:(Server:"|")` — and never auto-collapses section wrappers. `Ctrl+Backspace` (Windows/Linux) / `Option+Backspace` (macOS) performs step-by-step structured unit deletion at outer boundaries.
- **Structured unit deletion steps (`Ctrl/Option+Backspace`)**:
  - Completed quoted value or wildcard (`Filters:(Server:"NCraft"|)`, `Filters:(Mod:*|)`) -> clears value back to empty quoted prefix (`Filters:(Server:"|")`, `Filters:(Mod:"|")`).
  - Completed sort direction (`Sorts:(Name:ASC|)`) -> clears direction back to prefix (`Sorts:(Name:|)`).
  - Empty quoted facet prefix (`Filters:(Server:"|")`) or unquoted facet/sort-field prefix (`Server:|`, `Sorts:(Name:|)`) -> removes the entire prefix plus any immediately preceding `AND` / `OR` connector while preserving a preceding `NOT ` for the next press.
  - Boolean operator boundary (`NOT |`, `AND |`, `OR |`) -> removes that operator token.
  - Outside a closed section (`Filters:(...)|`, `Sorts:(...)|`) -> removes that entire section and its joining `AND`.
  - Removing the last unit inside an empty section wrapper (`Filters:()`, `Sorts:()`, `筛选:()`, `排序:()`) collapses the wrapper to `""` (or removes its joining `AND` when the other section remains, focusing the remaining section's inner end). Removing the second clause of an auto-parenthesized `Server:` pair unwraps redundant parentheses back to `Filters:(Server:"A"|)`. Deleting the last unit inside empty manual parentheses collapses `()`.
  - Inside non-empty quotes (`Mod:"not enough|"`) or mid-word, fall back to normal word deletion.
- **Pure caret navigation**: `ArrowLeft` and `ArrowRight` always move the caret purely (never triggering completions), allowing users to step past `)` or navigate inside quotes.
- **`Tab`, `Enter`, and click roles**: `Tab` / `Shift+Tab` is the sole non-executing completion / variant-cycling key and always keeps the palette open. On facet headers and sort-field headers, `Tab`, `Enter`, and mouse click all fill the prefix and stay open. On facet values, zero-match auto-quoted values, sort directions, and `Query Variants`, `Tab` fills/cycles and stays open while `Enter` and mouse click apply and close. `Apply Query`, Actions, Mod rows, and root fallback execute/apply and close.
- **Immediate `Esc`, undo/redo stack, select-all on reopen & IME guard**: `Esc` closes the Command Palette in one press and discards unapplied drafts. Maintain a session undo/redo stack (`Ctrl+Z` / `Ctrl+Shift+Z` / `Ctrl+Y` on Windows/Linux; `Cmd+Z` / `Cmd+Shift+Z` on macOS) restoring both input text and caret position across programmatic `Tab` completions, auto-quoting, auto-capitalization, variant rewrites, and `Ctrl/Option+Backspace` unit deletions. Reopening the palette while an applied query exists selects all text (`0..length`). Suppress all custom editing shortcuts during active IME composition (`isComposing` / `keyCode === 229`).

---

## 6. Syntax Highlighting & Error Feedback

### 6.1 Token Buckets & Caret Highlighting

- Preserve the 4-bucket OKLCH structural palette (`.queryToken0`–`.queryToken3`, `color-mix(in oklab, ...)` at `30%` resting and `55%` active over `--popover`) with adjacent-token color rotation across painted structural tokens (`section`, `specifier`, `operator`, `paren`), shared across both `CommandPalette` and `FilterQueryBar`.
- Only `NOT`, `AND`, and `OR` (case-insensitive) tokenize as valid `operator` segments; drop `&&`, `||`, and single-quoted `'...'` strings from valid highlight buckets.
- Keep double-quoted `"..."` values completely `plain` with no background fill. Assign wildcards (`*` after `Mod:`/`Plugin:`/`模组:`/`插件:`) and valid sort direction keywords (`ASC`/`DESC`/`升序`/`降序` and aliases inside the sort section) to a dedicated `valueKeyword` segment kind painted with a subtle neutral/muted tint derived from `--muted-foreground` mixed into `--popover` outside the 4-bucket rotation.
- Brighten (`.queryTokenActive`) any structural token, `valueKeyword`, or `error` token touched by the caret; when the caret touches `(` or `)`, brighten both that parenthesis and its matching pair. When the caret is positioned inside a quoted filter value (`Filters:(Server:"NCra|ft")` or empty `Filters:(Server:"|")`), brighten the owning `Facet:` `specifier` token.
- Render every invalid token span with a paint-only `error` segment kind (`.queryTokenError`) combining a subtle `--destructive` tint and a wavy underline (`text-decoration: wavy underline var(--destructive)`, `text-decoration-thickness: 1px`, `text-underline-offset: 2px`), strictly preserving paint-only CSS properties (never `padding`, `border`, `margin`, `letter-spacing`, or `font-weight`) so mirror glyph advance stays identical to the `<textarea>`.

### 6.2 Diagnostic Tiers

- **Immediate live errors** (highlighted and reported even while the caret is on or adjacent to the token): dropped legacy operators/prefixes (`&&`, `||`, leading `-` or `!` prefixes such as `-Mod:`, `!Side:`, `-(`), single-quoted values (`'...'`) outside double quotes, unknown `Facet:` or `SortField:` keys once `:` / `：` is typed, invalid sort directions or non-sort tokens inside `Sorts:(...)` / `排序:(...)`, extra unmatched closing `)`, consecutive invalid binary operators (`AND OR`), binary operators adjacent to section/group boundaries (`Filters:(AND ...)`, `Filters:(Server:"A" AND )`), and interior unclosed quotes or broken nesting that cannot be auto-closed at end-of-input.
- **Quiet while caret is actively editing; live error once caret leaves or on Apply**: unquoted non-wildcard filter values (`Mod:foo`), dangling `AND`/`OR`/`NOT` directly at the caret (`Filters:(NOT |)`, `Filters:(Server:"A" AND |)`), bare non-facet words inside the filter section while typing a facet prefix, and empty `Facet:""` left empty after the caret leaves or on Apply.
- **Safe trailing omissions (quiet while typing at end-of-input, silently auto-closed on Apply)**: missing final closing `)` or closing `"` at end-of-input on an otherwise valid query auto-closes cleanly when applied, storing the canonical balanced/quoted string in `store.paletteQuery`.
- **Empty section wrappers (`Filters:()`, `Sorts:()`, `筛选:()`, `排序:()`)**: quiet while editing inside; treated as empty/no-op on Apply rather than a hard error.

### 6.3 Diagnostic Strip & Blocked Apply Behavior

- Keep the input bar clean with no status dot and no amber warning banner during normal typing.
- Render a compact single-line diagnostic strip directly below the input bar (between input and listbox) only when one or more live hard syntax errors exist, displaying one concise actionable message prioritized by the error span nearest the caret (falling back to the first error left-to-right), plus a subtle `+{count}` badge when additional errors exist.
- While hard syntax errors exist, hide the top-right match count badge and preview Mod rows (preventing misleading partial counts) and disable `Apply Query`, while keeping facet/value/sort completions functional whenever the caret sits in a valid completable slot.
- Pressing `Enter` when Apply is blocked keeps the palette open, leaves `store.paletteQuery` untouched, emphasizes the diagnostic strip (honoring `prefers-reduced-motion` and `data-motion="reduce"`), and moves the caret to the offending error span if not already there.

---

## 7. Footer Hints, Settings Shortcuts & Bilingual Copy

### 7.1 Dynamic Footer Hints (`getPaletteKeyHints`) & Settings Sync

- Remove `→` from Fill hints (`Tab` is the sole fill key) and remove `Backspace Back`.
- Render context-minimal footer hints:
  - `↑` `↓` `Navigate` / `导航` when `itemCount > 1`.
  - `Tab` `Fill` / `填充` on fillable items; `Tab` / `⇧Tab` `Switch variant` / `切换组合` while a `Query Variants` ring is active; `Tab` `Exit quotes` / `跳出引号` on zero-match text inside quotes; hidden on `Apply Query` and preview `Mod` rows.
  - `Enter` with context-aware label: `Open` / `打开` on facet/sort headers, `Apply` / `应用` on values, sort directions, variants, `Apply Query`, and root fallback filter, `Open link` / `打开链接` on `Mod` rows, `Run` / `运行` on Actions, and `Jump to error` / `定位错误` when Apply is blocked by hard syntax errors.
  - Platform-aware unit delete (`Ctrl+⌫` on Windows/Linux, `⌥⌫` on macOS, label `Delete unit` / `删除整项`) rendered only when the caret sits at a deletable unit boundary.
  - `Esc` `Close` / `关闭`.
- Keep Undo/Redo out of the footer to avoid clutter. Mirror `Ctrl+⌫` / `⌥⌫` (unit delete) and `Ctrl+Z` / `⌘Z` + `Ctrl+Shift+Z` / `⌘⇧Z` (undo/redo) in `SettingsModal` (`settings.subKeybindingsPalette`).

### 7.2 Footer Trail & Empty Input Placeholder

- Right-side footer syntax cue (`palette.booleanHint`): `Support NOT / AND / OR` (`en`) and `支持NOT／AND／OR` (`zh-CN`).
- Empty input placeholder: single Crowdin-friendly template `Type {key} for hints` (`en`) / `输入{key}获取提示` (`zh-CN`) split at `{key}` inside `CommandPalette.svelte` so `:` renders inside an inline `<kbd>` chip matching shortcut keycap styling, falling back cleanly to plain `:` text when `<kbd>` badges hide under `@media (pointer: coarse)` while keeping plain accessible `aria-label` text.

### 7.3 Locked Bilingual Copy Tables

| Surface                             | `en`                      | `zh-CN`                |
| ----------------------------------- | ------------------------- | ---------------------- |
| Variant group heading               | `Query Variants`          | `逻辑组合`             |
| `NOT A AND B` (`M1` default)        | `exclude A and include B` | `排除 A 且包含 B`      |
| `NOT (A OR B)` (`M1`)               | `exclude A and B`         | `排除 A 和 B`          |
| `NOT A OR B` (`M1`)                 | `exclude A or include B`  | `排除 A 或包含 B`      |
| `NOT (A AND B)` (`M1`, cross-field) | `exclude (A and B)`       | `排除（A 且 B）`       |
| `A AND B` (`M1`)                    | `include A and B`         | `包含 A 且 B`          |
| `A OR B` (`M1`)                     | `include A or B`          | `包含 A 或 B`          |
| Root bare-text fallback             | `Filter by Mod:"{text}"`  | `按模组筛选："{text}"` |

Diagnostic strip fix-first messages (strict key and `{placeholders}` parity in `src/i18n/locales/{en,zh-CN}/ui.json`):

| Condition | `en` | `zh-CN` |
| --- | --- | --- |
| Dropped negation prefix (`-`, `!`) | `Use NOT instead of "{op}"` | `请用 NOT 代替 "{op}"` |
| Dropped binary operator (`&&`, `\|\|`) | `Use AND / OR instead of "{op}"` | `请用 AND / OR 代替 "{op}"` |
| Single-quoted string literal | `Use double quotes "..." instead of single quotes` | `请用双引号 "..." 代替单引号` |
| Unquoted non-wildcard filter value | `Wrap value in double quotes "..."` | `请用双引号 "..." 包裹值` |
| Unknown filter facet key | `Unknown facet "{key}"` | `未知筛选条件 "{key}"` |
| Unknown sort field key | `Unknown sort field "{key}"` | `未知排序字段 "{key}"` |
| Invalid sort direction | `Invalid sort direction "{value}" — use ASC or DESC` | `无效排序方向 "{value}"，请用升序或降序` |
| Extra unmatched `)` | `Unmatched ")"` | `多余的 ")"` |
| Interior unclosed quote | `Unclosed quote "` | `缺少闭合双引号 "` |
| Dangling/consecutive/boundary operator | `Incomplete expression near "{op}"` | `"{op}" 附近缺少条件` |
| Bare non-facet word in filter section | `Specify a facet before "{word}"` | `请在 "{word}" 前指定筛选条件` |
| Empty quoted value left after edit | `Empty value for {key}:` | `{key}: 缺少筛选值` |

---

## 8. Implementation & Documentation Sync Checklist

- Update `DESIGN.md` in the implementation PR (deferred from spec authoring so `DESIGN.md` matches shipped code): replace `SPEC-0004` references with `SPEC-0010`, document `.queryTokenValueKeyword`, paint-only `.queryTokenError`, compact single-line diagnostic strip, `<kbd>:</kbd>` empty placeholder, and Formula-first `M1` subgrid `Query Variants` rows; verify with `pnpm design:lint`.
- Add/update focused Vitest suites covering `src/domain/query/*.ts` (`tests/domain/query.test.ts`), `src/ui/query/highlightSegments.ts` and `highlightErrors.ts` (`tests/ui/query/highlight.test.ts`), `src/ui/commandPalette/*.ts` (`tests/ui/commandPalette/commandPalette.test.ts`), and locale fixture/parity checks (`tests/fixtures/i18nCatalogs.ts`, `tests/i18n/`).
- Run `pnpm verify` (`pnpm check && pnpm test && pnpm build`) and smoke the Command Palette interactively in a real browser via `pnpm dev` across desktop/narrow widths, light/dark themes, reduced motion, and both `en` and `zh-CN` locales.
