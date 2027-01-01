import type { ServerCatalog } from "../catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "../locale.js";
import { getServerNameCandidates } from "../searchCandidates.js";
import { resolveSideAlias } from "./aliases.js";
import type { QueryNode } from "./types.js";

export function serverValueTargetsServer(
  rawValue: string,
  server: ServerCatalog,
  allServers: readonly ServerCatalog[],
  locale: Locale,
): boolean | null {
  const q = rawValue.trim().toLowerCase();
  if (!q) return null;
  const candidateNames = getServerNameCandidates(server, locale).map((name) => name.toLowerCase());
  const exactAny = allServers.some((srv) =>
    getServerNameCandidates(srv, locale).some((name) => name.toLowerCase() === q),
  );
  if (exactAny) {
    return candidateNames.includes(q);
  }
  if (resolveSideAlias(rawValue) !== null) {
    return null;
  }
  const partialMatches = allServers.filter((srv) =>
    getServerNameCandidates(srv, locale).some((name) => name.toLowerCase().includes(q)),
  );
  if (partialMatches.length > 0) {
    return partialMatches.some((srv) => srv.id === server.id);
  }
  return false;
}

function evalServerConstraint(
  node: QueryNode,
  server: ServerCatalog,
  allServers: readonly ServerCatalog[],
  locale: Locale,
): boolean | null {
  switch (node.type) {
    case "field":
      if (node.field !== "server") return null;
      return serverValueTargetsServer(node.value, server, allServers, locale);
    case "not": {
      const inner = evalServerConstraint(node.operand, server, allServers, locale);
      return inner === null ? null : !inner;
    }
    case "and": {
      const left = evalServerConstraint(node.left, server, allServers, locale);
      const right = evalServerConstraint(node.right, server, allServers, locale);
      if (left === false || right === false) return false;
      if (left === true && right === true) return true;
      if (left !== null) return left;
      return right;
    }
    case "or": {
      const left = evalServerConstraint(node.left, server, allServers, locale);
      const right = evalServerConstraint(node.right, server, allServers, locale);
      if (left === null || right === null) return null;
      return left || right;
    }
  }
}

function hasServerTargetPredicate(
  node: QueryNode,
  servers: readonly ServerCatalog[],
  locale: Locale,
): boolean {
  switch (node.type) {
    case "field":
      if (node.field !== "server") return false;
      return servers.some(
        (srv) => serverValueTargetsServer(node.value, srv, servers, locale) !== null,
      );
    case "not":
      return hasServerTargetPredicate(node.operand, servers, locale);
    case "and":
    case "or":
      return (
        hasServerTargetPredicate(node.left, servers, locale) ||
        hasServerTargetPredicate(node.right, servers, locale)
      );
  }
}

/**
 * Computes the effective server pool for downstream facet completions, subtracting negated
 * `Server:` clauses and combining positive + negative constraints. Returns `null` when the
 * query has no server-targeting `Server:` predicates.
 */
export function resolveEffectiveServerPool(
  node: QueryNode | null,
  servers: readonly ServerCatalog[],
  locale: Locale = DEFAULT_LOCALE,
): ServerCatalog[] | null {
  if (!node || !hasServerTargetPredicate(node, servers, locale)) return null;
  return servers.filter((srv) => evalServerConstraint(node, srv, servers, locale) !== false);
}

export function extractServerTargetsFromQuery(
  node: QueryNode,
  servers: readonly ServerCatalog[],
  locale: Locale = DEFAULT_LOCALE,
): ServerCatalog[] {
  return resolveEffectiveServerPool(node, servers, locale) ?? [];
}

export function hasStructuredPredicates(node: QueryNode | null): boolean {
  return node !== null;
}

/**
 * Returns the server id if the query already has a top-level positive `AND` `Server:` conjunct
 * uniquely matching a single server.
 */
export function resolvePinnedServerId(
  node: QueryNode | null,
  servers: readonly ServerCatalog[],
  locale: Locale = DEFAULT_LOCALE,
): string | null {
  if (!node) return null;
  if (node.type === "and") {
    return (
      resolvePinnedServerId(node.left, servers, locale) ??
      resolvePinnedServerId(node.right, servers, locale)
    );
  }
  if (node.type !== "field" || node.field !== "server") return null;
  const matches = servers.filter(
    (srv) => serverValueTargetsServer(node.value, srv, servers, locale) === true,
  );
  return matches.length === 1 ? matches[0].id : null;
}
