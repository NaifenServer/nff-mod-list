# SPEC-0004: Command Palette Query Sections

**Status:** Superseded by [SPEC-0010](SPEC-0010-command-palette-query-builder.md) **Related:** [SPEC-0001](SPEC-0001-nff-mod-list.md), [ADR-0010](../adr/ADR-0010-strict-query-grammar-and-cursor-local-palette-editing.md), [GLOSSARY.md](../../GLOSSARY.md)

---

## 1. Scope

The command palette is the interactive query builder for search, filter, and sort directives. Filters and sorts are separate query sections so a filter expression can never be read as a sort or the reverse.

## 2. Query Grammar

- `Filters:(<query>)` contains a filter expression using the existing field aliases, quotes, parentheses, and boolean operators (`AND`/`&&`, `OR`/`||`, and `NOT`, all case-insensitive; `-term` also negates).
- `Server:` matches server names or IDs (`Server:<name>`) and falls back to side aliases (`Server:<side>`) when the value resolves to a side tag.
- `Sorts:(<sort-spec>)` contains one or more `Field:Direction` clauses, separated by `AND` or `&&`.
- Recognized sort fields are `Name`/`名称` and `Side`/`端侧`/`端测`; recognized directions are `ASC`/`升序`/`升` and `DSC`/`DESC`/`降序`/`降`.
- Section keywords accept `Filters`/`Filter`/`过滤器`/`筛选` and `Sorts`/`Sort`/`排序`, with ASCII or full-width colons and optional spaces before `(`.
- The last valid sort clause wins. An empty `Filters:()` matches everything and contributes no predicate.
- Legacy ungrouped filter queries keep working. Text outside sections is filter text; sections are always combined with `AND`, never `OR`.
- An unclosed section runs to the end of the input while the user is still typing.

## 3. Palette Behavior

- Filter facets and values fill a `Filters:(...)` section; sort fields and directions fill a `Sorts:(...)` section.
- The builder emits only non-empty sections, with `Filters` before `Sorts`, joined by `AND`.
- Filling a section places the caret inside the target parentheses, immediately after the filled content, so the next completion can extend the same section.
- Palette edits stay local to the palette draft; typing, completing, or selecting values never writes `store.paletteQuery`, `store.searchQuery`, or changes the background list.
- The query input wraps and grows with its content so the full expression stays visible instead of scrolling horizontally.
- ArrowUp/ArrowDown move the caret between query lines first; at the first or last query line they move the result selection instead.
- A completed query previews matching mods across all matching servers and includes an Apply Query row. Executing Apply Query sets `store.paletteQuery` (never `store.searchQuery` or `store.filterViewSearch`), opens the cross-server Filter View, and closes the palette.
- Preview results apply the active side and category filters (`sideFilters`, `categoryFilters`), which remain preserved across both preview and the Filter View; without a `Sorts` section they follow the toolbar sort.
- Filter View renders matched results inside collapsible per-server cards, supports cross-server TXT/Markdown export, and stays accessible from a Sidebar Filter View row displaying `matched/total` counts with zero-match dimming when `total > 0` and `matched === 0`.
- Choosing a server value fills its filter clause; targeting one or more servers scopes facet suggestions (`Side`, `Category`, `Mod`, `Plugin`) to those servers, and applying the query opens the Filter View grouped by matched server without transferring the query string into any list search bar.
- A bare `Side:`/`端侧:` token shows filter values only; inside `Sorts:(...)` it shows sort directions only.
- Smart `:` / `：` command hints trigger at token boundaries (including immediately after `)` or a closed quote) and after completed clauses inside or outside sections whenever they do not conflict with an open quote, key-value separator, or a matching candidate value.
- Multi-clause `Sorts:(...)` editing keeps direction hints on trailing clauses and preserves earlier valid sort clauses across cross-section completions.

## 4. Highlighting

- Query tokens are painted by semantic bucket: section keyword, field specifier, boolean operator, and parenthesis. Values remain plain.
- Each painted token carries a palette index, and adjacent painted tokens never share the same index.
- Every painted token keeps a visible filled background, and its inset border reuses that exact fill so no separate outline appears.
- The token containing the caret switches to a brighter fill.
- When the caret touches a parenthesis, both it and its matching pair switch to the brighter fill.
- Decoration uses paint-only properties so the mirror layer keeps the exact glyph advance of the input.
