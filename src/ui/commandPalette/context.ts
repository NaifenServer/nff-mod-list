import type { ModItem } from "../../domain/catalogSchema.js";
import {
  type CrossServerModEntry,
  evaluateCrossServerQuery,
  filterCrossServerEntries,
} from "../../domain/crossServer.js";
import { getServerDisplayName } from "../../domain/localize/catalog.js";
import { computeAvailableCategories, computeSideCounts } from "../../domain/modFilter.js";
import { analyzeQuery } from "../../domain/query/analyze.js";
import { autoCloseTrailingQuery } from "../../domain/query/apply.js";
import { resolveEffectiveServerPool } from "../../domain/query/serverTargets.js";
import type { PaletteContextInput } from "./types.js";

export function withEffectiveServerContext(ctx: PaletteContextInput): PaletteContextInput {
  const closed = autoCloseTrailingQuery(ctx.inputValue);
  const filter = analyzeQuery(closed, undefined, { forApply: true }).plan.filter;
  const pool = resolveEffectiveServerPool(filter, ctx.servers, ctx.locale);
  if (!pool) return ctx;
  if (pool.length === 1) {
    const target = pool[0];
    if (target.id === ctx.activeServer?.id) return ctx;
    return {
      ...ctx,
      activeServer: target,
      availableCategories: computeAvailableCategories(target.mods, ctx.locale),
      sideCounts: computeSideCounts(target.mods),
    };
  }
  const seenModIds = new Set<string>();
  const pooledMods: ModItem[] = [];
  for (const srv of pool) {
    for (const mod of srv.mods) {
      if (!seenModIds.has(mod.id)) {
        seenModIds.add(mod.id);
        pooledMods.push(mod);
      }
    }
  }
  return {
    ...ctx,
    activeServer: pool[0]
      ? {
          ...pool[0],
          id: pool.map((srv) => srv.id).join("+"),
          name: pool.map((srv) => getServerDisplayName(srv, ctx.locale)).join(" + "),
          mods: pooledMods,
        }
      : null,
    availableCategories: computeAvailableCategories(pooledMods, ctx.locale),
    sideCounts: computeSideCounts(pooledMods),
  };
}

export function evaluatePaletteMatches(
  ctx: PaletteContextInput,
  query: string,
): CrossServerModEntry[] {
  const closed = autoCloseTrailingQuery(query);
  const pool = evaluateCrossServerQuery(ctx.servers, closed, ctx.locale);
  return filterCrossServerEntries(pool, {
    viewSearch: "",
    sideFilters: ctx.sideFilters,
    categoryFilters: ctx.categoryFilters,
    locale: ctx.locale,
  });
}

export function countFilteredCrossServer(ctx: PaletteContextInput, query: string): number {
  return evaluatePaletteMatches(ctx, query).length;
}
