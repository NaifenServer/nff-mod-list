import {
  CATEGORY_ZH,
  type CommandCategory,
  type FilterFacet,
  type ModItem,
  type ServerCatalog,
  SIDE_TAG_LABELS,
  type SideTag,
} from "./schema.js";
import { getSideTags } from "./side.js";

export type QueryField = FilterFacet;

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

export function resolveQueryField(rawKey: string): QueryField | null {
  return FIELD_ALIASES[rawKey.trim().toLowerCase()] ?? null;
}

export function resolveSideAlias(rawValue: string): SideTag | null {
  return SIDE_ALIASES[rawValue.trim().toLowerCase()] ?? null;
}

export function resolveCommandCategoryAlias(rawKey: string): CommandCategory | null {
  return COMMAND_CATEGORY_ALIASES[rawKey.trim().toLowerCase()] ?? null;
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

function splitColon(raw: string): { key: string; value: string } | null {
  const asciiIdx = raw.indexOf(":");
  const fullWidthIdx = raw.indexOf("：");
  let idx = -1;
  if (asciiIdx !== -1 && fullWidthIdx !== -1) {
    idx = Math.min(asciiIdx, fullWidthIdx);
  } else {
    idx = Math.max(asciiIdx, fullWidthIdx);
  }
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

export function parseSearchQuery(input: string): QueryNode | null {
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

function matchesText(mod: ModItem, qRaw: string): boolean {
  const q = qRaw.trim().toLowerCase();
  if (!q) return true;
  return (
    (mod.nameZh?.toLowerCase().includes(q) ?? false) ||
    mod.nameEn.toLowerCase().includes(q) ||
    mod.modId.toLowerCase().includes(q) ||
    mod.filename.toLowerCase().includes(q) ||
    (mod.description?.toLowerCase().includes(q) ?? false) ||
    mod.categories.some((c) => c.toLowerCase().includes(q))
  );
}

function matchesSideValue(mod: ModItem, rawValue: string): boolean {
  const alias = resolveSideAlias(rawValue);
  if (alias) {
    return getSideTags(mod.side).includes(alias);
  }
  const q = rawValue.trim().toLowerCase();
  if (!q) return true;
  const tagMatched = getSideTags(mod.side).some((tag) =>
    SIDE_TAG_LABELS[tag].toLowerCase().includes(q),
  );
  return (
    tagMatched || mod.side.toLowerCase().includes(q) || mod.sideDetail.toLowerCase().includes(q)
  );
}

function matchesCategoryValue(mod: ModItem, rawValue: string): boolean {
  const q = rawValue.trim().toLowerCase();
  if (!q) return true;
  const mappedZh = CATEGORY_ZH[q]?.toLowerCase();
  return mod.categories.some((cat) => {
    const lower = cat.toLowerCase();
    return lower.includes(q) || (mappedZh !== undefined && lower.includes(mappedZh));
  });
}

function isWildcardValue(rawValue: string): boolean {
  const q = rawValue.trim().toLowerCase();
  return q === "" || q === "*" || q === "all" || q === "全部" || q === "true";
}

export function matchesModQuery(
  mod: ModItem,
  node: QueryNode,
  context?: { server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion"> },
): boolean {
  switch (node.type) {
    case "and":
      return matchesModQuery(mod, node.left, context) && matchesModQuery(mod, node.right, context);
    case "or":
      return matchesModQuery(mod, node.left, context) || matchesModQuery(mod, node.right, context);
    case "not":
      return !matchesModQuery(mod, node.operand, context);
    case "text":
      return matchesText(mod, node.value);
    case "field": {
      switch (node.field) {
        case "side":
          return matchesSideValue(mod, node.value);
        case "category":
          return matchesCategoryValue(mod, node.value);
        case "mod":
          if (mod.kind === "plugin") return false;
          return isWildcardValue(node.value) ? true : matchesText(mod, node.value);
        case "plugin":
          if (mod.kind !== "plugin") return false;
          return isWildcardValue(node.value) ? true : matchesText(mod, node.value);
        case "server": {
          const q = node.value.trim().toLowerCase();
          if (context?.server) {
            const matchesServer =
              context.server.id.toLowerCase().includes(q) ||
              context.server.name.toLowerCase().includes(q);
            if (matchesServer) return true;
          }
          if (resolveSideAlias(node.value) !== null) {
            return matchesSideValue(mod, node.value);
          }
          return false;
        }
      }
    }
  }
}

export function extractServerTargetFromQuery(
  node: QueryNode,
  servers: readonly ServerCatalog[],
): ServerCatalog | null {
  let found: ServerCatalog | null = null;

  function visit(cur: QueryNode): void {
    if (found) return;
    if (cur.type === "field" && cur.field === "server") {
      const q = cur.value.trim().toLowerCase();
      if (!q) return;
      const exact = servers.find(
        (srv) => srv.id.toLowerCase() === q || srv.name.toLowerCase() === q,
      );
      if (exact) {
        found = exact;
        return;
      }
      if (resolveSideAlias(cur.value) === null) {
        const partial = servers.filter(
          (srv) => srv.id.toLowerCase().includes(q) || srv.name.toLowerCase().includes(q),
        );
        if (partial.length === 1) {
          found = partial[0];
        }
      }
      return;
    }
    if (cur.type === "and" || cur.type === "or") {
      visit(cur.left);
      visit(cur.right);
    } else if (cur.type === "not") {
      visit(cur.operand);
    }
  }

  visit(node);
  return found;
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
