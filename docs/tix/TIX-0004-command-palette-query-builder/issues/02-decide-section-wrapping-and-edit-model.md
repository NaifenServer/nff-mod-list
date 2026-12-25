---
id: 02
title: Decide query section wrapping and cursor-local edit model
label: wayfinder:grilling
status: closed
assignee: user+agent
blocked_by: []
---

## Question

Re-evaluate the `Filters:(...)` / `Sorts:(...)` wrapping and whole-query rewriting model from `SPEC-0004` (`retargetQueryItem` and `buildNextFilterQuery`): (1) whether completing a filter should still auto-wrap immediately into `Filters:(...)`, stay flat until `Sorts:(...)` is present, or follow another section boundary rule; (2) whether picking a facet or value should rewrite and regroup the entire query (canonical `(Field:A OR Field:B)` regrouping) or perform predictable cursor-local insertions/replacements that never disturb existing `NOT` clauses, parentheses, or mid-query edits; and (3) where the caret should land after completing a facet, value, or sort clause.

## Resolution

- **Immediate `Filters:(...)` and `Sorts:(...)` section wrapping**: Keep `SPEC-0004` immediate wrapping so completing any filter facet or value lives inside `Filters:(...)` (for example, `Filters:(Server:"NCraft")`) and completing a sort field or direction lives inside `Sorts:(...)` (for example, `Sorts:(Name:ASC)`). Emit only non-empty sections, ordered `Filters:(...)` before `Sorts:(...)`, joined by `AND`.
- **Single-section routing with strictly cursor-local inner edits**: Maintain at most one `Filters:(...)` section and one `Sorts:(...)` section, while replacing whole-query re-parsing and canonical regrouping (`retargetQueryItem` and `buildNextFilterQuery`) with strictly cursor-local edits inside each section. Completing a facet or value replaces only the active token span at the caret and inserts locally, never reordering, flattening, or rewriting earlier clauses, manual parentheses, or `NOT` groups. Cross-section completions (for example, picking a sort while inside `Filters:(...)`) remove only the active incomplete trigger token at the caret, preserve the rest of `Filters:(...)` verbatim, and create or focus `Sorts:(...)`.
- **Smart same-field connector defaults with precedence-safe local parenthesizing**: Cross-field positive appends insert `AND`. Same-field positive appends on multi-valued facets (`Side:`, `Category:`, `Mod:`, `Plugin:`) default to `AND` and offer `OR` as a selectable variant hint in query preview. Same-field positive appends on `Server:` default to `OR` (since each row belongs to only one server, making `Server:"A" AND Server:"B"` empty) and locally wrap only that adjacent `Server:` pair (or adjacent `Server:` `OR` group) in parentheses — `(Server:"A" OR Server:"B")` — so `AND` > `OR` precedence never breaks when combined with other facets, without touching any other part of the query. Post-`NOT` appends follow the [Decide boolean operator and NOT negation semantics](./01-decide-boolean-operators-and-negation.md) contract (default `AND` plus query-preview variant hints).
- **Unquoted `Sorts:(...)` keywords and single-sort replacement**: Keep sort directions unquoted (`Sorts:(Name:ASC)`, `Sorts:(Side:DESC)`, plus localized aliases) because they are fixed keywords rather than search strings. Picking a new sort replaces the existing sort inside `Sorts:(...)` instead of appending redundant `AND` sort clauses.
- **Caret placement with no trailing space**: Completing a facet prefix places the caret directly after `:` inside the section (`Filters:(Server:|)`). Completing a facet value or sort clause places the caret immediately after the closing quote (or `*` wildcard or direction keyword) with no trailing space, remaining at the local edit point inside the section (`Filters:(Server:"NCraft"|)`, `Filters:(Mod:*|)`, `Sorts:(Name:ASC|)`, or mid-query `Filters:(NOT (Server:"NCraft"|) AND Side:"Client")`) rather than jumping to the end of `Filters:(...)`. Typing `:` immediately triggers the next command hint, typing Space starts an explicit boolean operator, and `<Backspace>` lands directly on the completed unit.
