import { getBestModLink, sortMods } from "../../domain/catalog.js";
import {
  extractServerTargetFromQuery,
  findQuerySections,
  hasStructuredPredicates,
  matchesModQuery,
  parseQueryPlan,
  parseSearchQuery,
  type QueryNode,
  type QueryPlan,
  type QuerySection,
  type QuerySectionKind,
  resolveCommandCategoryAlias,
  resolveQueryField,
  resolveSideAlias,
  resolveSortField,
} from "../../domain/query.js";
import {
  type ActiveSortField,
  FILTER_FACET_ORDER,
  type FilterFacet,
  type ModItem,
  type ServerCatalog,
  SIDE_FACET_ORDER,
  type SideTag,
  SORT_FIELD_ORDER,
  type SortDir,
  type SortField,
  type ThemeMode,
  type UiLanguage,
} from "../../domain/schema.js";
import { getSideTags } from "../../domain/side.js";
import { getCopy, type UiCopy } from "./i18n.js";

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
  language: UiLanguage;
  servers: readonly ServerCatalog[];
  activeServer: ServerCatalog | null;
  sideFilters: readonly SideTag[];
  sideCounts: Record<SideTag, number>;
  categoryFilters: readonly string[];
  availableCategories: ReadonlyArray<{ name: string; count: number }>;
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
  isEn: boolean;
}

export interface PaletteKeyHint {
  id: string;
  keys: string[];
  label: string;
}

interface ActiveSegment {
  prefixBefore: string;
  segment: string;
}

function splitActiveSegment(input: string): ActiveSegment {
  if (!input) return { prefixBefore: "", segment: "" };
  const trailingSpace = /\s$/.test(input);
  if (trailingSpace) {
    return { prefixBefore: input, segment: "" };
  }

  // Find boundary after boolean combinators (`AND `, `OR `, `NOT `) or last whitespace
  const boolMatch = /^(.*?\b(?:AND|OR|NOT)\s+)(\S*)$/i.exec(input);
  if (boolMatch) {
    return { prefixBefore: boolMatch[1], segment: boolMatch[2] };
  }

  const wsIdx = Math.max(input.lastIndexOf(" "), input.lastIndexOf("\t"));
  if (wsIdx !== -1) {
    const before = input.slice(0, wsIdx + 1);
    const tail = input.slice(wsIdx + 1);
    // Keep `<facet>:value with spaces` intact if prefix before last space ends with `key:`
    const colonSpaceMatch = /^(.*?)([^\s:：]+[:：]\s*)$/.exec(before);
    if (colonSpaceMatch) {
      return {
        prefixBefore: colonSpaceMatch[1],
        segment: `${colonSpaceMatch[2]}${tail}`,
      };
    }
    return { prefixBefore: before, segment: tail };
  }

  return { prefixBefore: "", segment: input };
}

interface QuerySectionsView {
  filters: string;
  sorts: string;
  active: QuerySection | null;
}

function clampCaret(input: string, caret: number | undefined): number {
  return Math.min(Math.max(caret ?? input.length, 0), input.length);
}

function stripDanglingHint(text: string): string {
  const out = text.trim();
  const colonHint = /(?:^|\s+)(?:AND|OR)\s+[:：][^\s()]*\s*$/i.exec(out);
  const bareHint = /(?:^|\s+)[:：][^\s()]*\s*$/.exec(out);
  const match = colonHint ?? bareHint;
  if (!match) return out.replace(/\s+(?:AND|OR)\s*$/i, "").trim();
  return out.slice(0, match.index).trim();
}

function stripTrailingSortCommand(text: string): string {
  const base = stripDanglingHint(text);
  const whole = /^([^\s:：()]+)[:：]([^\s()]*)$/.exec(base);
  const match = whole ?? /(?:^|\s+)(?:AND|OR)\s+([^\s:：()]+)[:：]([^\s()]*)\s*$/i.exec(base);
  if (!match) return base;
  const field = resolveSortField(match[1]);
  const value = match[2].trim();
  if (!field) return base;
  const facet = resolveQueryField(match[1]);
  if (facet && value && resolveSideAlias(value) !== null) return base;
  return base.slice(0, match.index).trim();
}

function stripIncompleteFacetCommand(ctx: PaletteContextInput, text: string): string {
  const whole = /^([^\s:：()]+)[:：]\s*([^\s()]*)$/.exec(text.trim());
  const match = whole ?? /(?:^|\s+)(?:AND|OR)\s+([^\s:：()]+)[:：]\s*([^\s()]*)\s*$/i.exec(text);
  if (!match) return text;
  const facet = resolveQueryField(match[1]);
  if (!facet) return text;
  const value = match[2].trim();
  if (value && isResolvedFacetValue(ctx, facet, value)) return text;
  return text.slice(0, match.index).trim();
}

function stripIncompleteSortCommand(text: string): string {
  const whole = /^([^\s:：()]+)[:：]\s*([^\s()]*)$/.exec(text.trim());
  const match = whole ?? /(?:^|\s+)(?:AND|OR)\s+([^\s:：()]+)[:：]\s*([^\s()]*)\s*$/i.exec(text);
  if (!match || !resolveSortField(match[1])) return text;
  return text.slice(0, match.index).trim();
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
    filters = mode === "append" ? appendFilterClause(stripDanglingHint(filters), content) : content;
    if (view.active?.kind === "sorts" && !parseQueryPlan(`Sorts:(${sorts})`).sort) sorts = "";
  } else {
    filters = stripTrailingSortCommand(stripDanglingHint(filters));
    sorts = content;
  }

  const nextInput = renderQuerySections(filters, sorts);
  const target = [...findQuerySections(nextInput)]
    .reverse()
    .find((section) => section.kind === kind);
  return {
    nextInput,
    caret: target ? target.contentStart + content.trim().length : nextInput.length,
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

function buildAvailableActions(
  ctx: PaletteContextInput,
  t: UiCopy,
  filterTerm: string,
): PaletteItem[] {
  const isEn = ctx.language === "en";
  const all: Array<{ item: PaletteItem; keywords: string[] }> = [
    {
      item: {
        id: "action:reset-filters",
        groupId: "actions",
        kind: "action",
        primaryText: t.resetFilters,
        iconKey: "reset",
        fillRule: "primary",
        fillValue: t.resetFilters,
        execute: { type: "action", action: "reset-filters" },
      },
      keywords: ["reset", "clear", "重置", "清空筛选", t.resetFilters],
    },
    ...(ctx.activeServer?.port != null
      ? [
          {
            item: {
              id: "action:copy-port",
              groupId: "actions",
              kind: "action" as const,
              primaryText: t.copyPortTip,
              secondaryText: String(ctx.activeServer.port),
              iconKey: "copy" as const,
              fillRule: "primary" as const,
              fillValue: t.copyPortTip,
              execute: { type: "action" as const, action: "copy-port" as const },
            },
            keywords: [
              "copy port",
              "port",
              "复制端口",
              String(ctx.activeServer.port),
              t.copyPortTip,
            ],
          },
        ]
      : []),
    {
      item: {
        id: "action:export-txt",
        groupId: "actions",
        kind: "action",
        primaryText: t.exportTextTip,
        badgeText: String(ctx.filteredCount),
        disabled: ctx.filteredCount === 0,
        iconKey: "export-txt",
        fillRule: "primary",
        fillValue: t.exportTextTip,
        execute: { type: "action", action: "export-txt" },
      },
      keywords: ["export", "txt", "text", "导出", "文本", t.exportTextTip],
    },
    {
      item: {
        id: "action:export-markdown",
        groupId: "actions",
        kind: "action",
        primaryText: t.exportMarkdownTip,
        badgeText: String(ctx.filteredCount),
        disabled: ctx.filteredCount === 0,
        iconKey: "export-md",
        fillRule: "primary",
        fillValue: t.exportMarkdownTip,
        execute: { type: "action", action: "export-markdown" },
      },
      keywords: ["export", "markdown", "md", "导出", t.exportMarkdownTip],
    },
    {
      item: {
        id: "action:open-settings",
        groupId: "actions",
        kind: "action",
        primaryText: t.settings,
        iconKey: "settings",
        fillRule: "primary",
        fillValue: t.settings,
        execute: { type: "action", action: "open-settings" },
      },
      keywords: ["settings", "preferences", "layout", "language", "设置", "网页设置", t.settings],
    },
    {
      item: {
        id: "action:cycle-theme",
        groupId: "actions",
        kind: "action",
        primaryText: isEn ? "Cycle Appearance Theme" : "切换外观主题",
        secondaryText: t.themeLabels[ctx.theme],
        iconKey: "theme",
        fillRule: "primary",
        fillValue: isEn ? "Cycle Appearance Theme" : "切换外观主题",
        execute: { type: "action", action: "cycle-theme" },
      },
      keywords: [
        "theme",
        "dark",
        "light",
        "auto",
        "主题",
        "深色",
        "浅色",
        t.themeLabels[ctx.theme],
      ],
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
  t: UiCopy,
  prefixBefore: string,
  filterTerm: string,
): PaletteItem[] {
  const isEn = ctx.language === "en";
  return SORT_FIELD_ORDER.filter((field) => {
    const label = t.sortFieldLabels[field];
    const keywords = field === "name" ? ["name", "名称", label] : ["side", "端侧", "端测", label];
    return matchesSearchTerms(filterTerm, keywords);
  }).map((field) => {
    const label = t.sortFieldLabels[field];
    const active = ctx.sortBy === field;
    const secondary = active
      ? isEn
        ? `Current (${ctx.sortDir})`
        : `当前 (${ctx.sortDir})`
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
  t: UiCopy,
  field: ActiveSortField,
  key: string,
  dirMatches: readonly SortDir[],
): PaletteItem[] {
  return dirMatches.map((dir) => {
    const dirLabel = t.sortDirectionLabels[dir];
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
  t: UiCopy,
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
    matchesSearchTerms(filterTerm, [t.filterFacetLabels[facet], ...facetKeywords[facet]]),
  ).map((facet) => {
    const label = t.filterFacetLabels[facet];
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
  t: UiCopy,
  facet: FilterFacet,
  prefixBefore: string,
  rawKey: string,
  valueTerm: string,
): PaletteItem[] {
  const isEn = ctx.language === "en";
  const hasPriorClauses = prefixBefore.trim().length > 0;
  const keyPrefix = rawKey.trim() || t.filterFacetLabels[facet];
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
      matchesSearchTerms(valueTerm, [t.sideTagLabels[side], side]),
    ).map((side) => {
      const label = t.sideTagLabels[side];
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
      .filter((cat) => matchesSearchTerms(valueTerm, [cat.name]))
      .map((cat) => {
        const nextQuery = makeNextQuery(cat.name);
        return {
          id: `value:category:${cat.name}`,
          groupId: "filter-values",
          kind: "filter-value" as const,
          primaryText: cat.name,
          badgeText: String(cat.count),
          active: ctx.categoryFilters.includes(cat.name),
          iconKey: "category" as const,
          fillRule: "facet-value" as const,
          fillValue: cat.name,
          execute: hasPriorClauses
            ? { type: "fill" as const, nextInput: nextQuery }
            : { type: "toggle-category" as const, category: cat.name },
        };
      });
  }

  const targetKind = facet === "plugin" ? "plugin" : "mod";
  const allLabel =
    targetKind === "plugin" ? (isEn ? "All Plugins" : "全部插件") : isEn ? "All Mods" : "全部模组";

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
    const item = buildModItem(mod, "filter-values", isEn);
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

function buildModItem(mod: ModItem, groupId: string, isEn: boolean): PaletteItem {
  const best = getBestModLink(mod);
  const primary = mod.nameZh ?? mod.nameEn;
  const secondary = mod.nameZh ? `${mod.nameEn} · v${mod.version}` : `v${mod.version}`;
  return {
    id: `mod:${mod.id}`,
    groupId,
    kind: "mod",
    primaryText: primary,
    secondaryText: secondary,
    badgeText: best.direct ? best.label : isEn ? `${best.label} Search` : `${best.label} 搜索`,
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
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (facet === "side") {
    return resolveSideAlias(trimmed) !== null;
  }
  if (facet === "server") {
    if (resolveSideAlias(trimmed) !== null) return true;
    const q = trimmed.toLowerCase();
    return ctx.servers.some((s) => s.name.toLowerCase() === q || s.id.toLowerCase() === q);
  }
  if (facet === "category") {
    const q = trimmed.toLowerCase();
    return ctx.availableCategories.some((c) => c.name.toLowerCase() === q);
  }
  if (facet === "mod" || facet === "plugin") {
    return trimmed === "*" || trimmed.toLowerCase() === "all";
  }
  return false;
}

function isIncompleteSection(
  ctx: PaletteContextInput,
  kind: QuerySectionKind,
  content: string,
): boolean {
  const trimmed = content.trim();
  if (!trimmed || /[:：]\s*$/.test(trimmed) || /(?:AND|OR)\s*$/i.test(trimmed)) return true;

  if (kind === "sorts") return parseQueryPlan(`Sorts:(${trimmed})`).sort === null;
  if (trimmed.startsWith(":")) return true;

  const { segment } = splitActiveSegment(trimmed);
  if (segment.startsWith(":") || segment.startsWith("：")) return true;
  const colonIdx = findFirstColonIndex(segment);
  if (colonIdx > 0) {
    const facet = resolveQueryField(segment.slice(0, colonIdx));
    if (facet && !isResolvedFacetValue(ctx, facet, segment.slice(colonIdx + 1).trim())) {
      return true;
    }
  }
  return false;
}

function buildSectionInnerModel(
  ctx: PaletteContextInput,
  kind: QuerySectionKind,
  section: QuerySection,
  inner: string,
): PaletteModelResult {
  const trimmed = inner.trim();
  const placeholder = trimmed ? inner : kind === "filters" ? "Filters:" : "Sorts:";
  const caret = trimmed
    ? clampCaret(inner, clampCaret(ctx.inputValue, ctx.caret) - section.contentStart)
    : placeholder.length;
  return buildPaletteModelBase({
    ...ctx,
    inputValue: placeholder,
    caret,
    section: kind,
  });
}

function buildQueryPreviewModel(ctx: PaletteContextInput, plan: QueryPlan): PaletteModelResult {
  const isEn = ctx.language === "en";
  const filter = plan.filter;
  const targetServer =
    (filter ? extractServerTargetFromQuery(filter, ctx.servers) : null) ?? ctx.activeServer;
  const query = ctx.inputValue.trim();
  const switchingServer = targetServer !== null && targetServer.id !== ctx.activeServer?.id;
  const categoryFilters = switchingServer ? [] : ctx.categoryFilters;
  const pool = targetServer?.mods ?? [];
  const matched = pool.filter((mod) => {
    if (
      ctx.sideFilters.length > 0 &&
      !getSideTags(mod.side).some((tag) => ctx.sideFilters.includes(tag))
    ) {
      return false;
    }
    if (
      categoryFilters.length > 0 &&
      !mod.categories.some((category) => categoryFilters.includes(category))
    ) {
      return false;
    }
    return filter ? matchesModQuery(mod, filter, { server: targetServer ?? undefined }) : true;
  });
  const sorted = plan.sort
    ? sortMods(matched, plan.sort.field, plan.sort.dir)
    : sortMods(matched, ctx.sortBy, ctx.sortDir);
  const applyItem: PaletteItem = {
    id: "apply-query",
    groupId: "query-apply",
    kind: "action",
    primaryText: isEn ? "Apply Query" : "应用查询",
    secondaryText: query,
    iconKey: "query",
    fillRule: "none",
    execute: {
      type: "apply-query",
      query,
      serverId: switchingServer ? targetServer?.id : undefined,
    },
  };
  const groups: PaletteGroup[] = [
    {
      id: "query-apply",
      heading: isEn ? "Query" : "查询",
      items: [applyItem],
    },
    ...(sorted.length > 0
      ? [
          {
            id: "mods",
            heading: isEn
              ? `${targetServer?.name ?? "Server"} Matches (${sorted.length})`
              : `${targetServer?.name ?? "服务器"} 匹配结果（${sorted.length}）`,
            items: sorted.slice(0, 40).map((mod) => buildModItem(mod, "mods", isEn)),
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
    isEn,
  };
}

function buildPaletteModelBase(ctx: PaletteContextInput): PaletteModelResult {
  const t = getCopy(ctx.language);
  const isEn = ctx.language === "en";
  const rawInput = ctx.inputValue;
  const trimmed = rawInput.trim();
  const caret = clampCaret(rawInput, ctx.caret);
  const sections = findQuerySections(rawInput);
  const activeSection =
    [...sections].reverse().find((section) => {
      return caret >= section.contentStart && caret <= section.contentEnd;
    }) ?? null;

  if (activeSection) {
    const inner = rawInput.slice(activeSection.contentStart, activeSection.contentEnd);
    if (isIncompleteSection(ctx, activeSection.kind, inner)) {
      return buildSectionInnerModel(ctx, activeSection.kind, activeSection, inner);
    }
  }

  const { prefixBefore, segment } = splitActiveSegment(rawInput);

  // 1. Root / leading-colon hinting (`""`, `":"`, `"："`, `":sor"`), also after prior clauses
  // (`服务器:X :ser` must keep hinting Server instead of previewing an apply-filter row).
  const leadingColon = segment.startsWith(":") || segment.startsWith("：");
  if (trimmed === "" || (leadingColon && (prefixBefore === "" || segment.length > 1))) {
    const filterTerm = leadingColon ? segment.slice(1) : "";
    const sectionTerm = (category: keyof typeof SECTION_SEARCH_ALIASES): string =>
      matchesSearchTerms(filterTerm, [
        t.commandCategories[category],
        ...SECTION_SEARCH_ALIASES[category],
      ])
        ? ""
        : filterTerm;

    const groups: PaletteGroup[] = [];
    const actions = buildAvailableActions(ctx, t, sectionTerm("actions"));
    if (actions.length > 0) {
      groups.push({ id: "actions", heading: t.commandCategories.actions, items: actions });
    }
    const sorts = buildSortItems(ctx, t, prefixBefore, sectionTerm("sorts"));
    if (sorts.length > 0) {
      groups.push({ id: "sorts", heading: t.commandCategories.sorts, items: sorts });
    }
    const facets = buildFilterFacetItems(ctx, t, prefixBefore, sectionTerm("filters"));
    if (facets.length > 0) {
      groups.push({ id: "filters", heading: t.commandCategories.filters, items: facets });
    }
    const items = groups.flatMap((g) => g.items);
    return { mode: "root", activeFacet: null, groups, items, matchedModsCount: 0, isEn };
  }

  // 2. Trailing `:` or `：` after prior boolean clauses (e.g. `端侧:服务端 AND :`)
  if (segment === ":" || segment === "：") {
    const facets = buildFilterFacetItems(ctx, t, prefixBefore, "");
    const groups: PaletteGroup[] =
      facets.length > 0
        ? [{ id: "filters", heading: t.commandCategories.filters, items: facets }]
        : [];
    return {
      mode: "filters",
      activeFacet: null,
      groups,
      items: facets,
      matchedModsCount: 0,
      isEn,
    };
  }

  // Completed sections preview matching mods with an apply row.
  if (sections.length > 0) {
    const plan = parseQueryPlan(trimmed);
    if (plan.filter || plan.sort) return buildQueryPreviewModel(ctx, plan);
  }

  // 3. Check if active segment is a command category (`Actions[:]`, `Sorts[:]`, `Filters[:]`)
  const colonIdx = findFirstColonIndex(segment);
  const segKey = colonIdx === -1 ? segment : segment.slice(0, colonIdx);
  const segVal = colonIdx === -1 ? "" : segment.slice(colonIdx + 1).trim();

  const catAlias = resolveCommandCategoryAlias(segKey);
  if (catAlias === "actions" && prefixBefore === "") {
    const actions = buildAvailableActions(ctx, t, segVal);
    const groups: PaletteGroup[] =
      actions.length > 0
        ? [{ id: "actions", heading: t.commandCategories.actions, items: actions }]
        : [];
    return {
      mode: "actions",
      activeFacet: null,
      groups,
      items: actions,
      matchedModsCount: 0,
      isEn,
    };
  }

  if (catAlias === "sorts" && prefixBefore === "") {
    const sorts = buildSortItems(ctx, t, prefixBefore, segVal);
    const groups: PaletteGroup[] =
      sorts.length > 0 ? [{ id: "sorts", heading: t.commandCategories.sorts, items: sorts }] : [];
    return { mode: "sorts", activeFacet: null, groups, items: sorts, matchedModsCount: 0, isEn };
  }

  if (catAlias === "filters") {
    const facets = buildFilterFacetItems(ctx, t, prefixBefore, segVal);
    const groups: PaletteGroup[] =
      facets.length > 0
        ? [{ id: "filters", heading: t.commandCategories.filters, items: facets }]
        : [];
    return {
      mode: "filters",
      activeFacet: null,
      groups,
      items: facets,
      matchedModsCount: 0,
      isEn,
    };
  }

  // 3b. Sort commands: `Name:ASC`, `名称:升序`, `端侧:DSC`
  const sortToken = parseSortCommandToken(trimmed);
  if (sortToken) {
    const { key, term, field, exactDir, dirMatches } = sortToken;
    const fieldLabel = t.sortFieldLabels[field];

    if (exactDir) {
      const dirLabel = t.sortDirectionLabels[exactDir];
      const item: PaletteItem = {
        id: `sort-apply:${field}:${exactDir}`,
        groupId: "sort-apply",
        kind: "sort",
        primaryText: isEn
          ? `Sort by ${fieldLabel} (${dirLabel})`
          : `按${fieldLabel}${dirLabel}排序`,
        secondaryText: trimmed,
        active: ctx.sortBy === field && ctx.sortDir === exactDir,
        iconKey: "sort",
        fillRule: "none",
        execute: { type: "set-sort", field, dir: exactDir },
      };
      return {
        mode: "sorts",
        activeFacet: null,
        groups: [{ id: "sort-apply", heading: t.commandCategories.sorts, items: [item] }],
        items: [item],
        matchedModsCount: 0,
        isEn,
      };
    }

    // The same token can name a filter facet and a sort field. Section context decides:
    // filters show values, sorts show directions, and root defaults to filter values.
    const ambiguousFacet = term === "" ? resolveQueryField(key) : null;
    if (ambiguousFacet) {
      const valueItems =
        ctx.section === "sorts"
          ? []
          : buildFilterValueItems(ctx, t, ambiguousFacet, prefixBefore, key, term);
      const directionItems =
        ctx.section === "sorts" ? buildSortDirectionItems(ctx, t, field, key, dirMatches) : [];
      const groups: PaletteGroup[] = [];
      if (valueItems.length > 0) {
        groups.push({
          id: "filter-values",
          heading: t.filterFacetLabels[ambiguousFacet],
          items: valueItems,
        });
      }
      if (directionItems.length > 0) {
        groups.push({
          id: "sort-directions",
          heading: isEn ? "Sort direction" : "排序方向",
          items: directionItems,
        });
      }
      return {
        mode: valueItems.length > 0 ? "filter-values" : "sorts",
        activeFacet: valueItems.length > 0 ? ambiguousFacet : null,
        groups,
        items: groups.flatMap((g) => g.items),
        matchedModsCount: 0,
        isEn,
      };
    }

    if (dirMatches.length > 0) {
      const items = buildSortDirectionItems(ctx, t, field, key, dirMatches);
      return {
        mode: "sorts",
        activeFacet: null,
        groups: [{ id: "sort-directions", heading: isEn ? "Sort direction" : "排序方向", items }],
        items,
        matchedModsCount: 0,
        isEn,
      };
    }
  }

  // 4. Check if active segment is `<facetKey>:<partialOrEmpty>`
  if (colonIdx > 0) {
    const facet = resolveQueryField(segKey);
    if (facet && !isResolvedFacetValue(ctx, facet, segVal)) {
      const valueItems = buildFilterValueItems(ctx, t, facet, prefixBefore, segKey, segVal);
      const groups: PaletteGroup[] =
        valueItems.length > 0
          ? [{ id: "filter-values", heading: t.filterFacetLabels[facet], items: valueItems }]
          : [];

      return {
        mode: "filter-values",
        activeFacet: facet,
        groups,
        items: valueItems,
        matchedModsCount: 0,
        isEn,
      };
    }
  }

  // 5. Structured legacy query mode (e.g. `端测:服务端`, `Server：服务端`)
  const plan = parseQueryPlan(trimmed);
  if ((plan.filter && hasStructuredPredicates(plan.filter)) || plan.sort) {
    return buildQueryPreviewModel(ctx, plan);
  }

  // 6. General search across Actions, Sorts, Filters, and active server Mods
  const groups: PaletteGroup[] = [];
  const actions = buildAvailableActions(ctx, t, trimmed);
  if (actions.length > 0) {
    groups.push({ id: "actions", heading: t.commandCategories.actions, items: actions });
  }

  const sorts = buildSortItems(ctx, t, "", trimmed);
  if (sorts.length > 0) {
    groups.push({ id: "sorts", heading: t.commandCategories.sorts, items: sorts });
  }

  const facets = buildFilterFacetItems(ctx, t, "", trimmed);
  if (facets.length > 0) {
    groups.push({ id: "filters", heading: t.commandCategories.filters, items: facets });
  }

  const mods = (ctx.activeServer?.mods ?? [])
    .filter((m) =>
      matchesSearchTerms(trimmed, [m.nameZh ?? "", m.nameEn, m.modId, m.filename, ...m.categories]),
    )
    .slice(0, 30);

  if (mods.length > 0) {
    groups.push({
      id: "mods",
      heading: isEn
        ? `${ctx.activeServer?.name ?? ""} Mods`
        : `${ctx.activeServer?.name ?? ""} 模组`,
      items: mods.map((m) => buildModItem(m, "mods", isEn)),
    });
  }

  return {
    mode: "search",
    activeFacet: null,
    groups,
    items: groups.flatMap((g) => g.items),
    matchedModsCount: mods.length,
    isEn,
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

interface QueryRetargetContext {
  ctx: PaletteContextInput;
  t: UiCopy;
  baseFilters: string;
  baseSorts: string;
  currentSort: QueryPlan["sort"];
}

function retargetQueryItem(item: PaletteItem, retarget: QueryRetargetContext): PaletteItem {
  const { ctx, t, baseFilters, baseSorts, currentSort } = retarget;

  if (item.kind === "filter-facet") {
    const facet = item.id.slice("facet:".length) as FilterFacet;
    const content = appendFilterQueryClause(baseFilters, t.filterFacetLabels[facet], "");
    const edit = editQuerySections(ctx.inputValue, ctx.caret, "filters", content, "replace");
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
  if (facet && facet in t.filterFacetLabels) {
    const value = item.fillValue ?? item.primaryText;
    const content = appendFilterQueryClause(baseFilters, t.filterFacetLabels[facet], value);
    const edit = editQuerySections(ctx.inputValue, ctx.caret, "filters", content, "replace");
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
    const fieldLabel = t.sortFieldLabels[field];
    const content = dir ? `${fieldLabel}:${t.sortDirectionLabels[dir]}` : `${fieldLabel}:`;
    const edit = editQuerySections(
      ctx.inputValue,
      ctx.caret,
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

export function buildPaletteModel(ctx: PaletteContextInput): PaletteModelResult {
  const base = buildPaletteModelBase(ctx);
  const view = readQuerySectionsView(ctx.inputValue, ctx.caret);
  const retarget: QueryRetargetContext = {
    ctx,
    t: getCopy(ctx.language),
    baseFilters: stripIncompleteFacetCommand(ctx, stripDanglingHint(view.filters)),
    baseSorts: view.active?.kind === "sorts" ? stripIncompleteSortCommand(view.sorts) : view.sorts,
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
  language: UiLanguage;
  itemCount: number;
  selectedItem: PaletteItem | null;
  caretAtEnd: boolean;
  canGoBack?: boolean;
}): PaletteKeyHint[] {
  const isEn = input.language === "en";
  const hints: PaletteKeyHint[] = [];

  if (input.itemCount > 1) {
    hints.push({
      id: "navigate",
      keys: ["↑", "↓"],
      label: isEn ? "Navigate" : "选择",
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
      label: isEn ? "Fill" : "填充",
    });
  }

  if (input.selectedItem && !input.selectedItem.disabled) {
    let label = isEn ? "Run" : "执行";
    switch (input.selectedItem.kind) {
      case "filter-facet":
        label = isEn ? "Open" : "展开";
        break;
      case "sort":
        label = isEn ? "Sort" : "排序";
        break;
      case "filter-value":
        label = isEn ? "Filter" : "筛选";
        break;
      case "mod":
        label = isEn ? "Open link" : "打开外链";
        break;
      case "action":
        label =
          input.selectedItem.id === "apply-query"
            ? isEn
              ? "Apply"
              : "应用"
            : isEn
              ? "Run"
              : "执行";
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
      label: isEn ? "Back" : "返回",
    });
  }

  hints.push({
    id: "close",
    keys: ["Esc"],
    label: isEn ? "Exit" : "退出",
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
