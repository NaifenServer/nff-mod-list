---
status: accepted
---

# ADR-0010: Strict Query Grammar and Cursor-Local Command Palette Editing

Related: [SPEC-0010](../spec/SPEC-0010-command-palette-query-builder.md), [SPEC-0004](../spec/SPEC-0004-command-palette-query-sections.md), [TIX-0004](../tix/TIX-0004-command-palette-query-builder/map.md), [GLOSSARY.md](../../GLOSSARY.md)

Replace the permissive legacy Command Palette query grammar and whole-query canonical regrouping with four coupled contracts: (1) canonical English-only boolean operators (`NOT`, `AND`, `OR` with precedence `()` > `NOT` > `AND` > `OR`), dropping `-`, `!`, `&&`, and `||`; (2) strict `Facet:"value"` predicates with double quotes required on all non-wildcard values (`Mod:*` and `Plugin:*` exempt) and no bare `text` query nodes, paired with auto-inserted `""` on facet completion; (3) strictly cursor-local edits inside at most one filter section and one sort section (localized as `Filters:(...)`/`Sorts:(...)` in `en` and `筛选:(...)`/`排序:(...)` in `zh-CN`) with `Query Variants` rings for ambiguous post-`NOT` and multi-valued same-field combinations; and (4) a strict keyboard modifier split where plain `Backspace` always deletes one character while `Ctrl+Backspace` / `Option+Backspace` performs step-by-step structured unit deletion, `ArrowRight` is pure caret movement, and `Tab` is the sole non-executing completion key.

## Considered Options

- **Retaining permissive operator aliases (`-`, `!`, `&&`, `||`) and unquoted/bare text predicates**: Rejected because bare text and `-` collided with mod names containing `not`, colons (`Create: Steam 'n' Rails`), apostrophes, and hyphens, causing `NOT` at root to fall through to text search and producing ambiguous operator precedence.
- **Whole-query canonical regrouping (`retargetQueryItem` / `buildNextFilterQuery`)**: Rejected because re-parsing and regrouping the entire query broke precedence across `NOT` boundaries (producing `NOT Server:A OR Server:B`), destroyed manual parentheses, and made mid-query edits unpredictable.
- **Plain `Backspace` auto-deleting structured units and collapsing wrappers**: Rejected because mixing single-character editing with automatic unit/wrapper deletion on plain `Backspace` caused unexpected jumps when editing typos; splitting plain `Backspace` (1-char) from `Ctrl+Backspace` / `Option+Backspace` (unit delete) plus session undo/redo keeps both workflows predictable.
- **Synthetic `"Auto-quote free-typed value"` dropdown rows**: Rejected after prototype feel-testing (`temp/command-palette-query-builder.prototype.html`) because synthetic rows cluttered value pickers and clashed with literal colons in mod names; auto-inserting `""` on facet fill with quote overtype (`"`) and zero-match exit/auto-quote recovery solved free-typed substrings cleanly.

## Consequences

- Supersedes [SPEC-0004](../spec/SPEC-0004-command-palette-query-sections.md) with [SPEC-0010](../spec/SPEC-0010-command-palette-query-builder.md).
- Legacy unquoted filter syntax, bare text nodes, `-`/`!` prefixes, `&&`/`||`, and single-quoted `'...'` values become explicit syntax errors surfaced via paint-only `.queryTokenError` highlights and a caret-nearest diagnostic strip rather than silently misparsing.
- Both English and Simplified Chinese section wrappers, facet keys, sort fields, and sort directions parse and highlight interchangeably while emitting locale-native wrappers (`Filters`/`Sorts` in `en`, `筛选`/`排序` in `zh-CN`) and canonical English `NOT`/`AND`/`OR` operators.
- Existing `PublishedCatalog` (`schemaVersion: 1`), `FilterQueryBar` display-only behavior, and `FilterView` cross-server result surfaces remain unchanged.
