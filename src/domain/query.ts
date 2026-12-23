import { DEFAULT_LOCALE, translateCategory, translateSideTag } from "../i18n/index.js";
import { getModDescriptionDisplay, getModDisplayNames, getServerDisplayName } from "./localize.js";
import {
  type ActiveSortField,
  CANONICAL_CATEGORY_KEYS,
  COMMAND_CATEGORY_ORDER,
  type CommandCategory,
  FILTER_FACET_ORDER,
  type FilterFacet,
  type Locale,
  type ModItem,
  normalizeCategoryKey,
  type ServerCatalog,
  SIDE_FACET_ORDER,
  type SideTag,
  type SortDir,
} from "./schema.js";
import { getSideTags } from "./side.js";

export type QueryField = FilterFacet;

export type QuerySectionKind = "filters" | "sorts";

export interface QuerySection {
  kind: QuerySectionKind;
  start: number;
  end: number;
  contentStart: number;
  contentEnd: number;
  closed: boolean;
}

export interface QueryPlan {
  filter: QueryNode | null;
  sort: { field: ActiveSortField; dir: SortDir } | null;
}

export type QueryNode =
  | { type: "and"; left: QueryNode; right: QueryNode }
  | { type: "or"; left: QueryNode; right: QueryNode }
  | { type: "not"; operand: QueryNode }
  | { type: "field"; field: QueryField; rawKey: string; value: string }
  | { type: "text"; value: string };

type Token =
  | { type: "lparen" }
  | { type: "rparen" }
  | { type: "and" }
  | { type: "or" }
  | { type: "not" }
  | { type: "term"; raw: string; quoted: boolean };

const FIELD_ALIASES: Record<string, QueryField> = {
  side: "side",
  端侧: "side",
  端测: "side",
  端: "side",
  category: "category",
  categories: "category",
  cat: "category",
  分类: "category",
  类: "category",
  server: "server",
  srv: "server",
  服务器: "server",
  服: "server",
  mod: "mod",
  mods: "mod",
  模组: "mod",
  plugin: "plugin",
  plugins: "plugin",
  插件: "plugin",
};

const SIDE_ALIASES: Record<string, SideTag> = {
  server: "server",
  "server-side": "server",
  serverside: "server",
  server_side: "server",
  server_only: "server",
  "server-only": "server",
  服务端: "server",
  仅服务端: "server",
  双端: "server",
  双端必需: "server",
  服: "server",
  client: "client",
  "client-side": "client",
  clientside: "client",
  client_side: "client",
  client_only: "client",
  "client-only": "client",
  client_optional: "client",
  客户端: "client",
  仅客户端: "client",
  客户端可选: "client",
  客: "client",
  unknown: "unknown",
  未知: "unknown",
  未知端侧: "unknown",
  待确认: "unknown",
};

const COMMAND_CATEGORY_ALIASES: Record<string, CommandCategory> = {
  action: "actions",
  actions: "actions",
  快捷操作: "actions",
  操作: "actions",
  sort: "sorts",
  sorts: "sorts",
  排序: "sorts",
  filter: "filters",
  filters: "filters",
  过滤器: "filters",
  筛选: "filters",
};

const SORT_FIELD_ALIASES: Record<string, ActiveSortField> = {
  name: "name",
  名称: "name",
  side: "side",
  端侧: "side",
  端测: "side",
};

const SORT_DIRECTION_ALIASES: Record<string, SortDir> = {
  asc: "asc",
  升序: "asc",
  升: "asc",
  desc: "desc",
  dsc: "desc",
  降序: "desc",
  降: "desc",
};

function groupAliases<K extends string>(
  table: Record<string, K>,
  keys: readonly K[],
): Record<K, readonly string[]> {
  const grouped = {} as Record<K, string[]>;
  for (const key of keys) {
    grouped[key] = [];
  }
  for (const [alias, target] of Object.entries(table)) {
    grouped[target].push(alias);
  }
  return grouped;
}

export const FIELD_ALIAS_LIST: Record<QueryField, readonly string[]> = groupAliases(
  FIELD_ALIASES,
  FILTER_FACET_ORDER,
);

export const COMMAND_CATEGORY_ALIAS_LIST: Record<CommandCategory, readonly string[]> = groupAliases(
  COMMAND_CATEGORY_ALIASES,
  COMMAND_CATEGORY_ORDER,
);

export const SORT_DIRECTION_ALIAS_LIST: Record<SortDir, readonly string[]> = groupAliases(
  SORT_DIRECTION_ALIASES,
  ["asc", "desc"],
);

export function resolveQueryField(rawKey: string): QueryField | null {
  return FIELD_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveSortField(raw: string): ActiveSortField | null {
  return SORT_FIELD_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function resolveSortDirection(raw: string): SortDir | null {
  return SORT_DIRECTION_ALIASES[raw.trim().toLowerCase()] ?? null;
}

export function resolveSideAlias(rawValue: string): SideTag | null {
  return SIDE_ALIASES[rawValue.trim().toLowerCase()] ?? null;
}

export function resolveCommandCategoryAlias(rawKey: string): CommandCategory | null {
  return COMMAND_CATEGORY_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveQuerySectionKind(rawKey: string): QuerySectionKind | null {
  const category = resolveCommandCategoryAlias(rawKey);
  return category === "filters" || category === "sorts" ? category : null;
}

function unquote(value: string): string {
  const trimmed = value.trim();
  if (
    trimmed.length >= 2 &&
    ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
      (trimmed.startsWith("'") && trimmed.endsWith("'")))
  ) {
    return trimmed.slice(1, -1);
  }
  return trimmed;
}

export function findFirstColonIndex(raw: string): number {
  const asciiIdx = raw.indexOf(":");
  const fullWidthIdx = raw.indexOf("：");
  if (asciiIdx !== -1 && fullWidthIdx !== -1) {
    return Math.min(asciiIdx, fullWidthIdx);
  }
  return Math.max(asciiIdx, fullWidthIdx);
}

function splitColon(raw: string): { key: string; value: string } | null {
  const idx = findFirstColonIndex(raw);
  if (idx <= 0) return null;
  return {
    key: raw.slice(0, idx),
    value: raw.slice(idx + 1),
  };
}

function tokenizeQuery(input: string): Token[] {
  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (/\s/.test(ch)) {
      i += 1;
      continue;
    }

    if (ch === "(") {
      tokens.push({ type: "lparen" });
      i += 1;
      continue;
    }
    if (ch === ")") {
      tokens.push({ type: "rparen" });
      i += 1;
      continue;
    }

    if (ch === '"' || ch === "'") {
      const quote = ch;
      i += 1;
      let buf = "";
      while (i < input.length && input[i] !== quote) {
        if (input[i] === "\\" && i + 1 < input.length) {
          i += 1;
        }
        buf += input[i];
        i += 1;
      }
      if (i < input.length && input[i] === quote) {
        i += 1;
      }
      if (buf.length > 0) {
        tokens.push({ type: "term", raw: buf, quoted: true });
      }
      continue;
    }

    let raw = "";
    while (i < input.length) {
      const cur = input[i];
      if (/\s/.test(cur) || cur === "(" || cur === ")") {
        break;
      }
      if (cur === '"' || cur === "'") {
        const quote = cur;
        raw += quote;
        i += 1;
        while (i < input.length && input[i] !== quote) {
          if (input[i] === "\\" && i + 1 < input.length) {
            raw += input[i];
            i += 1;
          }
          raw += input[i];
          i += 1;
        }
        if (i < input.length && input[i] === quote) {
          raw += quote;
          i += 1;
        }
        continue;
      }
      raw += cur;
      i += 1;
    }

    const upper = raw.toUpperCase();
    if (upper === "AND" || raw === "&&") {
      tokens.push({ type: "and" });
    } else if (upper === "OR" || raw === "||") {
      tokens.push({ type: "or" });
    } else if (upper === "NOT") {
      tokens.push({ type: "not" });
    } else if (raw.length > 0) {
      tokens.push({ type: "term", raw, quoted: false });
    }
  }

  return tokens;
}

function parseFilterExpression(input: string): QueryNode | null {
  const tokens = tokenizeQuery(input);
  if (tokens.length === 0) return null;

  let pos = 0;

  function peek(): Token | undefined {
    return tokens[pos];
  }

  function consume(): Token | undefined {
    const token = tokens[pos];
    pos += 1;
    return token;
  }

  function canStartPrimary(token: Token | undefined): boolean {
    if (!token) return false;
    return token.type === "lparen" || token.type === "not" || token.type === "term";
  }

  function parseOr(): QueryNode | null {
    let left = parseAnd();
    while (peek()?.type === "or") {
      consume();
      const right = parseAnd();
      if (!left) {
        left = right;
      } else if (right) {
        left = { type: "or", left, right };
      }
    }
    return left;
  }

  function parseAnd(): QueryNode | null {
    let left = parseNot();
    while (true) {
      const next = peek();
      if (!next) break;
      if (next.type === "and") {
        consume();
        const right = parseNot();
        if (!left) {
          left = right;
        } else if (right) {
          left = { type: "and", left, right };
        }
        continue;
      }
      if (canStartPrimary(next)) {
        const right = parseNot();
        if (!left) {
          left = right;
        } else if (right) {
          left = { type: "and", left, right };
        }
        continue;
      }
      break;
    }
    return left;
  }

  function parseNot(): QueryNode | null {
    const next = peek();
    if (next?.type === "not") {
      consume();
      const operand = parseNot();
      return operand ? { type: "not", operand } : null;
    }
    if (next?.type === "term" && !next.quoted && next.raw.startsWith("-") && next.raw.length > 1) {
      consume();
      const innerRaw = next.raw.slice(1);
      const inner = parseTerm(innerRaw, false);
      return inner ? { type: "not", operand: inner } : null;
    }
    return parsePrimary();
  }

  function parseTerm(raw: string, quoted: boolean): QueryNode | null {
    if (quoted) {
      const cleaned = raw.trim();
      return cleaned ? { type: "text", value: cleaned } : null;
    }

    const split = splitColon(raw);
    if (split) {
      const field = resolveQueryField(split.key);
      if (field) {
        let val = unquote(split.value);
        if (!val) {
          const following = peek();
          if (following?.type === "term") {
            consume();
            val = unquote(following.raw);
          }
        }
        if (!val) {
          return null;
        }
        return { type: "field", field, rawKey: split.key, value: val };
      }
    }

    const cleaned = unquote(raw);
    return cleaned ? { type: "text", value: cleaned } : null;
  }

  function parsePrimary(): QueryNode | null {
    const next = peek();
    if (!next) return null;

    if (next.type === "lparen") {
      consume();
      const inner = parseOr();
      if (peek()?.type === "rparen") {
        consume();
      }
      return inner;
    }

    if (next.type === "term") {
      consume();
      return parseTerm(next.raw, next.quoted);
    }

    if (next.type === "rparen") {
      consume();
      return null;
    }

    return null;
  }

  let root = parseOr();
  while (pos < tokens.length) {
    const before = pos;
    const extra = parseOr();
    if (extra) {
      root = root ? { type: "and", left: root, right: extra } : extra;
    }
    if (pos === before) {
      pos += 1;
    }
  }
  return root;
}

function matchSectionHeader(
  input: string,
  index: number,
): { kind: QuerySectionKind; contentStart: number } | null {
  if (index > 0 && !/[\s()&|,;]/.test(input[index - 1])) return null;
  let cursor = index;
  while (cursor < input.length && !/[\s:：()"']/.test(input[cursor])) cursor += 1;
  if (cursor === index) return null;
  const kind = resolveQuerySectionKind(input.slice(index, cursor));
  if (!kind) return null;
  while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
  if (input[cursor] !== ":" && input[cursor] !== "：") return null;
  cursor += 1;
  while (cursor < input.length && /\s/.test(input[cursor])) cursor += 1;
  if (input[cursor] !== "(") return null;
  return { kind, contentStart: cursor + 1 };
}

export function findQuerySections(input: string): QuerySection[] {
  const sections: QuerySection[] = [];
  let depth = 0;
  let quote: string | null = null;
  let i = 0;

  while (i < input.length) {
    const ch = input[i];
    if (quote) {
      if (ch === "\\" && i + 1 < input.length) {
        i += 2;
        continue;
      }
      if (ch === quote) quote = null;
      i += 1;
      continue;
    }
    if (ch === '"' || ch === "'") {
      quote = ch;
      i += 1;
      continue;
    }
    if (ch === "(") {
      depth += 1;
      i += 1;
      continue;
    }
    if (ch === ")") {
      depth = Math.max(0, depth - 1);
      i += 1;
      continue;
    }

    const header = depth === 0 ? matchSectionHeader(input, i) : null;
    if (!header) {
      i += 1;
      continue;
    }

    let nested = 1;
    let innerQuote: string | null = null;
    let cursor = header.contentStart;
    let closed = false;
    while (cursor < input.length) {
      const cur = input[cursor];
      if (innerQuote) {
        if (cur === "\\" && cursor + 1 < input.length) {
          cursor += 2;
          continue;
        }
        if (cur === innerQuote) innerQuote = null;
        cursor += 1;
        continue;
      }
      if (cur === '"' || cur === "'") {
        innerQuote = cur;
        cursor += 1;
        continue;
      }
      if (cur === "(") {
        nested += 1;
        cursor += 1;
        continue;
      }
      if (cur === ")") {
        nested -= 1;
        if (nested === 0) {
          closed = true;
          break;
        }
      }
      cursor += 1;
    }

    const contentEnd = closed ? cursor : input.length;
    sections.push({
      kind: header.kind,
      start: i,
      end: closed ? cursor + 1 : input.length,
      contentStart: header.contentStart,
      contentEnd,
      closed,
    });
    i = closed ? cursor + 1 : input.length;
  }

  return sections;
}

function parseSortSpec(content: string): { field: ActiveSortField; dir: SortDir } | null {
  let sort: { field: ActiveSortField; dir: SortDir } | null = null;
  for (const clause of content.split(/\s+and\s+|\s*&&\s*/i)) {
    const split = splitColon(clause.trim());
    if (!split) continue;
    const field = resolveSortField(split.key);
    const direction = resolveSortDirection(split.value);
    if (field && direction) sort = { field, dir: direction };
  }
  return sort;
}

function combineAnd(left: QueryNode | null, right: QueryNode | null): QueryNode | null {
  if (!left) return right;
  if (!right) return left;
  return { type: "and", left, right };
}

export function parseQueryPlan(input: string): QueryPlan {
  const sections = findQuerySections(input);
  const legacyChunks: string[] = [];
  let filter: QueryNode | null = null;
  let sort: QueryPlan["sort"] = null;
  let cursor = 0;

  for (const section of sections) {
    if (section.start > cursor) legacyChunks.push(input.slice(cursor, section.start));
    if (section.kind === "filters") {
      filter = combineAnd(
        filter,
        parseFilterExpression(input.slice(section.contentStart, section.contentEnd)),
      );
    } else {
      sort = parseSortSpec(input.slice(section.contentStart, section.contentEnd)) ?? sort;
    }
    cursor = section.end;
  }
  if (cursor < input.length) legacyChunks.push(input.slice(cursor));

  const legacyText = legacyChunks.join(" ").trim();
  if (legacyText) filter = combineAnd(filter, parseFilterExpression(legacyText));
  return { filter, sort };
}

export function parseSearchQuery(input: string): QueryNode | null {
  return parseQueryPlan(input).filter;
}

export function getServerNameCandidates(
  server: Pick<ServerCatalog, "id" | "name">,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  return [getServerDisplayName(server, locale), server.id];
}

export function getServerSearchCandidates(
  server: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  return [...getServerNameCandidates(server, locale), server.loader, server.mcVersion];
}

export function getModSearchCandidates(
  mod: Pick<
    ModItem,
    | "modId"
    | "nameEn"
    | "nameZh"
    | "description"
    | "translatedDescription"
    | "filename"
    | "categories"
  >,
  locale: Locale = DEFAULT_LOCALE,
): string[] {
  const names = getModDisplayNames(mod, locale);
  const descDisplay = getModDescriptionDisplay(mod, locale, "hover");
  return [
    names.primary,
    names.secondary ?? "",
    descDisplay?.original ?? "",
    descDisplay?.translated ?? "",
    mod.modId,
    mod.filename,
    ...mod.categories.flatMap((category) => [
      category,
      normalizeCategoryKey(category),
      translateCategory(category, locale),
    ]),
  ];
}

function matchesText(mod: ModItem, qRaw: string, locale: Locale): boolean {
  const q = qRaw.trim().toLowerCase();
  if (!q) return true;
  return getModSearchCandidates(mod, locale).some((candidate) =>
    candidate.toLowerCase().includes(q),
  );
}

function matchesSideValue(mod: ModItem, rawValue: string, locale: Locale): boolean {
  const alias = resolveSideAlias(rawValue);
  if (alias) {
    return getSideTags(mod.side).includes(alias);
  }
  const q = rawValue.trim().toLowerCase();
  if (!q) return true;
  const tags = getSideTags(mod.side);
  const tagMatched = SIDE_FACET_ORDER.some(
    (tag) => tags.includes(tag) && translateSideTag(tag, locale).toLowerCase().includes(q),
  );
  return (
    tagMatched || mod.side.toLowerCase().includes(q) || mod.sideDetail.toLowerCase().includes(q)
  );
}

function matchesCategoryValue(mod: ModItem, rawValue: string, locale: Locale): boolean {
  const q = rawValue.trim().toLowerCase();
  if (!q) return true;
  const normalized = normalizeCategoryKey(rawValue.trim());
  const canonical = (CANONICAL_CATEGORY_KEYS as readonly string[]).includes(normalized)
    ? normalized
    : null;
  return mod.categories.some((cat) => {
    const key = normalizeCategoryKey(cat);
    return (
      cat.toLowerCase().includes(q) ||
      key.toLowerCase().includes(q) ||
      (canonical !== null && key === canonical) ||
      translateCategory(cat, locale).toLowerCase().includes(q)
    );
  });
}

function isWildcardValue(rawValue: string): boolean {
  const q = rawValue.trim().toLowerCase();
  return q === "" || q === "*" || q === "all" || q === "全部" || q === "true";
}

export function matchesModQuery(
  mod: ModItem,
  node: QueryNode,
  context?: {
    server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">;
    locale?: Locale;
  },
): boolean {
  const locale = context?.locale ?? DEFAULT_LOCALE;
  switch (node.type) {
    case "and":
      return matchesModQuery(mod, node.left, context) && matchesModQuery(mod, node.right, context);
    case "or":
      return matchesModQuery(mod, node.left, context) || matchesModQuery(mod, node.right, context);
    case "not":
      return !matchesModQuery(mod, node.operand, context);
    case "text":
      return matchesText(mod, node.value, locale);
    case "field": {
      switch (node.field) {
        case "side":
          return matchesSideValue(mod, node.value, locale);
        case "category":
          return matchesCategoryValue(mod, node.value, locale);
        case "mod":
          if (mod.kind === "plugin") return false;
          return isWildcardValue(node.value) ? true : matchesText(mod, node.value, locale);
        case "plugin":
          if (mod.kind !== "plugin") return false;
          return isWildcardValue(node.value) ? true : matchesText(mod, node.value, locale);
        case "server": {
          const q = node.value.trim().toLowerCase();
          if (context?.server) {
            const matchesServer = getServerNameCandidates(context.server, locale).some(
              (candidate) => candidate.toLowerCase().includes(q),
            );
            if (matchesServer) return true;
          }
          if (resolveSideAlias(node.value) !== null) {
            return matchesSideValue(mod, node.value, locale);
          }
          return false;
        }
      }
    }
  }
}

export function extractServerTargetsFromQuery(
  node: QueryNode,
  servers: readonly ServerCatalog[],
  locale: Locale = DEFAULT_LOCALE,
): ServerCatalog[] {
  const matchedIds = new Set<string>();
  const namesById = new Map(
    servers.map((server) => [
      server.id,
      getServerNameCandidates(server, locale).map((name) => name.toLowerCase()),
    ]),
  );

  function visit(cur: QueryNode): void {
    if (cur.type === "field" && cur.field === "server") {
      const q = cur.value.trim().toLowerCase();
      if (!q) return;
      const exact = servers.find((srv) => namesById.get(srv.id)?.includes(q));
      if (exact) {
        matchedIds.add(exact.id);
        return;
      }
      if (resolveSideAlias(cur.value) === null) {
        const partial = servers.filter((srv) =>
          namesById.get(srv.id)?.some((name) => name.includes(q)),
        );
        if (partial.length === 1) {
          matchedIds.add(partial[0].id);
        }
      }
      return;
    }
    if (cur.type === "and" || cur.type === "or") {
      visit(cur.left);
      visit(cur.right);
    }
  }

  visit(node);
  return servers.filter((srv) => matchedIds.has(srv.id));
}

export function hasStructuredPredicates(node: QueryNode | null): boolean {
  if (!node) return false;
  switch (node.type) {
    case "field":
    case "and":
    case "or":
    case "not":
      return true;
    case "text":
      return false;
  }
}
