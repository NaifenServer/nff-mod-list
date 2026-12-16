import {
  computeAvailableCategories,
  computeSideCounts,
  evaluateCrossServerQuery,
  filterCrossServerEntries,
  getBestModLink,
  sortCrossServerEntries,
} from "../../domain/catalog.js";
import {
  extractServerTargetsFromQuery,
  findQuerySections,
  hasStructuredPredicates,
  parseQueryPlan,
  parseSearchQuery,
  type QueryNode,
  type QueryPlan,
  type QuerySection,
  type QuerySectionKind,
  resolveCommandCategoryAlias,
  resolveQueryField,
  resolveSideAlias,
  resolveSortDirection,
  resolveSortField,
} from "../../domain/query.js";
import {
  type ActiveSortField,
  FILTER_FACET_ORDER,
  type FilterFacet,
  type Locale,
  type ModItem,
  normalizeCategoryKey,
  type ServerCatalog,
  SIDE_FACET_ORDER,
  type SideTag,
  SORT_FIELD_ORDER,
  type SortDir,
  type SortField,
  type ThemeMode,
} from "../../domain/schema.js";
import { type MessageKey, t, translateSideTag, translateTheme } from "../../i18n/index.js";

export type PaletteMode =
  | "root"
  | "actions"
  | "sorts"
  | "filters"
  | "filter-values"
  | "query"
  | "search";

export type PaletteActionId =
  | "reset-filters"
  | "copy-port"
  | "export-txt"
  | "export-markdown"
  | "open-settings"
  | "cycle-theme";

export type PaletteItemKind = "action" | "sort" | "filter-facet" | "filter-value" | "mod";

export type PaletteFillRule = "none" | "facet-colon" | "facet-value" | "primary" | "query";

export type PaletteExecuteOp =
  | { type: "fill"; nextInput: string; caret?: number }
  | { type: "action"; action: PaletteActionId }
  | { type: "set-sort"; field: ActiveSortField; dir: SortDir }
  | { type: "toggle-side"; side: SideTag }
  | { type: "toggle-category"; category: string }
  | { type: "select-server"; serverId: string }
  | { type: "apply-query"; query: string; serverId?: string }
  | { type: "open-mod"; mod: ModItem };

export interface PaletteItem {
  id: string;
  groupId: string;
  kind: PaletteItemKind;
  /** Rendered with `text-foreground`; also the target for Tab / ArrowRight fill. */
  primaryText: string;
  /** Optional muted secondary label (`text-muted-foreground`); never filled by Tab / ArrowRight. */
  secondaryText?: string;
  badgeText?: string;
  active?: boolean;
  disabled?: boolean;
  iconKey:
    | "actions"
    | "sorts"
    | "filters"
    | "reset"
    | "copy"
    | "export-txt"
    | "export-md"
    | "settings"
    | "theme"
    | "sort"
    | "server"
    | "side"
    | "category"
    | "mod"
    | "plugin"
    | "query";
  fillRule: PaletteFillRule;
  /** Explicit value inserted on Tab/→ when fillRule is `facet-value` or `primary`. */
  fillValue?: string;
  /** Caret offset to restore after a `query` fill. */
  fillCaret?: number;
  execute: PaletteExecuteOp;
}

export interface PaletteGroup {
  id: string;
  heading: string;
  items: PaletteItem[];
}

export interface PaletteContextInput {
  inputValue: string;
  /** Cursor offset used to decide which Filters/Sorts section is being edited. */
  caret?: number;
  /** Internal marker while a section's inner text is being built. */
  section?: QuerySectionKind;
  locale: Locale;
  servers: readonly ServerCatalog[];
  activeServer: ServerCatalog | null;
  sideFilters: readonly SideTag[];
  sideCounts: Record<SideTag, number>;
  categoryFilters: readonly string[];
  availableCategories: ReadonlyArray<{ id: string; label: string; count: number }>;
  sortBy: SortField;
  sortDir: SortDir;
  theme: ThemeMode;
  filteredCount: number;
}

export interface PaletteModelResult {
  mode: PaletteMode;
  activeFacet: FilterFacet | null;
  groups: PaletteGroup[];
  items: PaletteItem[];
  matchedModsCount: number;
}

export interface PaletteKeyHint {
  id: string;
  keys: string[];
  label: string;
}

const FACET_LABEL_KEYS: Record<FilterFacet, MessageKey> = {
  server: "palette.facetServer",
  side: "sidebar.side",
  category: "palette.facetCategory",
  mod: "export.kindMod",
  plugin: "export.kindPlugin",
};

const SORT_FIELD_LABEL_KEYS: Record<ActiveSortField, MessageKey> = {
  name: "toolbar.sortName",
  side: "toolbar.sortSide",
};

const SORT_DIRECTION_LABEL_KEYS: Record<SortDir, MessageKey> = {
  asc: "palette.sortAsc",
  desc: "palette.sortDesc",
};

const SECTION_HEADING_KEYS: Record<"actions" | "sorts" | "filters", MessageKey> = {
  actions: "palette.actions",
  sorts: "palette.sorts",
  filters: "palette.filters",
};

function facetLabel(locale: Locale, facet: FilterFacet): string {
  return t(locale, FACET_LABEL_KEYS[facet]);
}

function sortFieldLabel(locale: Locale, field: ActiveSortField): string {
  return t(locale, SORT_FIELD_LABEL_KEYS[field]);
}

function sortDirectionLabel(locale: Locale, dir: SortDir): string {
  return t(locale, SORT_DIRECTION_LABEL_KEYS[dir]);
}

interface ActiveSegment {
  prefixBefore: string;
  segment: string;
}

function isEscapedAt(text: string, index: number): boolean {
  let backslashes = 0;
  for (let i = index - 1; i >= 0 && text[i] === "\\"; i -= 1) {
    backslashes += 1;
  }
  return backslashes % 2 === 1;
}

function isInsideOpenQuote(text: string): boolean {
  let quote: string | null = null;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\" && i + 1 < text.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    }
  }
  return quote !== null;
}

function unquoteValue(value: string): { text: string; quoted: boolean; closed: boolean } {
  const trimmed = value.trim();
  if (!trimmed.startsWith('"') && !trimmed.startsWith("'")) {
    return { text: trimmed, quoted: false, closed: true };
  }
  const quote = trimmed[0];
  if (trimmed.length >= 2 && trimmed.endsWith(quote) && !isEscapedAt(trimmed, trimmed.length - 1)) {
    return { text: trimmed.slice(1, -1), quoted: true, closed: true };
  }
  return { text: trimmed.slice(1), quoted: true, closed: false };
}

function findLastUnquotedColon(text: string): number {
  let quote: string | null = null;
  let last = -1;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quote) {
      if (ch === "\\" && i + 1 < text.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (ch === ":" || ch === "：") {
      last = i;
    }
  }
  return last;
}

function isRecognizedKey(key: string): boolean {
  return (
    resolveQueryField(key) !== null ||
    resolveSortField(key) !== null ||
    resolveCommandCategoryAlias(key) !== null
  );
}

function splitActiveSegment(input: string): ActiveSegment {
  if (!input) return { prefixBefore: "", segment: "" };

  let quote: string | null = null;
  let lastBoundary = -1;
  for (let i = 0; i < input.length; i += 1) {
    const ch = input[i];
    if (quote) {
      if (ch === "\\" && i + 1 < input.length) {
        i += 1;
        continue;
      }
      if (ch === quote) quote = null;
    } else if (ch === '"' || ch === "'") {
      quote = ch;
    } else if (/\s/.test(ch) || ch === "(" || ch === ")") {
      lastBoundary = i;
    }
  }

  if (quote === null && /\s$/.test(input)) {
    const trailingMatch = /^(.*?)([^\s:：()]+[:：]\s+)$/.exec(input);
    if (trailingMatch) {
      const prefixCandidate = trailingMatch[1];
      const keyToken = trailingMatch[2];
      const colonIdx = findFirstColonIndex(keyToken);
      const rawKey = colonIdx > 0 ? keyToken.slice(0, colonIdx) : "";
      const boundaryOk = prefixCandidate.length === 0 || /[\s()]$/.test(prefixCandidate);
      if (boundaryOk && isRecognizedKey(rawKey)) {
        return { prefixBefore: prefixCandidate, segment: keyToken };
      }
    }
    return { prefixBefore: input, segment: "" };
  }

  const start = lastBoundary + 1;
  const prefixBefore = input.slice(0, start);
  const segment = input.slice(start);

  if (lastBoundary >= 0 && /\s/.test(input[lastBoundary])) {
    const colonSpaceMatch = /^(.*?)([^\s:：()]+[:：]\s+)$/.exec(prefixBefore);
    if (colonSpaceMatch) {
      const earlierPrefix = colonSpaceMatch[1];
      const keyAndSpace = colonSpaceMatch[2];
      const colonIdx = findFirstColonIndex(keyAndSpace);
      const rawKey = colonIdx > 0 ? keyAndSpace.slice(0, colonIdx) : "";
      const boundaryOk = earlierPrefix.length === 0 || /[\s()]$/.test(earlierPrefix);
      if (boundaryOk && isRecognizedKey(rawKey)) {
        return {
          prefixBefore: earlierPrefix,
          segment: `${keyAndSpace}${segment}`,
        };
      }
    }
  }

  return { prefixBefore, segment };
}

interface QuerySectionsView {
  filters: string;
  sorts: string;
  active: QuerySection | null;
}

function clampCaret(input: string, caret: number | undefined): number {
  return Math.min(Math.max(caret ?? input.length, 0), input.length);
}

function appendFilterClause(existing: string, clause: string): string {
  const base = existing.trim();
  if (!base) return clause.trim();
  if (/(?:AND|OR)$/i.test(base) || /[:：]$/.test(base)) return `${base} ${clause.trim()}`;
  return `${base} AND ${clause.trim()}`;
}

function stripOuterParens(value: string): string {
  if (!value.startsWith("(") || !value.endsWith(")")) return value;
  let depth = 0;
  let inQuote: string | null = null;
  for (let i = 0; i < value.length; i += 1) {
    const ch = value[i];
    if (inQuote) {
      if (ch === inQuote) inQuote = null;
    } else if (ch === '"' || ch === "'") {
      inQuote = ch;
    } else if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0 && i < value.length - 1) return value;
    }
  }
  return value.slice(1, -1);
}

function appendFilterQueryClause(existing: string, key: string, value: string): string {
  const prefix = existing.trim();
  if (!prefix) return `${key}:${formatQueryValue(value)}`;

  // Keep a facet prompt (`key:`) at the end when the field already lives in an earlier group
  // so the caret lands inside `key:` rather than mid-expression; picking a value regroups later.
  if (value === "") {
    const parsed = parseSearchQuery(prefix);
    const newField = resolveQueryField(key);
    if (parsed && newField !== null) {
      const { clauses, pure } = scanFieldClauses(parsed);
      if (pure) {
        const uniqueFields: FilterFacet[] = [];
        for (const node of clauses) {
          if (!uniqueFields.includes(node.field)) uniqueFields.push(node.field);
        }
        if (
          uniqueFields.length > 1 &&
          uniqueFields.includes(newField) &&
          uniqueFields[uniqueFields.length - 1] !== newField
        ) {
          return `${prefix} AND ${key}:`;
        }
      }
    }
  }

  return stripOuterParens(buildNextFilterQuery(prefix, key, value).trim());
}

function readQuerySectionsView(input: string, caret: number | undefined): QuerySectionsView {
  const sections = findQuerySections(input);
  const active =
    [...sections].reverse().find((section) => {
      const pos = clampCaret(input, caret);
      return pos >= section.contentStart && pos <= section.contentEnd;
    }) ?? null;

  let filterText = "";
  let cursor = 0;
  for (const section of sections) {
    filterText += input.slice(cursor, section.start);
    if (section.kind === "filters") {
      filterText += ` ${input.slice(section.contentStart, section.contentEnd)} `;
    }
    cursor = section.end;
  }
  filterText += input.slice(cursor);
  filterText = filterText
    .replace(/\s+/g, " ")
    .trim()
    .replace(/^(?:AND|OR)\s+/i, "")
    .replace(/\s+(?:AND|OR)$/i, "")
    .trim();

  const sorts = sections
    .filter((section) => section.kind === "sorts")
    .map((section) => input.slice(section.contentStart, section.contentEnd).trim())
    .filter(Boolean)
    .at(-1);

  return {
    filters: filterText,
    sorts: sorts ?? "",
    active,
  };
}

function renderQuerySections(filters: string, sorts: string): string {
  const parts: string[] = [];
  if (filters.trim()) parts.push(`Filters:(${filters.trim()})`);
  if (sorts.trim()) parts.push(`Sorts:(${sorts.trim()})`);
  return parts.join(" AND ");
}

function editQuerySections(
  input: string,
  caret: number | undefined,
  kind: QuerySectionKind,
  content: string,
  mode: "replace" | "append",
): { nextInput: string; caret: number } {
  const view = readQuerySectionsView(input, caret);
  let filters = view.filters;
  let sorts = view.sorts;

  if (kind === "filters") {
    filters = mode === "append" ? appendFilterClause(filters, content) : content;
    if (view.active?.kind === "sorts" && !parseQueryPlan(`Sorts:(${sorts})`).sort) sorts = "";
  } else {
    sorts = content;
  }

  const nextInput = renderQuerySections(filters, sorts);
  const target = [...findQuerySections(nextInput)]
    .reverse()
    .find((section) => section.kind === kind);
  return {
    nextInput,
    caret: target ? target.contentEnd : nextInput.length,
  };
}

function findFirstColonIndex(value: string): number {
  const ascii = value.indexOf(":");
  const full = value.indexOf("：");
  if (ascii === -1) return full;
  if (full === -1) return ascii;
  return Math.min(ascii, full);
}

function formatQueryValue(value: string): string {
  return /\s/.test(value) ? `"${value}"` : value;
}

function matchesSearchTerms(term: string, candidates: readonly string[]): boolean {
  const q = term.trim().toLowerCase();
  if (!q) return true;
  return candidates.some((c) => c.toLowerCase().includes(q));
}

type FieldClauseNode = Extract<QueryNode, { type: "field" }>;

/** Flattens a parsed query into field clauses (document order) and reports tree purity. */
function scanFieldClauses(node: QueryNode): { clauses: FieldClauseNode[]; pure: boolean } {
  const clauses: FieldClauseNode[] = [];
  const visit = (current: QueryNode): boolean => {
    switch (current.type) {
      case "field":
        clauses.push(current);
        return true;
      case "and":
      case "or": {
        const leftPure = visit(current.left);
        const rightPure = visit(current.right);
        return leftPure && rightPure;
      }
      case "not":
        visit(current.operand);
        return false;
      case "text":
        return false;
    }
  };
  const pure = visit(node);
  return { clauses, pure };
}

/**
 * Appends a `field:value` clause to `prefixBefore`, inserting the connector the palette's Tab
 * completion and facet clicks must agree on. Pure field trees are regrouped canonically:
 * same-field clauses OR'd inside parentheses, groups AND'd in first-appearance order.
 */
export function buildNextFilterQuery(
  prefixBefore: string,
  rawKey: string,
  rawValue: string,
): string {
  const clause = `${rawKey}:${formatQueryValue(rawValue)}`;
  const trimmed = prefixBefore.trim();
  if (!trimmed) return `${clause} `;
  if (!isInsideOpenQuote(trimmed) && /(?:^|[\s(])NOT$/i.test(trimmed)) {
    return `${trimmed} ${clause} `;
  }

  const parsed = parseSearchQuery(trimmed);
  if (!parsed) return `${trimmed} ${clause} `;

  const { clauses, pure } = scanFieldClauses(parsed);
  const newField = resolveQueryField(rawKey);

  if (!pure) {
    const last = clauses[clauses.length - 1];
    if (!last) return `${trimmed} ${clause} `;
    const connector = newField !== null && last.field === newField ? "OR" : "AND";
    return `${trimmed} ${connector} ${clause} `;
  }

  const groups: Array<{ field: FilterFacet | null; clauses: string[] }> = [];
  for (const node of clauses) {
    let group = groups.find((entry) => entry.field === node.field);
    if (!group) {
      group = { field: node.field, clauses: [] };
      groups.push(group);
    }
    group.clauses.push(`${node.rawKey}:${formatQueryValue(node.value)}`);
  }

  let target = groups.find((entry) => entry.field === newField);
  if (!target) {
    target = { field: newField, clauses: [] };
    groups.push(target);
  }
  target.clauses.push(clause);

  const parts = groups.map((entry) =>
    entry.clauses.length > 1 ? `(${entry.clauses.join(" OR ")})` : (entry.clauses[0] ?? ""),
  );
  return `${parts.join(" AND ")} `;
}

/** Section names a root filter term may match to reveal a whole group. */
const SECTION_SEARCH_ALIASES = {
  actions: ["action", "actions", "快捷操作"],
  sorts: ["sort", "sorts", "排序"],
  filters: ["filter", "filters", "过滤器"],
} as const;

function buildAvailableActions(ctx: PaletteContextInput, filterTerm: string): PaletteItem[] {
  const locale = ctx.locale;
  const resetLabel = t(locale, "list.resetFilters");
  const copyPortLabel = t(locale, "header.copyPortTooltip");
  const exportTextLabel = t(locale, "export.textTooltip");
  const exportMarkdownLabel = t(locale, "export.markdownTooltip");
  const settingsLabel = t(locale, "settings.open");
  const themeLabel = translateTheme(ctx.theme, locale);
  const cycleThemeLabel = t(locale, "palette.cycleTheme");
  const all: Array<{ item: PaletteItem; keywords: string[] }> = [
    {
      item: {
        id: "action:reset-filters",
        groupId: "actions",
        kind: "action",
        primaryText: resetLabel,
        iconKey: "reset",
        fillRule: "primary",
        fillValue: resetLabel,
        execute: { type: "action", action: "reset-filters" },
      },
      keywords: ["reset", "clear", "重置", "清空筛选", resetLabel],
    },
    ...(ctx.activeServer?.port != null
      ? [
          {
            item: {
              id: "action:copy-port",
              groupId: "actions",
              kind: "action" as const,
              primaryText: copyPortLabel,
              secondaryText: String(ctx.activeServer.port),
              iconKey: "copy" as const,
              fillRule: "primary" as const,
              fillValue: copyPortLabel,
              execute: { type: "action" as const, action: "copy-port" as const },
            },
            keywords: [
              "copy port",
              "port",
              "复制端口",
              String(ctx.activeServer.port),
              copyPortLabel,
            ],
          },
        ]
      : []),
    {
      item: {
        id: "action:export-txt",
        groupId: "actions",
        kind: "action",
        primaryText: exportTextLabel,
        badgeText: String(ctx.filteredCount),
        disabled: ctx.filteredCount === 0,
        iconKey: "export-txt",
        fillRule: "primary",
        fillValue: exportTextLabel,
        execute: { type: "action", action: "export-txt" },
      },
      keywords: ["export", "txt", "text", "导出", "文本", exportTextLabel],
    },
    {
      item: {
        id: "action:export-markdown",
        groupId: "actions",
        kind: "action",
        primaryText: exportMarkdownLabel,
        badgeText: String(ctx.filteredCount),
        disabled: ctx.filteredCount === 0,
        iconKey: "export-md",
        fillRule: "primary",
        fillValue: exportMarkdownLabel,
        execute: { type: "action", action: "export-markdown" },
      },
      keywords: ["export", "markdown", "md", "导出", exportMarkdownLabel],
    },
    {
      item: {
        id: "action:open-settings",
        groupId: "actions",
        kind: "action",
        primaryText: settingsLabel,
        iconKey: "settings",
        fillRule: "primary",
        fillValue: settingsLabel,
        execute: { type: "action", action: "open-settings" },
      },
      keywords: [
        "settings",
        "preferences",
        "layout",
        "language",
        "设置",
        "网页设置",
        settingsLabel,
      ],
    },
    {
      item: {
        id: "action:cycle-theme",
        groupId: "actions",
        kind: "action",
        primaryText: cycleThemeLabel,
        secondaryText: themeLabel,
        iconKey: "theme",
        fillRule: "primary",
        fillValue: cycleThemeLabel,
        execute: { type: "action", action: "cycle-theme" },
      },
      keywords: ["theme", "dark", "light", "auto", "主题", "深色", "浅色", themeLabel],
    },
  ];

  return all
    .filter(({ item, keywords }) => matchesSearchTerms(filterTerm, [item.primaryText, ...keywords]))
    .map(({ item }) => item);
}

function buildFacetColonFillMetadata(label: string, prefixBefore: string) {
  return {
    fillRule: "facet-colon" as const,
    fillValue: `${label}:`,
    execute: { type: "fill" as const, nextInput: `${prefixBefore}${label}:` },
  };
}

function buildSortItems(
  ctx: PaletteContextInput,
  prefixBefore: string,
  filterTerm: string,
): PaletteItem[] {
  const locale = ctx.locale;
  return SORT_FIELD_ORDER.filter((field) => {
    const label = sortFieldLabel(locale, field);
    const keywords = field === "name" ? ["name", "名称", label] : ["side", "端侧", "端测", label];
    return matchesSearchTerms(filterTerm, keywords);
  }).map((field) => {
    const label = sortFieldLabel(locale, field);
    const active = ctx.sortBy === field;
    const secondary = active
      ? t(locale, "palette.sortCurrent", { dir: sortDirectionLabel(locale, ctx.sortDir) })
      : undefined;
    return {
      id: `sort:${field}`,
      groupId: "sorts",
      kind: "sort" as const,
      primaryText: label,
      secondaryText: secondary,
      active,
      iconKey: "sort" as const,
      ...buildFacetColonFillMetadata(label, prefixBefore),
    };
  });
}

const SORT_FIELD_ALIASES: Record<ActiveSortField, readonly string[]> = {
  name: ["name", "名称"],
  side: ["side", "端侧", "端测"],
};

const SORT_DIRECTION_ALIASES: Record<SortDir, readonly string[]> = {
  asc: ["asc", "升序", "升"],
  desc: ["desc", "dsc", "降序", "降"],
};

interface SortCommandToken {
  key: string;
  term: string;
  field: ActiveSortField;
  exactDir: SortDir | null;
  dirMatches: SortDir[];
}

/** Parses `Name:ASC` / `名称:升序` into a sort field plus direction candidates. */
function parseSortCommandToken(input: string): SortCommandToken | null {
  if (/\s/.test(input)) return null;
  const colonIdx = findFirstColonIndex(input);
  if (colonIdx === -1) return null;
  const key = input.slice(0, colonIdx).trim();
  const term = input.slice(colonIdx + 1).trim();
  const keyLower = key.toLowerCase();
  const field = SORT_FIELD_ORDER.find((candidate) =>
    SORT_FIELD_ALIASES[candidate].some((alias) => alias.toLowerCase() === keyLower),
  );
  if (!field) return null;
  const termLower = term.toLowerCase();
  const dirMatches = (["asc", "desc"] as const).filter((dir) =>
    SORT_DIRECTION_ALIASES[dir].some((alias) =>
      termLower ? alias.toLowerCase().startsWith(termLower) : true,
    ),
  );
  const exactDir =
    (["asc", "desc"] as const).find((dir) =>
      SORT_DIRECTION_ALIASES[dir].some((alias) => alias.toLowerCase() === termLower),
    ) ?? null;
  return { key, term, field, exactDir, dirMatches };
}

function buildSortDirectionItems(
  ctx: PaletteContextInput,
  field: ActiveSortField,
  key: string,
  dirMatches: readonly SortDir[],
): PaletteItem[] {
  return dirMatches.map((dir) => {
    const dirLabel = sortDirectionLabel(ctx.locale, dir);
    return {
      id: `sort-dir:${field}:${dir}`,
      groupId: "sort-directions",
      kind: "sort",
      primaryText: dirLabel,
      secondaryText: `${key}:${dirLabel}`,
      active: ctx.sortBy === field && ctx.sortDir === dir,
      iconKey: "sort",
      fillRule: "primary",
      fillValue: `${key}:${dirLabel}`,
      execute: { type: "set-sort", field, dir },
    };
  });
}

function buildFilterFacetItems(
  ctx: PaletteContextInput,
  prefixBefore: string,
  filterTerm: string,
): PaletteItem[] {
  const facetKeywords: Record<FilterFacet, string[]> = {
    server: ["server", "服务器", "服"],
    side: ["side", "端侧", "端测", "端"],
    category: ["category", "分类", "类"],
    mod: ["mod", "模组"],
    plugin: ["plugin", "插件"],
  };

  return FILTER_FACET_ORDER.filter((facet) =>
    matchesSearchTerms(filterTerm, [facetLabel(ctx.locale, facet), ...facetKeywords[facet]]),
  ).map((facet) => {
    const label = facetLabel(ctx.locale, facet);
    let badgeText: string | undefined;
    if (facet === "server") badgeText = String(ctx.servers.length);
    else if (facet === "side") badgeText = String(SIDE_FACET_ORDER.length);
    else if (facet === "category") badgeText = String(ctx.availableCategories.length);
    else if (facet === "mod") {
      badgeText = String((ctx.activeServer?.mods ?? []).filter((m) => m.kind !== "plugin").length);
    } else if (facet === "plugin") {
      badgeText = String((ctx.activeServer?.mods ?? []).filter((m) => m.kind === "plugin").length);
    }

    return {
      id: `facet:${facet}`,
      groupId: "filters",
      kind: "filter-facet" as const,
      primaryText: label,
      badgeText,
      iconKey: facet,
      ...buildFacetColonFillMetadata(label, prefixBefore),
    };
  });
}

function buildFilterValueItems(
  ctx: PaletteContextInput,
  facet: FilterFacet,
  prefixBefore: string,
  rawKey: string,
  valueTerm: string,
): PaletteItem[] {
  const locale = ctx.locale;
  const hasPriorClauses = prefixBefore.trim().length > 0;
  const keyPrefix = rawKey.trim() || facetLabel(locale, facet);
  const makeNextQuery = (val: string): string => buildNextFilterQuery(prefixBefore, keyPrefix, val);

  if (facet === "server") {
    return ctx.servers
      .filter((srv) => matchesSearchTerms(valueTerm, [srv.name, srv.id, srv.loader, srv.mcVersion]))
      .map((srv) => {
        const nextQuery = makeNextQuery(srv.name);
        return {
          id: `value:server:${srv.id}`,
          groupId: "filter-values",
          kind: "filter-value" as const,
          primaryText: srv.name,
          secondaryText: `${srv.loader} / MC ${srv.mcVersion}`,
          badgeText: String(srv.mods.length),
          active: ctx.activeServer?.id === srv.id,
          iconKey: "server" as const,
          fillRule: "facet-value" as const,
          fillValue: srv.name,
          execute: hasPriorClauses
            ? { type: "fill" as const, nextInput: nextQuery }
            : { type: "select-server" as const, serverId: srv.id },
        };
      });
  }

  if (facet === "side") {
    return SIDE_FACET_ORDER.filter((side) =>
      matchesSearchTerms(valueTerm, [translateSideTag(side, locale), side]),
    ).map((side) => {
      const label = translateSideTag(side, locale);
      const nextQuery = makeNextQuery(label);
      return {
        id: `value:side:${side}`,
        groupId: "filter-values",
        kind: "filter-value" as const,
        primaryText: label,
        badgeText: String(ctx.sideCounts[side]),
        active: ctx.sideFilters.includes(side),
        iconKey: "side" as const,
        fillRule: "facet-value" as const,
        fillValue: label,
        execute: hasPriorClauses
          ? { type: "fill" as const, nextInput: nextQuery }
          : { type: "toggle-side" as const, side },
      };
    });
  }

  if (facet === "category") {
    return ctx.availableCategories
      .filter((cat) => matchesSearchTerms(valueTerm, [cat.label, cat.id]))
      .map((cat) => {
        const nextQuery = makeNextQuery(cat.label);
        return {
          id: `value:category:${cat.label}`,
          groupId: "filter-values",
          kind: "filter-value" as const,
          primaryText: cat.label,
          badgeText: String(cat.count),
          active: ctx.categoryFilters.includes(cat.id),
          iconKey: "category" as const,
          fillRule: "facet-value" as const,
          fillValue: cat.label,
          execute: hasPriorClauses
            ? { type: "fill" as const, nextInput: nextQuery }
            : { type: "toggle-category" as const, category: cat.id },
        };
      });
  }

  const targetKind = facet === "plugin" ? "plugin" : "mod";
  const allLabel = t(locale, targetKind === "plugin" ? "palette.allPlugins" : "palette.allMods");

  const mods = (ctx.activeServer?.mods ?? []).filter((m) =>
    targetKind === "plugin" ? m.kind === "plugin" : m.kind !== "plugin",
  );

  const items: PaletteItem[] = [];
  if (!valueTerm || matchesSearchTerms(valueTerm, [allLabel, "*"])) {
    const nextQuery = buildNextFilterQuery(prefixBefore, keyPrefix, "*");
    items.push({
      id: `value:${facet}:all`,
      groupId: "filter-values",
      kind: "filter-value",
      primaryText: allLabel,
      secondaryText: `${keyPrefix}:*`,
      badgeText: String(mods.length),
      iconKey: facet,
      fillRule: "facet-value",
      fillValue: "*",
      execute: { type: "fill", nextInput: nextQuery },
    });
  }

  const matchedMods = mods
    .filter((m) =>
      matchesSearchTerms(valueTerm, [
        m.nameZh ?? "",
        m.nameEn,
        m.modId,
        m.filename,
        ...m.categories,
      ]),
    )
    .slice(0, 40);

  for (const mod of matchedMods) {
    const item = buildModItem(mod, "filter-values", locale);
    const nextQuery = buildNextFilterQuery(prefixBefore, keyPrefix, item.primaryText);
    items.push({
      ...item,
      kind: "filter-value",
      fillRule: "facet-value",
      fillValue: item.primaryText,
      execute: { type: "fill", nextInput: nextQuery },
    });
  }
  return items;
}

function buildModItem(mod: ModItem, groupId: string, locale: Locale): PaletteItem {
  const best = getBestModLink(mod, locale);
  const primary = mod.nameZh ?? mod.nameEn;
  const secondary = mod.nameZh ? `${mod.nameEn} · v${mod.version}` : `v${mod.version}`;
  return {
    id: `mod:${mod.id}`,
    groupId,
    kind: "mod",
    primaryText: primary,
    secondaryText: secondary,
    badgeText: best.direct
      ? best.label
      : t(locale, "palette.searchSuffix", { platform: best.label }),
    iconKey: mod.kind === "plugin" ? "plugin" : "mod",
    fillRule: "primary",
    fillValue: primary,
    execute: { type: "open-mod", mod },
  };
}

function isResolvedFacetValue(
  ctx: PaletteContextInput,
  facet: FilterFacet,
  value: string,
): boolean {
  const { text, quoted, closed } = unquoteValue(value);
  if (!closed || !text) return false;
  const q = text.toLowerCase();
  if (facet === "side") {
    return resolveSideAlias(text) !== null;
  }
  if (facet === "server") {
    if (resolveSideAlias(text) !== null) return true;
    return ctx.servers.some((s) => s.name.toLowerCase() === q || s.id.toLowerCase() === q);
  }
  if (facet === "category") {
    const normalized = normalizeCategoryKey(text);
    return ctx.availableCategories.some(
      (c) =>
        c.label.toLowerCase() === q ||
        c.id.toLowerCase() === q ||
        normalizeCategoryKey(c.label) === normalized,
    );
  }
  if (facet === "mod" || facet === "plugin") {
    if (q === "*" || q === "all" || q === "全部" || q === "true") return true;
    if (quoted) return true;
    const targetKind = facet === "plugin" ? "plugin" : "mod";
    const mods = (ctx.activeServer?.mods ?? []).filter((m) =>
      targetKind === "plugin" ? m.kind === "plugin" : m.kind !== "plugin",
    );
    return mods.some(
      (m) =>
        m.nameZh?.toLowerCase() === q ||
        m.nameEn.toLowerCase() === q ||
        m.modId.toLowerCase() === q,
    );
  }
  return false;
}

function hasFacetValueCandidate(
  ctx: PaletteContextInput,
  facet: FilterFacet,
  rawValue: string,
): boolean {
  const { text } = unquoteValue(rawValue);
  if (!text) return false;
  if (facet === "side") {
    return SIDE_FACET_ORDER.some((side) =>
      matchesSearchTerms(text, [translateSideTag(side, ctx.locale), side]),
    );
  }
  if (facet === "server") {
    return ctx.servers.some((s) => matchesSearchTerms(text, [s.name, s.id, s.loader, s.mcVersion]));
  }
  if (facet === "category") {
    return ctx.availableCategories.some((c) => matchesSearchTerms(text, [c.label, c.id]));
  }
  const targetKind = facet === "plugin" ? "plugin" : "mod";
  const mods = (ctx.activeServer?.mods ?? []).filter((m) =>
    targetKind === "plugin" ? m.kind === "plugin" : m.kind !== "plugin",
  );
  return mods.some((m) =>
    matchesSearchTerms(text, [m.nameZh ?? "", m.nameEn, m.modId, m.filename, ...m.categories]),
  );
}

function withEffectiveServerContext(ctx: PaletteContextInput): PaletteContextInput {
  const filter = parseQueryPlan(ctx.inputValue).filter;
  const targets = filter ? extractServerTargetsFromQuery(filter, ctx.servers) : [];
  if (targets.length === 0) return ctx;
  if (targets.length === 1) {
    const target = targets[0];
    if (target.id === ctx.activeServer?.id) return ctx;
    return {
      ...ctx,
      activeServer: target,
      availableCategories: computeAvailableCategories(target.mods, ctx.locale),
      sideCounts: computeSideCounts(target.mods),
    };
  }
  const pooledMods = targets.flatMap((srv) => srv.mods);
  return {
    ...ctx,
    activeServer: {
      ...targets[0],
      id: targets.map((srv) => srv.id).join("+"),
      name: targets.map((srv) => srv.name).join(" + "),
      mods: pooledMods,
    },
    availableCategories: computeAvailableCategories(pooledMods, ctx.locale),
    sideCounts: computeSideCounts(pooledMods),
  };
}

interface TrailingColonHint {
  beforeHint: string;
  filterTerm: string;
  hintStart: number;
}

/**
 * Detects a non-conflicting `:` / `：` command trigger at the end of `text`:
 * - a leading colon on a new token (`:`, `:sor`, `Filters:(:)`, `Filters:(...):`)
 * - a colon immediately after a closed quote (`Server:"ISG 1.3":`)
 * - a colon immediately after a resolved `field:value` or `sort:dir` clause when no candidate
 *   value matches the extended string (e.g. `服务器:NFF原版生电服:` triggers, `模组:机械动力：` does not).
 */
function detectTrailingColonHint(
  ctx: PaletteContextInput,
  text: string,
  sectionKind: QuerySectionKind | undefined,
): TrailingColonHint | null {
  if (!text || isInsideOpenQuote(text)) return null;

  const { prefixBefore, segment } = splitActiveSegment(text);
  if (!segment) return null;

  if (segment.startsWith(":") || segment.startsWith("：")) {
    return {
      beforeHint: prefixBefore,
      filterTerm: segment.slice(1),
      hintStart: prefixBefore.length,
    };
  }

  const lastColon = findLastUnquotedColon(segment);
  if (lastColon <= 0) return null;

  const beforeColon = segment.slice(0, lastColon);
  const afterColon = segment.slice(lastColon + 1);

  if ((beforeColon.endsWith('"') || beforeColon.endsWith("'")) && !isInsideOpenQuote(beforeColon)) {
    return {
      beforeHint: `${prefixBefore}${beforeColon}`,
      filterTerm: afterColon,
      hintStart: prefixBefore.length + lastColon,
    };
  }

  const firstColon = findFirstColonIndex(beforeColon);
  if (firstColon <= 0 || firstColon >= lastColon) return null;

  const rawKey = beforeColon.slice(0, firstColon).trim();
  const valBefore = beforeColon.slice(firstColon + 1).trim();
  const fullVal = segment.slice(firstColon + 1).trim();

  if (sectionKind === "sorts" || sectionKind === undefined) {
    if (resolveSortField(rawKey) !== null && resolveSortDirection(valBefore) !== null) {
      return {
        beforeHint: `${prefixBefore}${beforeColon}`,
        filterTerm: afterColon,
        hintStart: prefixBefore.length + lastColon,
      };
    }
  }

  if (sectionKind !== "sorts") {
    const facet = resolveQueryField(rawKey);
    if (
      facet !== null &&
      isResolvedFacetValue(ctx, facet, valBefore) &&
      !hasFacetValueCandidate(ctx, facet, fullVal)
    ) {
      return {
        beforeHint: `${prefixBefore}${beforeColon}`,
        filterTerm: afterColon,
        hintStart: prefixBefore.length + lastColon,
      };
    }
  }

  return null;
}

function isTrailingBooleanOp(text: string): boolean {
  if (!text || isInsideOpenQuote(text)) return false;
  return /(?:^|[\s(])(?:AND|OR|NOT)\s*$/i.test(text) || /(?:&&|\|\|)\s*$/.test(text);
}

function isTrailingSortConnector(text: string): boolean {
  if (!text || isInsideOpenQuote(text)) return false;
  return /(?:^|[\s(])AND\s*$/i.test(text) || /&&\s*$/.test(text);
}

function isIncompleteSection(
  ctx: PaletteContextInput,
  kind: QuerySectionKind,
  content: string,
  caretInSection: number,
): boolean {
  if (!content.trim()) return true;
  const beforeCaret = content.slice(0, clampCaret(content, caretInSection));
  const trimmed = beforeCaret.trim();
  if (!trimmed) return true;
  if (detectTrailingColonHint(ctx, beforeCaret, kind) !== null) return true;

  if (kind === "sorts") {
    if (isTrailingSortConnector(beforeCaret) || /[:：]\s*$/.test(trimmed)) return true;
    const clauses = trimmed.split(/\s+and\s+|\s*&&\s*/i);
    const lastClause = (clauses[clauses.length - 1] ?? "").trim();
    const colonIdx = findFirstColonIndex(lastClause);
    if (colonIdx <= 0) return true;
    return (
      resolveSortField(lastClause.slice(0, colonIdx)) === null ||
      resolveSortDirection(lastClause.slice(colonIdx + 1)) === null
    );
  }

  if (/[:：]\s*$/.test(trimmed) || isTrailingBooleanOp(beforeCaret)) return true;

  const { segment } = splitActiveSegment(beforeCaret);
  if (segment.startsWith(":") || segment.startsWith("：")) return true;
  const colonIdx = findFirstColonIndex(segment);
  if (colonIdx > 0) {
    const facet = resolveQueryField(segment.slice(0, colonIdx));
    if (facet && !isResolvedFacetValue(ctx, facet, segment.slice(colonIdx + 1))) {
      return true;
    }
  }
  return false;
}

function findActiveIncompleteSection(
  ctx: PaletteContextInput,
  rawInput: string,
  caret: number,
  sections: readonly QuerySection[],
): { section: QuerySection; innerBeforeCaret: string } | null {
  const inside = [...sections]
    .reverse()
    .find((section) => caret >= section.contentStart && caret <= section.contentEnd);
  if (inside) {
    const inner = rawInput.slice(inside.contentStart, inside.contentEnd);
    const caretInSection = caret - inside.contentStart;
    if (isIncompleteSection(ctx, inside.kind, inner, caretInSection)) {
      return { section: inside, innerBeforeCaret: inner.slice(0, caretInSection) };
    }
  }

  const atClose = [...sections]
    .reverse()
    .find((section) => section.closed && caret === section.end);
  if (atClose) {
    const inner = rawInput.slice(atClose.contentStart, atClose.contentEnd);
    if (isIncompleteSection(ctx, atClose.kind, inner, inner.length)) {
      return { section: atClose, innerBeforeCaret: inner };
    }
  }

  return null;
}

function buildSectionInnerModel(
  ctx: PaletteContextInput,
  kind: QuerySectionKind,
  innerBeforeCaret: string,
): PaletteModelResult {
  const trimmed = innerBeforeCaret.trim();
  const placeholder = trimmed ? innerBeforeCaret : kind === "filters" ? "Filters:" : "Sorts:";
  return buildPaletteModelBase({
    ...ctx,
    inputValue: placeholder,
    caret: placeholder.length,
    section: kind,
  });
}

function buildColonHintModel(
  ctx: PaletteContextInput,
  prefixBefore: string,
  filterTerm: string,
  isAtRoot: boolean,
): PaletteModelResult {
  const locale = ctx.locale;
  const sectionTerm = (category: keyof typeof SECTION_SEARCH_ALIASES): string =>
    matchesSearchTerms(filterTerm, [
      t(locale, SECTION_HEADING_KEYS[category]),
      ...SECTION_SEARCH_ALIASES[category],
    ])
      ? ""
      : filterTerm;

  const groups: PaletteGroup[] = [];
  const includeActions = isAtRoot || filterTerm.trim() !== "";
  const pushActions = () => {
    if (!includeActions) return;
    const actions = buildAvailableActions(ctx, sectionTerm("actions"));
    if (actions.length > 0) {
      groups.push({
        id: "actions",
        heading: t(locale, SECTION_HEADING_KEYS.actions),
        items: actions,
      });
    }
  };
  const pushSorts = () => {
    const sorts = buildSortItems(ctx, prefixBefore, sectionTerm("sorts"));
    if (sorts.length > 0) {
      groups.push({
        id: "sorts",
        heading: t(locale, SECTION_HEADING_KEYS.sorts),
        items: sorts,
      });
    }
  };
  const pushFilters = () => {
    const facets = buildFilterFacetItems(ctx, prefixBefore, sectionTerm("filters"));
    if (facets.length > 0) {
      groups.push({
        id: "filters",
        heading: t(locale, SECTION_HEADING_KEYS.filters),
        items: facets,
      });
    }
  };

  const trailingSection = !ctx.section
    ? findQuerySections(prefixBefore.trimEnd()).find((s) => s.end === prefixBefore.trimEnd().length)
    : undefined;
  const preferSorts = ctx.section === "sorts" || trailingSection?.kind === "sorts";

  if (isAtRoot) {
    pushActions();
    pushSorts();
    pushFilters();
  } else if (preferSorts) {
    pushSorts();
    pushFilters();
    pushActions();
  } else {
    pushFilters();
    pushSorts();
    pushActions();
  }

  const items = groups.flatMap((g) => g.items);
  return { mode: "root", activeFacet: null, groups, items, matchedModsCount: 0 };
}

function buildQueryPreviewModel(ctx: PaletteContextInput, plan: QueryPlan): PaletteModelResult {
  const locale = ctx.locale;
  const filter = plan.filter;
  const query = ctx.inputValue.trim();
  const targetedServers = filter ? extractServerTargetsFromQuery(filter, ctx.servers) : [];
  const targetsOtherServers =
    targetedServers.length > 0 &&
    !(targetedServers.length === 1 && targetedServers[0]?.id === ctx.activeServer?.id);
  const categoryFilters = targetsOtherServers ? [] : ctx.categoryFilters;

  const pool = evaluateCrossServerQuery(ctx.servers, query, locale);
  const matched = filterCrossServerEntries(pool, {
    viewSearch: "",
    sideFilters: ctx.sideFilters,
    categoryFilters,
    locale,
  });
  const sorted = plan.sort
    ? sortCrossServerEntries(matched, plan.sort.field, plan.sort.dir, locale)
    : sortCrossServerEntries(matched, ctx.sortBy, ctx.sortDir, locale);

  const uniqueServers: ServerCatalog[] = [];
  const seenServerIds = new Set<string>();
  for (const entry of sorted) {
    if (!seenServerIds.has(entry.server.id)) {
      seenServerIds.add(entry.server.id);
      uniqueServers.push(entry.server);
    }
  }
  const multiServer = uniqueServers.length > 1;
  const matchesHeading = multiServer
    ? t(locale, "palette.crossServerMatchesHeading", { count: sorted.length })
    : t(locale, "palette.matchesHeading", {
        server:
          uniqueServers[0]?.name ?? ctx.activeServer?.name ?? t(locale, "palette.facetServer"),
        count: sorted.length,
      });

  const applyItem: PaletteItem = {
    id: "apply-query",
    groupId: "query-apply",
    kind: "action",
    primaryText: t(locale, "palette.applyQuery"),
    secondaryText: query,
    iconKey: "query",
    fillRule: "none",
    execute: {
      type: "apply-query",
      query,
    },
  };
  const groups: PaletteGroup[] = [
    {
      id: "query-apply",
      heading: t(locale, "palette.query"),
      items: [applyItem],
    },
    ...(sorted.length > 0
      ? [
          {
            id: "mods",
            heading: matchesHeading,
            items: sorted.slice(0, 40).map((entry) => {
              const item = buildModItem(entry.mod, "mods", locale);
              return {
                ...item,
                id: `mod:${entry.server.id}:${entry.mod.id}`,
                secondaryText: multiServer
                  ? item.secondaryText
                    ? `${entry.server.name} · ${item.secondaryText}`
                    : entry.server.name
                  : item.secondaryText,
              };
            }),
          },
        ]
      : []),
  ];
  return {
    mode: "query",
    activeFacet: null,
    groups,
    items: groups.flatMap((group) => group.items),
    matchedModsCount: sorted.length,
  };
}

function buildPaletteModelBase(inputCtx: PaletteContextInput): PaletteModelResult {
  const ctx = withEffectiveServerContext(inputCtx);
  const locale = ctx.locale;
  const rawInput = ctx.inputValue;
  const trimmed = rawInput.trim();
  const caret = clampCaret(rawInput, ctx.caret);
  const sections = findQuerySections(rawInput);

  // 1. Empty input -> root palette
  if (trimmed === "") {
    return buildColonHintModel(ctx, "", "", true);
  }

  // 2. Active incomplete section (inside `(...)` or right after closing `)`)
  const activeIncomplete = findActiveIncompleteSection(ctx, rawInput, caret, sections);
  if (activeIncomplete) {
    return buildSectionInnerModel(
      ctx,
      activeIncomplete.section.kind,
      activeIncomplete.innerBeforeCaret,
    );
  }

  const beforeCaret = rawInput.slice(0, caret);
  const lastSectionBeforeCaret = [...sections].reverse().find((section) => section.end <= caret);
  const hasActiveTailBeforeCaret =
    caret > 0 &&
    (ctx.section !== undefined ||
      sections.length === 0 ||
      (lastSectionBeforeCaret !== undefined && caret > lastSectionBeforeCaret.end));

  // 3. Smart non-conflicting `:` / `：` hints
  if (caret > 0) {
    const colonHint = detectTrailingColonHint(ctx, beforeCaret, ctx.section);
    if (colonHint) {
      const isAtRoot = !ctx.section && colonHint.beforeHint.trim() === "";
      return buildColonHintModel(ctx, colonHint.beforeHint, colonHint.filterTerm, isAtRoot);
    }
  }

  // 4. Trailing boolean operator inside a section or after closed sections
  if (caret > 0) {
    if (ctx.section === "sorts" && isTrailingSortConnector(beforeCaret)) {
      const sorts = buildSortItems(ctx, beforeCaret, "");
      return {
        mode: "sorts",
        activeFacet: null,
        groups:
          sorts.length > 0
            ? [{ id: "sorts", heading: t(locale, "palette.sorts"), items: sorts }]
            : [],
        items: sorts,
        matchedModsCount: 0,
      };
    }
    if (ctx.section === "filters" && isTrailingBooleanOp(beforeCaret)) {
      const facets = buildFilterFacetItems(ctx, beforeCaret, "");
      return {
        mode: "filters",
        activeFacet: null,
        groups:
          facets.length > 0
            ? [{ id: "filters", heading: t(locale, "palette.filters"), items: facets }]
            : [],
        items: facets,
        matchedModsCount: 0,
      };
    }
    if (!ctx.section && sections.length > 0 && isTrailingBooleanOp(beforeCaret)) {
      return buildColonHintModel(ctx, beforeCaret, "", false);
    }
  }

  // 5. Active segment checks (category drill-down, sort clause, or incomplete facet value)
  if (hasActiveTailBeforeCaret) {
    const { prefixBefore, segment } = splitActiveSegment(beforeCaret);
    const colonIdx = findFirstColonIndex(segment);
    const segKey = colonIdx === -1 ? segment : segment.slice(0, colonIdx);
    const rawSegVal = colonIdx === -1 ? "" : segment.slice(colonIdx + 1).trim();
    const segVal = unquoteValue(rawSegVal).text;

    const catAlias = resolveCommandCategoryAlias(segKey);
    if (catAlias === "actions" && prefixBefore === "") {
      const actions = buildAvailableActions(ctx, segVal);
      const groups: PaletteGroup[] =
        actions.length > 0
          ? [{ id: "actions", heading: t(locale, "palette.actions"), items: actions }]
          : [];
      return {
        mode: "actions",
        activeFacet: null,
        groups,
        items: actions,
        matchedModsCount: 0,
      };
    }

    if (catAlias === "sorts") {
      const sorts = buildSortItems(ctx, prefixBefore, segVal);
      const groups: PaletteGroup[] =
        sorts.length > 0
          ? [{ id: "sorts", heading: t(locale, "palette.sorts"), items: sorts }]
          : [];
      return { mode: "sorts", activeFacet: null, groups, items: sorts, matchedModsCount: 0 };
    }

    if (catAlias === "filters") {
      const facets = buildFilterFacetItems(ctx, prefixBefore, segVal);
      const groups: PaletteGroup[] =
        facets.length > 0
          ? [{ id: "filters", heading: t(locale, "palette.filters"), items: facets }]
          : [];
      return {
        mode: "filters",
        activeFacet: null,
        groups,
        items: facets,
        matchedModsCount: 0,
      };
    }

    // 5b. Sort commands: `Name:ASC`, `名称:升序`, `端侧:DSC`
    const sortToken =
      parseSortCommandToken(segment) ??
      (!segment && !ctx.section ? parseSortCommandToken(beforeCaret.trim()) : null);
    if (sortToken) {
      const { key, term, field, exactDir, dirMatches } = sortToken;
      const fieldLabel = sortFieldLabel(locale, field);

      if (exactDir && !ctx.section) {
        const dirLabel = sortDirectionLabel(locale, exactDir);
        const item: PaletteItem = {
          id: `sort-apply:${field}:${exactDir}`,
          groupId: "sort-apply",
          kind: "sort",
          primaryText: t(locale, "palette.sortBy", { field: fieldLabel, dir: dirLabel }),
          secondaryText: segment,
          active: ctx.sortBy === field && ctx.sortDir === exactDir,
          iconKey: "sort",
          fillRule: "none",
          execute: { type: "set-sort", field, dir: exactDir },
        };
        return {
          mode: "sorts",
          activeFacet: null,
          groups: [{ id: "sort-apply", heading: t(locale, "palette.sorts"), items: [item] }],
          items: [item],
          matchedModsCount: 0,
        };
      }

      // The same token can name a filter facet and a sort field. Section context decides:
      // filters show values, sorts show directions, and root defaults to filter values.
      const ambiguousFacet = term === "" ? resolveQueryField(key) : null;
      if (ambiguousFacet) {
        const valueItems =
          ctx.section === "sorts"
            ? []
            : buildFilterValueItems(ctx, ambiguousFacet, prefixBefore, key, term);
        const directionItems =
          ctx.section === "sorts" ? buildSortDirectionItems(ctx, field, key, dirMatches) : [];
        const groups: PaletteGroup[] = [];
        if (valueItems.length > 0) {
          groups.push({
            id: "filter-values",
            heading: facetLabel(locale, ambiguousFacet),
            items: valueItems,
          });
        }
        if (directionItems.length > 0) {
          groups.push({
            id: "sort-directions",
            heading: t(locale, "palette.sortDirection"),
            items: directionItems,
          });
        }
        return {
          mode: valueItems.length > 0 ? "filter-values" : "sorts",
          activeFacet: valueItems.length > 0 ? ambiguousFacet : null,
          groups,
          items: groups.flatMap((g) => g.items),
          matchedModsCount: 0,
        };
      }

      if (dirMatches.length > 0) {
        const items = buildSortDirectionItems(ctx, field, key, dirMatches);
        return {
          mode: "sorts",
          activeFacet: null,
          groups: [{ id: "sort-directions", heading: t(locale, "palette.sortDirection"), items }],
          items,
          matchedModsCount: 0,
        };
      }
    }

    if (ctx.section === "sorts") {
      const sorts = buildSortItems(ctx, prefixBefore, segment);
      return {
        mode: "sorts",
        activeFacet: null,
        groups:
          sorts.length > 0
            ? [{ id: "sorts", heading: t(locale, "palette.sorts"), items: sorts }]
            : [],
        items: sorts,
        matchedModsCount: 0,
      };
    }

    // 5c. Check if active segment is `<facetKey>:<partialOrEmpty>`
    if (colonIdx > 0) {
      const facet = resolveQueryField(segKey);
      if (facet && !isResolvedFacetValue(ctx, facet, rawSegVal)) {
        const valueItems = buildFilterValueItems(ctx, facet, prefixBefore, segKey, segVal);
        const groups: PaletteGroup[] =
          valueItems.length > 0
            ? [{ id: "filter-values", heading: facetLabel(locale, facet), items: valueItems }]
            : [];

        return {
          mode: "filter-values",
          activeFacet: facet,
          groups,
          items: valueItems,
          matchedModsCount: 0,
        };
      }
    }
  }

  // 6. Completed sections preview matching mods with an apply row.
  // Use `inputCtx` so `apply-query` compares targetServer against the real toolbar activeServer.
  if (sections.length > 0) {
    const plan = parseQueryPlan(trimmed);
    if (plan.filter || plan.sort) return buildQueryPreviewModel(inputCtx, plan);
  }

  // 7. Structured legacy query mode (e.g. `端测:服务端`, `Server：服务端`)
  const plan = parseQueryPlan(trimmed);
  if ((plan.filter && hasStructuredPredicates(plan.filter)) || plan.sort) {
    return buildQueryPreviewModel(inputCtx, plan);
  }

  // 8. General search across Actions, Sorts, Filters, and active server Mods
  const groups: PaletteGroup[] = [];
  const actions = buildAvailableActions(ctx, trimmed);
  if (actions.length > 0) {
    groups.push({ id: "actions", heading: t(locale, "palette.actions"), items: actions });
  }

  const sorts = buildSortItems(ctx, "", trimmed);
  if (sorts.length > 0) {
    groups.push({ id: "sorts", heading: t(locale, "palette.sorts"), items: sorts });
  }

  const facets = buildFilterFacetItems(ctx, "", trimmed);
  if (facets.length > 0) {
    groups.push({ id: "filters", heading: t(locale, "palette.filters"), items: facets });
  }

  const mods = (ctx.activeServer?.mods ?? [])
    .filter((m) =>
      matchesSearchTerms(trimmed, [m.nameZh ?? "", m.nameEn, m.modId, m.filename, ...m.categories]),
    )
    .slice(0, 30);

  if (mods.length > 0) {
    groups.push({
      id: "mods",
      heading: t(locale, "palette.modsHeading", { server: ctx.activeServer?.name ?? "" }),
      items: mods.map((m) => buildModItem(m, "mods", locale)),
    });
  }

  return {
    mode: "search",
    activeFacet: null,
    groups,
    items: groups.flatMap((g) => g.items),
    matchedModsCount: mods.length,
  };
}

export function applyTabCompletion(inputValue: string, item: PaletteItem): string | null {
  if (item.disabled || item.fillRule === "none") return null;
  if (item.fillRule === "query") return item.fillValue ?? null;

  const { prefixBefore, segment } = splitActiveSegment(inputValue);

  if (item.fillRule === "facet-colon") {
    return `${prefixBefore}${item.primaryText}:`;
  }

  if (item.fillRule === "facet-value") {
    const colonIdx = findFirstColonIndex(segment);
    if (colonIdx !== -1) {
      const rawKey = segment.slice(0, colonIdx).trim();
      return buildNextFilterQuery(prefixBefore, rawKey, item.fillValue ?? item.primaryText);
    }
    return `${prefixBefore}${item.primaryText} `;
  }

  // `primary` rule: fill ONLY `primaryText` (`text-foreground`), never `secondaryText`.
  return item.fillValue ?? item.primaryText;
}

function backOverConnectorOrSpace(text: string, segStart: number): number {
  const before = text.slice(0, segStart);
  const connMatch = /\s*(?:AND|OR|&&|\|\|)\s+$/i.exec(before);
  if (connMatch) return connMatch.index;
  const spaceMatch = /[ \t]+$/.exec(before);
  if (spaceMatch && before.slice(0, spaceMatch.index).trim().length > 0) {
    // Keep `NOT ` intact so negation applies to the completed replacement.
    if (/(?:^|[\s(])NOT$/i.test(before.slice(0, spaceMatch.index))) {
      return segStart;
    }
    return spaceMatch.index;
  }
  return segStart;
}

function cleanInputForRetarget(
  ctx: PaletteContextInput,
  input: string,
  caret: number,
): { cleanedInput: string; adjustedCaret: number } {
  if (caret <= 0) return { cleanedInput: input, adjustedCaret: caret };

  const sections = findQuerySections(input);
  const activeIncomplete = findActiveIncompleteSection(ctx, input, caret, sections);
  const scopeOffset = activeIncomplete ? activeIncomplete.section.contentStart : 0;
  const scopeText = activeIncomplete ? activeIncomplete.innerBeforeCaret : input.slice(0, caret);
  const scopeEditEnd = activeIncomplete ? scopeOffset + scopeText.length : caret;
  const scopeKind = activeIncomplete?.section.kind;

  if (!scopeText) return { cleanedInput: input, adjustedCaret: caret };

  let deleteStart: number | null = null;

  const colonHint = detectTrailingColonHint(ctx, scopeText, scopeKind);
  if (colonHint) {
    const beforeHint = scopeText.slice(0, colonHint.hintStart);
    const connMatch = /\s*(?:AND|OR|&&|\|\|)\s+$/i.exec(beforeHint);
    deleteStart = scopeOffset + (connMatch ? connMatch.index : colonHint.hintStart);
  } else {
    const { prefixBefore, segment } = splitActiveSegment(scopeText);
    const segStart = prefixBefore.length;
    const colonIdx = findFirstColonIndex(segment);
    const segKey = colonIdx === -1 ? segment : segment.slice(0, colonIdx);
    const rawSegVal = colonIdx === -1 ? "" : segment.slice(colonIdx + 1);

    const facet = colonIdx > 0 && scopeKind !== "sorts" ? resolveQueryField(segKey) : null;
    if (facet && !isResolvedFacetValue(ctx, facet, rawSegVal)) {
      deleteStart = scopeOffset + backOverConnectorOrSpace(scopeText, segStart);
    } else {
      const sortToken =
        parseSortCommandToken(segment) ??
        (!segment && !scopeKind ? parseSortCommandToken(scopeText.trim()) : null);
      const isAmbiguousSideFilter =
        sortToken !== null &&
        resolveQueryField(sortToken.key) !== null &&
        sortToken.term.length > 0 &&
        resolveSideAlias(sortToken.term) !== null;
      if (sortToken && (sortToken.exactDir === null || (!scopeKind && !isAmbiguousSideFilter))) {
        const tokenStart = segment ? segStart : 0;
        deleteStart = scopeOffset + backOverConnectorOrSpace(scopeText, tokenStart);
      } else if (scopeKind === "sorts" && segment && !isTrailingSortConnector(scopeText)) {
        const lastClause = segment.trim();
        const sortColon = findFirstColonIndex(lastClause);
        const completeSort =
          sortColon > 0 &&
          resolveSortField(lastClause.slice(0, sortColon)) !== null &&
          resolveSortDirection(lastClause.slice(sortColon + 1)) !== null;
        if (!completeSort) {
          deleteStart = scopeOffset + backOverConnectorOrSpace(scopeText, segStart);
        }
      } else if (!scopeKind) {
        const catAlias = resolveCommandCategoryAlias(segKey);
        if (catAlias === "filters" || catAlias === "sorts") {
          deleteStart = scopeOffset + backOverConnectorOrSpace(scopeText, segStart);
        }
      }
    }
  }

  if (deleteStart === null || deleteStart >= scopeEditEnd) {
    return { cleanedInput: input, adjustedCaret: caret };
  }

  const cleanedInput = `${input.slice(0, deleteStart)}${input.slice(scopeEditEnd)}`;
  const removed = scopeEditEnd - deleteStart;
  const adjustedCaret = caret >= scopeEditEnd ? caret - removed : Math.min(caret, deleteStart);
  return { cleanedInput, adjustedCaret };
}

interface QueryRetargetContext {
  cleanedInput: string;
  adjustedCaret: number;
  ctx: PaletteContextInput;
  baseFilters: string;
  baseSorts: string;
  currentSort: QueryPlan["sort"];
}

function retargetQueryItem(item: PaletteItem, retarget: QueryRetargetContext): PaletteItem {
  const { cleanedInput, adjustedCaret, ctx, baseFilters, baseSorts, currentSort } = retarget;
  const { locale } = ctx;

  if (item.kind === "filter-facet") {
    const facet = item.id.slice("facet:".length) as FilterFacet;
    const content = appendFilterQueryClause(baseFilters, facetLabel(locale, facet), "");
    const edit = editQuerySections(cleanedInput, adjustedCaret, "filters", content, "replace");
    return {
      ...item,
      fillRule: "query",
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: { type: "fill", nextInput: edit.nextInput, caret: edit.caret },
    };
  }

  const facet =
    item.kind === "filter-value" || item.groupId === "filter-values"
      ? (item.iconKey as FilterFacet)
      : null;
  if (facet) {
    const value = item.fillValue ?? item.primaryText;
    const content = appendFilterQueryClause(baseFilters, facetLabel(locale, facet), value);
    const edit = editQuerySections(cleanedInput, adjustedCaret, "filters", content, "replace");
    return {
      ...item,
      kind: "filter-value",
      fillRule: "query",
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: { type: "fill", nextInput: edit.nextInput, caret: edit.caret },
    };
  }

  if (item.kind === "sort") {
    const direction = /^sort-(?:dir|apply):([^:]+):([^:]+)$/.exec(item.id);
    const fieldMatch = /^sort:([^:]+)$/.exec(item.id);
    const field = (direction?.[1] ?? fieldMatch?.[1] ?? "name") as ActiveSortField;
    const dir = direction?.[2] as SortDir | undefined;
    const fieldLabel = sortFieldLabel(locale, field);
    const content = dir ? `${fieldLabel}:${sortDirectionLabel(locale, dir)}` : `${fieldLabel}:`;
    const edit = editQuerySections(
      cleanedInput,
      adjustedCaret,
      "sorts",
      appendFilterClause(baseSorts, content),
      "replace",
    );
    const fieldActive = currentSort ? currentSort.field === field : ctx.sortBy === field;
    return {
      ...item,
      active: dir
        ? currentSort
          ? currentSort.field === field && currentSort.dir === dir
          : ctx.sortBy === field && ctx.sortDir === dir
        : fieldActive,
      fillRule: "query",
      fillValue: edit.nextInput,
      fillCaret: edit.caret,
      execute: { type: "fill", nextInput: edit.nextInput, caret: edit.caret },
    };
  }

  return item;
}

export function buildPaletteModel(inputCtx: PaletteContextInput): PaletteModelResult {
  const ctx = withEffectiveServerContext(inputCtx);
  const base = buildPaletteModelBase(inputCtx);
  const caret = clampCaret(ctx.inputValue, ctx.caret);
  const { cleanedInput, adjustedCaret } = cleanInputForRetarget(ctx, ctx.inputValue, caret);
  const view = readQuerySectionsView(cleanedInput, adjustedCaret);
  const retarget: QueryRetargetContext = {
    cleanedInput,
    adjustedCaret,
    ctx,
    baseFilters: view.filters,
    baseSorts: view.sorts,
    currentSort: parseQueryPlan(ctx.inputValue).sort,
  };
  const items =
    base.mode === "query"
      ? base.items.map((item) =>
          item.kind === "mod" ? { ...item, fillRule: "none" as const } : item,
        )
      : base.items.map((item) => retargetQueryItem(item, retarget));
  const byId = new Map(items.map((item) => [item.id, item]));
  return {
    ...base,
    items,
    groups: base.groups.map((group) => ({
      ...group,
      items: group.items.map((item) => byId.get(item.id) ?? item),
    })),
  };
}

export function getPaletteKeyHints(input: {
  locale: Locale;
  itemCount: number;
  selectedItem: PaletteItem | null;
  caretAtEnd: boolean;
  canGoBack?: boolean;
}): PaletteKeyHint[] {
  const { locale } = input;
  const hints: PaletteKeyHint[] = [];

  if (input.itemCount > 1) {
    hints.push({
      id: "navigate",
      keys: ["↑", "↓"],
      label: t(locale, "palette.hintNavigate"),
    });
  }

  if (
    input.selectedItem &&
    !input.selectedItem.disabled &&
    input.selectedItem.fillRule !== "none"
  ) {
    hints.push({
      id: "autocomplete",
      keys: input.caretAtEnd ? ["Tab", "→"] : ["Tab"],
      label: t(locale, "palette.hintFill"),
    });
  }

  if (input.selectedItem && !input.selectedItem.disabled) {
    let label = t(locale, "palette.hintRun");
    switch (input.selectedItem.kind) {
      case "filter-facet":
        label = t(locale, "palette.hintOpen");
        break;
      case "sort":
        label = t(locale, "palette.hintSort");
        break;
      case "filter-value":
        label = t(locale, "palette.hintFilter");
        break;
      case "mod":
        label = t(locale, "palette.hintOpenLink");
        break;
      case "action":
        label = t(
          locale,
          input.selectedItem.id === "apply-query" ? "palette.hintApply" : "palette.hintRun",
        );
        break;
    }
    hints.push({
      id: "execute",
      keys: ["Enter"],
      label,
    });
  }

  if (input.canGoBack) {
    hints.push({
      id: "back",
      keys: ["Backspace"],
      label: t(locale, "palette.hintBack"),
    });
  }

  hints.push({
    id: "close",
    keys: ["Esc"],
    label: t(locale, "palette.hintExit"),
  });

  return hints;
}

export function serializeKeyHints(hints: readonly PaletteKeyHint[]): string {
  return hints.map((h) => `${h.id}:${h.keys.join("+")}:${h.label}`).join("|");
}

/** Side effects a palette item may trigger; supplied by the component that owns the store. */
export interface PaletteOpHost {
  resetFilters: () => void;
  copyServerPort: () => Promise<void> | void;
  exportFiltered: (format: "text" | "markdown") => void;
  cycleTheme: () => void;
  setSort: (field: ActiveSortField, dir: SortDir) => void;
  toggleSideFilter: (side: SideTag) => void;
  toggleCategoryFilter: (category: string) => void;
  selectServer: (serverId: string) => void;
  applyQuery: (query: string, serverId?: string) => void;
  openSettings: () => void;
  openExternal: (url: string) => void;
}

export type PaletteOpOutcome =
  | { type: "fill"; nextInput: string; caret?: number }
  | { type: "done"; close: boolean };

export function runPaletteOp(op: PaletteExecuteOp, host: PaletteOpHost): PaletteOpOutcome {
  switch (op.type) {
    case "fill":
      return { type: "fill", nextInput: op.nextInput, caret: op.caret };
    case "action":
      switch (op.action) {
        case "reset-filters":
          host.resetFilters();
          break;
        case "copy-port":
          void host.copyServerPort();
          break;
        case "export-txt":
          host.exportFiltered("text");
          break;
        case "export-markdown":
          host.exportFiltered("markdown");
          break;
        case "open-settings":
          host.openSettings();
          break;
        case "cycle-theme":
          host.cycleTheme();
          break;
      }
      return { type: "done", close: true };
    case "set-sort":
      host.setSort(op.field, op.dir);
      return { type: "done", close: true };
    case "toggle-side":
      host.toggleSideFilter(op.side);
      return { type: "done", close: true };
    case "toggle-category":
      host.toggleCategoryFilter(op.category);
      return { type: "done", close: true };
    case "select-server":
      host.selectServer(op.serverId);
      return { type: "done", close: true };
    case "apply-query":
      host.applyQuery(op.query, op.serverId);
      return { type: "done", close: true };
    case "open-mod":
      host.openExternal(getBestModLink(op.mod).url);
      return { type: "done", close: true };
  }
}
