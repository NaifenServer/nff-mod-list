import { t } from "../../i18n/messages.js";
import type { ServerCatalog } from "../shared/catalogSchema.js";
import type { Locale } from "../../i18n/locale.js";
import { getServerDisplayName } from "../../i18n/catalog.js";
import { FACET_LABEL_KEYS, SECTION_WRAPPER_KEYS } from "./aliases.js";
import { parseQueryPlan } from "./analyze.js";
import { canonicalizeQueryForApply } from "./apply.js";
import { unescapeDoubleQuoted } from "./internal/lexer.js";
import { findQuerySections } from "./sections.js";
import { resolvePinnedServerId } from "./serverTargets.js";
import type { QueryNode } from "./types.js";

export { unescapeDoubleQuoted };

export function formatQuotedQueryValue(value: string): string {
  return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
}

function isOuterParenthesized(expr: string): boolean {
  if (!expr.startsWith("(") || !expr.endsWith(")")) return false;
  let inQuote = false;
  let depth = 0;
  for (let i = 0; i < expr.length; i += 1) {
    const ch = expr[i];
    if (inQuote) {
      if (ch === "\\" && i + 1 < expr.length) {
        i += 1;
        continue;
      }
      if (ch === '"') inQuote = false;
      continue;
    }
    if (ch === '"') {
      inQuote = true;
    } else if (ch === "(") {
      depth += 1;
    } else if (ch === ")") {
      depth -= 1;
      if (depth === 0 && i < expr.length - 1) return false;
    }
  }
  return depth === 0;
}

function wrapIfTopLevelOr(expr: string, filterAst: QueryNode | null): string {
  if (filterAst?.type === "or" && !isOuterParenthesized(expr)) {
    return `(${expr})`;
  }
  return expr;
}

function stripLoneJoiningAnd(chunk: string): string {
  return chunk
    .trim()
    .replace(/^AND\s+/i, "")
    .replace(/\s+AND$/i, "")
    .trim();
}

export function applyServerFilterToQuery(
  baseQuery: string,
  server: Pick<ServerCatalog, "id" | "name">,
  locale: Locale,
  allServers: readonly ServerCatalog[],
): string {
  const canonical = canonicalizeQueryForApply(baseQuery);
  const displayName = getServerDisplayName(server, locale);
  const hasDuplicateDisplayName = allServers.some(
    (other) =>
      other.id !== server.id &&
      getServerDisplayName(other, locale).toLowerCase() === displayName.toLowerCase(),
  );
  const serverValue = hasDuplicateDisplayName ? server.id : displayName;
  const serverClause = `${t(locale, FACET_LABEL_KEYS.server)}:${formatQuotedQueryValue(serverValue)}`;
  const filterWrap = t(locale, SECTION_WRAPPER_KEYS.filters);

  if (!canonical) {
    return `${filterWrap}:(${serverClause})`;
  }

  const plan = parseQueryPlan(canonical);
  if (resolvePinnedServerId(plan.filter, allServers, locale) === server.id) {
    return canonical;
  }

  const sections = findQuerySections(canonical);
  const filterSection = sections.find((s) => s.kind === "filters");
  if (filterSection) {
    const inner = canonical.slice(filterSection.contentStart, filterSection.contentEnd).trim();
    const nextInner = inner
      ? `${wrapIfTopLevelOr(inner, parseQueryPlan(inner).filter)} AND ${serverClause}`
      : serverClause;
    return `${canonical.slice(0, filterSection.contentStart)}${nextInner}${canonical.slice(filterSection.contentEnd)}`;
  }

  const sortSections = sections.filter((s) => s.kind === "sorts");
  if (sortSections.length === 0) {
    const wrapped = wrapIfTopLevelOr(canonical, plan.filter);
    return `${filterWrap}:(${wrapped} AND ${serverClause})`;
  }

  const outsideParts: string[] = [];
  let cursor = 0;
  for (const section of sortSections) {
    if (section.start > cursor) {
      const part = stripLoneJoiningAnd(canonical.slice(cursor, section.start));
      if (part) outsideParts.push(part);
    }
    cursor = section.end;
  }
  if (cursor < canonical.length) {
    const tail = stripLoneJoiningAnd(canonical.slice(cursor));
    if (tail) outsideParts.push(tail);
  }

  const rawFilter = outsideParts.join(" AND ").trim();
  const sortText = sortSections
    .map((s) => canonical.slice(s.start, s.end).trim())
    .filter(Boolean)
    .join(" AND ");

  if (!rawFilter) {
    return sortText
      ? `${filterWrap}:(${serverClause}) AND ${sortText}`
      : `${filterWrap}:(${serverClause})`;
  }
  const wrapped = wrapIfTopLevelOr(rawFilter, plan.filter);
  const filterPart = `${filterWrap}:(${wrapped} AND ${serverClause})`;
  return sortText ? `${filterPart} AND ${sortText}` : filterPart;
}
