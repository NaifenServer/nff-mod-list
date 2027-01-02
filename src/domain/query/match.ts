import { translateCategory, translateSideTag } from "../../i18n/messages.js";
import type { ModItem, ServerCatalog } from "../shared/catalogSchema.js";
import { CANONICAL_CATEGORY_KEYS, normalizeCategoryKey } from "../shared/categories.js";
import { DEFAULT_LOCALE, type Locale } from "../../i18n/locale.js";
import {
  getModSearchCandidates,
  getServerNameCandidates,
  matchesSearchCandidates,
} from "../searchCandidates.js";
import { getSideTags, SIDE_FACET_ORDER } from "../shared/side.js";
import { resolveSideAlias } from "./aliases.js";
import type { QueryNode } from "./types.js";

function matchesText(mod: ModItem, qRaw: string, locale: Locale): boolean {
  return matchesSearchCandidates(qRaw, getModSearchCandidates(mod, locale));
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

export function matchesModQuery(
  mod: ModItem,
  node: QueryNode,
  context?: {
    server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">;
    allServers?: readonly Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">[];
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
    case "field": {
      switch (node.field) {
        case "side":
          return matchesSideValue(mod, node.value, locale);
        case "category":
          return matchesCategoryValue(mod, node.value, locale);
        case "mod":
          if (mod.kind === "plugin") return false;
          return node.wildcard ? true : matchesText(mod, node.value, locale);
        case "plugin":
          if (mod.kind !== "plugin") return false;
          return node.wildcard ? true : matchesText(mod, node.value, locale);
        case "server": {
          const q = node.value.trim().toLowerCase();
          if (context?.server) {
            const candidateNames = getServerNameCandidates(context.server, locale).map(
              (candidate) => candidate.toLowerCase(),
            );
            const exactAny = context.allServers?.some((srv) =>
              getServerNameCandidates(srv, locale).some(
                (candidate) => candidate.toLowerCase() === q,
              ),
            );
            if (exactAny) {
              return candidateNames.includes(q);
            }
            const matchesServer = candidateNames.some((candidate) => candidate.includes(q));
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
