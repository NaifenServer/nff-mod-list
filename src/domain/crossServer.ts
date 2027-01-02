import { t, tp, translateSideRequirement } from "../i18n/messages.js";
import type { ModItem, ServerCatalog } from "./shared/catalogSchema.js";
import { normalizeCategoryKey } from "./shared/categories.js";
import { getCollator } from "./collator.js";
import { type ExportOptions, formatExportDescription, formatModTitle } from "./exportFormat.js";
import { DEFAULT_LOCALE, type Locale } from "../i18n/locale.js";
import { getServerDisplayName } from "../i18n/catalog.js";
import { compareMods } from "./modFilter.js";
import type { SortDir, SortField } from "./ordering.js";
import { parseQueryPlan } from "./query/analyze.js";
import { matchesModQuery } from "./query/match.js";
import type { QueryNode } from "./query/types.js";
import { getModSearchCandidates, getServerSearchCandidates } from "./searchCandidates.js";
import type { SideTag } from "./shared/side.js";
import { getSideTags } from "./shared/side.js";

export interface CrossServerModEntry {
  key: string;
  server: ServerCatalog;
  mod: ModItem;
}

export interface ServerModGroup {
  server: ServerCatalog;
  entries: CrossServerModEntry[];
  totalInServer: number;
}

export function evaluateCrossServerFilter(
  servers: readonly ServerCatalog[],
  filter: QueryNode | null,
  locale: Locale = DEFAULT_LOCALE,
): CrossServerModEntry[] {
  const results: CrossServerModEntry[] = [];
  for (const server of servers) {
    for (const mod of server.mods) {
      if (filter && !matchesModQuery(mod, filter, { server, allServers: servers, locale })) {
        continue;
      }
      results.push({
        key: `${server.id}::${mod.id}`,
        server,
        mod,
      });
    }
  }
  return results;
}

export function evaluateCrossServerQuery(
  servers: readonly ServerCatalog[],
  paletteQuery: string,
  locale: Locale = DEFAULT_LOCALE,
): CrossServerModEntry[] {
  const plan = parseQueryPlan(paletteQuery);
  return evaluateCrossServerFilter(servers, plan.filter, locale);
}

export function filterCrossServerEntries(
  entries: readonly CrossServerModEntry[],
  options: {
    viewSearch: string;
    sideFilters: readonly SideTag[];
    categoryFilters: readonly string[];
    locale?: Locale;
  },
): CrossServerModEntry[] {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const normalizedCategoryFilters = new Set(options.categoryFilters.map(normalizeCategoryKey));
  const terms = options.viewSearch.trim().toLowerCase().split(/\s+/).filter(Boolean);

  return entries.filter(({ server, mod }) => {
    if (
      options.sideFilters.length > 0 &&
      !getSideTags(mod.side).some((tag) => options.sideFilters.includes(tag))
    ) {
      return false;
    }
    if (
      normalizedCategoryFilters.size > 0 &&
      !mod.categories.some((c) => normalizedCategoryFilters.has(normalizeCategoryKey(c)))
    ) {
      return false;
    }
    if (terms.length === 0) {
      return true;
    }
    const haystack = [
      ...getModSearchCandidates(mod, locale),
      ...getServerSearchCandidates(server, locale),
    ]
      .join(" ")
      .toLowerCase();

    return terms.every((term) => haystack.includes(term));
  });
}

export function sortCrossServerEntries(
  entries: readonly CrossServerModEntry[],
  sortBy: SortField,
  sortDir: SortDir,
  locale: Locale = DEFAULT_LOCALE,
): CrossServerModEntry[] {
  const collator = getCollator(locale);
  const dir = sortDir === "asc" ? 1 : -1;

  return [...entries].sort((a, b) => {
    const modDiff = compareMods(a.mod, b.mod, sortBy, dir, collator, locale);
    if (modDiff !== 0) return modDiff;
    return (
      collator.compare(
        getServerDisplayName(a.server, locale),
        getServerDisplayName(b.server, locale),
      ) * dir
    );
  });
}

export function groupEntriesByServer(
  entries: readonly CrossServerModEntry[],
  servers: readonly ServerCatalog[],
  sortBy: SortField,
  sortDir: SortDir,
  locale: Locale = DEFAULT_LOCALE,
): ServerModGroup[] {
  const buckets = new Map<string, CrossServerModEntry[]>();
  for (const entry of entries) {
    const list = buckets.get(entry.server.id);
    if (list) {
      list.push(entry);
    } else {
      buckets.set(entry.server.id, [entry]);
    }
  }

  const groups: ServerModGroup[] = [];
  for (const server of servers) {
    const groupEntries = buckets.get(server.id);
    if (!groupEntries || groupEntries.length === 0) continue;
    groups.push({
      server,
      entries: sortCrossServerEntries(groupEntries, sortBy, sortDir, locale),
      totalInServer: server.mods.length,
    });
  }
  return groups;
}

export function formatCrossServerExportText(
  entries: readonly CrossServerModEntry[],
  paletteQuery: string,
  locale: Locale = DEFAULT_LOCALE,
  options?: ExportOptions,
): string {
  const baseHeader = tp(locale, "filterView.exportHeader", entries.length);
  const header = paletteQuery.trim() ? `${baseHeader} [${paletteQuery.trim()}]` : baseHeader;
  const lines = entries.map(({ server, mod }, idx) => {
    const kindPrefix = `[${t(locale, mod.kind === "plugin" ? "export.kindPlugin" : "export.kindMod")}] `;
    const description = formatExportDescription(mod, locale, false, options);
    return `${idx + 1}. [${getServerDisplayName(server, locale)}] ${kindPrefix}${formatModTitle(mod, locale)} — v${mod.version} [${translateSideRequirement(mod.side, locale)}]${description ? ` — ${description}` : ""}`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}

export function formatCrossServerExportMarkdown(
  entries: readonly CrossServerModEntry[],
  paletteQuery: string,
  locale: Locale = DEFAULT_LOCALE,
  options?: ExportOptions,
): string {
  const baseHeader = tp(locale, "filterView.exportHeader", entries.length);
  const colServer = t(locale, "filterView.exportColServer");
  const colKind = t(locale, "export.mdColKind");
  const colName = t(locale, "export.mdColName");
  const colVersion = t(locale, "export.mdColVersion");
  const colSide = t(locale, "export.mdColSide");
  const colDescription = t(locale, "export.mdColDescription");
  const colLinks = t(locale, "export.mdColLinks");
  const queryLine = paletteQuery.trim() ? `\n\n> \`${paletteQuery.trim()}\`` : "";
  const header = `# ${baseHeader}${queryLine}\n\n| ${colServer} | ${colKind} | ${colName} | ${colVersion} | ${colSide} | ${colDescription} | ${colLinks} |\n| --- | --- | --- | --- | --- | --- | --- |`;
  const mcmodLabel = t(locale, "platform.mcmod");
  const localOnly = t(locale, "export.localOnly");
  const lines = entries.map(({ server, mod }) => {
    const kindLabel = t(locale, mod.kind === "plugin" ? "export.kindPlugin" : "export.kindMod");
    const links = [
      mod.links.modrinth ? `[Modrinth](${mod.links.modrinth})` : null,
      mod.links.curseforge ? `[CurseForge](${mod.links.curseforge})` : null,
      mod.links.mcmod ? `[${mcmodLabel}](${mod.links.mcmod})` : null,
    ]
      .filter(Boolean)
      .join(" / ");
    const description = formatExportDescription(mod, locale, true, options);
    return `| ${getServerDisplayName(server, locale)} | ${kindLabel} | ${formatModTitle(mod, locale)} | \`${mod.version}\` | ${translateSideRequirement(mod.side, locale)} | ${description} | ${links || localOnly} |`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}
