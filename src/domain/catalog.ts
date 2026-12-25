import {
  DEFAULT_LOCALE,
  t,
  tp,
  translateCategory,
  translateSideRequirement,
} from "../i18n/index.js";
import {
  getModDisplayNames,
  getModLocalizedDescription,
  getModLocalizedName,
  getServerDisplayName,
} from "./localize.js";
import {
  findQuerySections,
  getModSearchCandidates,
  getServerSearchCandidates,
  matchesModQuery,
  parseQueryPlan,
} from "./query.js";
import {
  CATEGORY_SLUG_TO_KEY,
  type CachedModRecord,
  type CachedTranslation,
  type CommunityIndexEntry,
  type EntryKind,
  type Locale,
  type ModItem,
  type ModOverride,
  normalizeCategoryKey,
  type RawInventoryRequest,
  type RawModFile,
  type SearchFallbacks,
  type ServerCatalog,
  type ServerConfigEntry,
  type ServerConfigOverride,
  type ServerLoader,
  type ServerSource,
  SIDE_ORDER,
  type SideTag,
  type SortDir,
  type SortField,
} from "./schema.js";
import { getSideTags, resolveSideRequirement } from "./side.js";

const collators = new Map<Locale, Intl.Collator>();

export function getCollator(locale: Locale = DEFAULT_LOCALE): Intl.Collator {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(locale === "zh-CN" ? "zh-Hans-CN" : "en", {
      sensitivity: "base",
      numeric: true,
    });
    collators.set(locale, collator);
  }
  return collator;
}

/** Strip // and /* *\/ JSONC comments while preserving string literals such as https:// URLs. */
export function stripJsoncComments(source: string): string {
  let out = "";
  let inString = false;
  let escaped = false;

  for (let i = 0; i < source.length; i += 1) {
    const ch = source[i];
    const next = source[i + 1] ?? "";

    if (inString) {
      out += ch;
      if (escaped) {
        escaped = false;
      } else if (ch === "\\") {
        escaped = true;
      } else if (ch === '"') {
        inString = false;
      }
      continue;
    }

    if (ch === '"') {
      inString = true;
      out += ch;
      continue;
    }

    if (ch === "/" && next === "/") {
      i += 2;
      while (i < source.length && source[i] !== "\n") {
        i += 1;
      }
      if (i < source.length && source[i] === "\n") {
        out += "\n";
      }
      continue;
    }

    if (ch === "/" && next === "*") {
      i += 2;
      while (i + 1 < source.length && !(source[i] === "*" && source[i + 1] === "/")) {
        i += 1;
      }
      i += 1;
      continue;
    }

    out += ch;
  }

  return out;
}

function defaultSingleModSource(inventoryId: string, loader?: string): ServerSource {
  return { inventoryId, kind: "mod", loader: loader ?? "Unknown" };
}

export function resolveServerSources(
  entry: Pick<ServerConfigEntry, "id" | "loader" | "sources">,
): ServerSource[] {
  if (entry.sources && entry.sources.length > 0) {
    return [...entry.sources];
  }
  return [defaultSingleModSource(entry.id, entry.loader)];
}

const MOD_LOADER_HINTS = ["neoforge", "forge", "fabric", "quilt"] as const;
type ModLoaderHint = (typeof MOD_LOADER_HINTS)[number];

const LOADER_LABELS: Record<ModLoaderHint | "paper", string> = {
  neoforge: "NeoForge",
  forge: "Forge",
  fabric: "Fabric",
  quilt: "Quilt",
  paper: "Paper",
};

function countLoaderHints(mods: readonly RawModFile[]): Map<string, number> {
  const counts = new Map<string, number>();
  for (const mod of mods) {
    const hint = mod.jarMeta?.loaderHint;
    if (!hint || hint === "unknown") continue;
    counts.set(hint, (counts.get(hint) ?? 0) + 1);
  }
  return counts;
}

function inferModLoader(mods: readonly RawModFile[]): string {
  const counts = countLoaderHints(mods);
  let best: ModLoaderHint | null = null;
  let bestCount = 0;
  for (const hint of MOD_LOADER_HINTS) {
    const count = counts.get(hint) ?? 0;
    if (count > bestCount) {
      best = hint;
      bestCount = count;
    }
  }
  return best ? LOADER_LABELS[best] : "Unknown";
}

function inferPluginLoader(mods: readonly RawModFile[]): string {
  const counts = countLoaderHints(mods);
  return (counts.get("paper") ?? 0) > 0 ? LOADER_LABELS.paper : "Unknown";
}

function hasExplicitKinds(rawInventory: RawInventoryRequest): boolean {
  return rawInventory.mods.some((mod) => mod.kind !== undefined);
}

function inferSingleSource(inventoryId: string, rawInventory: RawInventoryRequest): ServerSource {
  const counts = countLoaderHints(rawInventory.mods);
  let modHintCount = 0;
  for (const hint of MOD_LOADER_HINTS) {
    modHintCount += counts.get(hint) ?? 0;
  }
  if ((counts.get("paper") ?? 0) > 0 && modHintCount === 0) {
    return { inventoryId, kind: "plugin", loader: LOADER_LABELS.paper };
  }
  return { inventoryId, kind: "mod", loader: inferModLoader(rawInventory.mods) };
}

function inferSourcesFromTaggedRaw(
  inventoryId: string,
  rawInventory: RawInventoryRequest,
): ServerSource[] {
  const sources: ServerSource[] = [];
  const modItems = rawInventory.mods.filter((mod) => (mod.kind ?? "mod") === "mod");
  if (modItems.length > 0) {
    sources.push({ inventoryId, kind: "mod", loader: inferModLoader(modItems) });
  }
  const pluginItems = rawInventory.mods.filter((mod) => (mod.kind ?? "mod") === "plugin");
  if (pluginItems.length > 0) {
    sources.push({ inventoryId, kind: "plugin", loader: inferPluginLoader(pluginItems) });
  }
  return sources;
}

interface DiscoveredInventoryGroup {
  mods?: string;
  plugins?: string;
  base?: string;
}

/** Derive server entries from R2 raw inventories, preferring single-file inventories with per-item kind tags. */
export function discoverServerConfigs(
  rawByInventoryId: ReadonlyMap<string, RawInventoryRequest>,
): ServerConfigEntry[] {
  const groups = new Map<string, DiscoveredInventoryGroup>();
  const getGroup = (id: string): DiscoveredInventoryGroup => {
    let group = groups.get(id);
    if (!group) {
      group = {};
      groups.set(id, group);
    }
    return group;
  };

  for (const inventoryId of [...rawByInventoryId.keys()].sort()) {
    const modsMatch = /^(.+)-mods$/.exec(inventoryId);
    if (modsMatch?.[1]) {
      getGroup(modsMatch[1]).mods = inventoryId;
      continue;
    }
    const pluginsMatch = /^(.+)-plugins$/.exec(inventoryId);
    if (pluginsMatch?.[1]) {
      getGroup(pluginsMatch[1]).plugins = inventoryId;
      continue;
    }
    getGroup(inventoryId).base = inventoryId;
  }

  const servers: ServerConfigEntry[] = [];
  const groupEntries = [...groups.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  for (const [id, group] of groupEntries) {
    const sources: ServerSource[] = [];
    const baseRaw = group.base ? rawByInventoryId.get(group.base) : undefined;
    if (group.base && baseRaw && hasExplicitKinds(baseRaw)) {
      sources.push(...inferSourcesFromTaggedRaw(group.base, baseRaw));
    } else if (group.mods || group.plugins) {
      const modsRaw = group.mods ? rawByInventoryId.get(group.mods) : undefined;
      if (group.mods && modsRaw) {
        sources.push({
          inventoryId: group.mods,
          kind: "mod",
          loader: inferModLoader(modsRaw.mods),
        });
      }
      const pluginsRaw = group.plugins ? rawByInventoryId.get(group.plugins) : undefined;
      if (group.plugins && pluginsRaw) {
        sources.push({
          inventoryId: group.plugins,
          kind: "plugin",
          loader: inferPluginLoader(pluginsRaw.mods),
        });
      }
    } else if (group.base && baseRaw) {
      sources.push(inferSingleSource(group.base, baseRaw));
    }
    if (sources.length === 0) continue;
    servers.push({
      id,
      mcVersion: "Unknown",
      port: null,
      hidden: false,
      sources,
    });
  }
  return servers;
}

/** Merge manual `data/servers.jsonc` entries over auto-discovered servers by id. */
export function applyServerConfigOverrides(
  discovered: readonly ServerConfigEntry[],
  overrides: readonly ServerConfigOverride[],
): ServerConfigEntry[] {
  const discoveredById = new Map(discovered.map((server) => [server.id, server]));
  const seen = new Set<string>();
  const merged: ServerConfigEntry[] = [];

  for (const override of overrides) {
    if (seen.has(override.id)) continue;
    seen.add(override.id);
    const base = discoveredById.get(override.id);

    let sources: ServerSource[];
    if (override.sources && override.sources.length > 0) {
      sources = override.sources.map((source) => ({ ...source }));
    } else if (base?.sources && base.sources.length > 0) {
      const overlayLoader = override.loader;
      sources = base.sources.map((source) =>
        overlayLoader ? { ...source, loader: overlayLoader } : { ...source },
      );
    } else {
      sources = [defaultSingleModSource(override.id, override.loader)];
    }

    merged.push({
      id: override.id,
      mcVersion: override.mcVersion ?? base?.mcVersion ?? "Unknown",
      port: override.port !== undefined ? override.port : (base?.port ?? null),
      hidden: override.hidden !== undefined ? override.hidden : (base?.hidden ?? false),
      sources,
    });
  }

  const autoServers = discovered
    .filter((server) => !seen.has(server.id))
    .sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  return [...merged, ...autoServers];
}

export function getServerLoaders(
  server: Pick<ServerCatalog, "loader" | "loaders">,
): ServerLoader[] {
  if (server.loaders && server.loaders.length > 0) {
    return [...server.loaders];
  }
  return [{ kind: "mod", name: server.loader }];
}

export function isHybridServer(
  server: Pick<ServerCatalog, "loader" | "loaders" | "mods">,
): boolean {
  const loaders = getServerLoaders(server);
  const hasModLoader = loaders.some((l) => l.kind === "mod");
  const hasPluginLoader = loaders.some((l) => l.kind === "plugin");
  if (hasModLoader && hasPluginLoader) return true;
  const hasModItem = server.mods.some((m) => m.kind === "mod");
  const hasPluginItem = server.mods.some((m) => m.kind === "plugin");
  return hasModItem && hasPluginItem;
}

export function buildSearchFallbacks(
  nameEn: string,
  nameZh: string | null,
  kind: EntryKind = "mod",
): SearchFallbacks {
  const qEn = encodeURIComponent(nameEn);
  const qZh = encodeURIComponent(nameZh ?? nameEn);
  return {
    modrinth:
      kind === "plugin"
        ? `https://modrinth.com/plugins?q=${qEn}`
        : `https://modrinth.com/mods?q=${qEn}`,
    curseforge: `https://www.curseforge.com/minecraft/search?search=${qEn}`,
    mcmod: `https://search.mcmod.cn/s?key=${qZh}`,
  };
}

export function getModSearchFallbacks(
  mod: Pick<ModItem, "modId" | "nameEn" | "nameZh" | "kind">,
): SearchFallbacks {
  return buildSearchFallbacks(
    getModLocalizedName(mod, "en"),
    getModLocalizedName(mod, "zh-CN"),
    mod.kind,
  );
}

/** Deterministic 16-bucket FNV-1a hex shard for `index/zh-mcmod/<bucket>.json`. */
export function getIndexBucketKey(modIdOrSlug: string): string {
  const clean = modIdOrSlug.trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) & 0xf).toString(16);
}

export function parseBracketChinesePrefix(filename: string): string | null {
  const match = /^\[([^\]]+)\]\s*/.exec(filename);
  if (!match) return null;
  const candidate = match[1].trim();
  return /[\u4e00-\u9fff]/.test(candidate) ? candidate : null;
}

function compareMods(
  a: ModItem,
  b: ModItem,
  sortBy: SortField,
  dir: 1 | -1,
  collator: Intl.Collator,
  locale: Locale,
): number {
  if (sortBy === "side") {
    const diff = SIDE_ORDER[a.side] - SIDE_ORDER[b.side];
    if (diff !== 0) return diff * dir;
  } else if (sortBy === "version") {
    const diff = collator.compare(a.version, b.version);
    if (diff !== 0) return diff * dir;
  }
  const aPrimary = getModDisplayNames(a, locale).primary;
  const bPrimary = getModDisplayNames(b, locale).primary;
  return collator.compare(aPrimary, bPrimary) * dir;
}

export function sortMods(
  mods: readonly ModItem[],
  sortBy: SortField,
  sortDir: SortDir,
  locale: Locale = DEFAULT_LOCALE,
): ModItem[] {
  const collator = getCollator(locale);
  const dir = sortDir === "asc" ? 1 : -1;
  return [...mods].sort((a, b) => compareMods(a, b, sortBy, dir, collator, locale));
}

export function filterAndSortMods(
  mods: readonly ModItem[],
  options: {
    query: string;
    sideFilters: readonly SideTag[];
    categoryFilters: readonly string[];
    sortBy: SortField;
    sortDir: SortDir;
    locale?: Locale;
    server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">;
  },
): ModItem[] {
  const locale = options.locale ?? DEFAULT_LOCALE;
  const normalizedCategoryFilters = new Set(options.categoryFilters.map(normalizeCategoryKey));
  const trimmedQuery = options.query.trim();
  const plan = trimmedQuery ? parseQueryPlan(trimmedQuery) : { filter: null, sort: null };
  const hasSections = trimmedQuery ? findQuerySections(trimmedQuery).length > 0 : false;
  const plainTerms =
    trimmedQuery && !plan.filter && !plan.sort && !hasSections
      ? trimmedQuery.toLowerCase().split(/\s+/).filter(Boolean)
      : [];
  const matched = mods.filter((mod) => {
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
    if (plan.filter) {
      return matchesModQuery(mod, plan.filter, { server: options.server, locale });
    }
    if (plainTerms.length > 0) {
      const haystack = getModSearchCandidates(mod, locale).join(" ").toLowerCase();
      return plainTerms.every((term) => haystack.includes(term));
    }
    return true;
  });

  if (plan.sort) return sortMods(matched, plan.sort.field, plan.sort.dir, locale);
  return sortMods(matched, options.sortBy, options.sortDir, locale);
}

export function computeSideCounts(mods: readonly ModItem[]): Record<SideTag, number> {
  const counts: Record<SideTag, number> = {
    server: 0,
    client: 0,
    unknown: 0,
  };
  for (const mod of mods) {
    for (const tag of getSideTags(mod.side)) {
      counts[tag] += 1;
    }
  }
  return counts;
}

export function computeAvailableCategories(
  mods: readonly ModItem[],
  locale: Locale = DEFAULT_LOCALE,
): Array<{ id: string; label: string; count: number }> {
  const collator = getCollator(locale);
  const map = new Map<string, number>();
  for (const mod of mods) {
    const seen = new Set<string>();
    for (const cat of mod.categories) {
      const id = normalizeCategoryKey(cat);
      if (seen.has(id)) continue;
      seen.add(id);
      map.set(id, (map.get(id) ?? 0) + 1);
    }
  }
  return [...map.entries()]
    .map(([id, count]) => ({
      id,
      label: translateCategory(id, locale),
      count,
    }))
    .sort((a, b) => b.count - a.count || collator.compare(a.label, b.label));
}

function formatModTitle(mod: ModItem, locale: Locale): string {
  const names = getModDisplayNames(mod, locale);
  if (!names.secondary) return names.primary;
  return locale === "zh-CN"
    ? `${names.primary}(${names.secondary})`
    : `${names.primary} (${names.secondary})`;
}

export interface ExportOptions {
  includeMachineTranslation?: boolean;
}

function formatExportDescription(
  mod: ModItem,
  locale: Locale,
  markdown = false,
  options?: ExportOptions,
): string {
  const description = (getModLocalizedDescription(mod, locale, options) ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return markdown ? description.replace(/\|/g, "\\|") : description;
}

export function formatExportText(
  server: ServerCatalog,
  mods: readonly ModItem[],
  locale: Locale = DEFAULT_LOCALE,
  options?: ExportOptions,
): string {
  const hybrid = isHybridServer(server);
  const serverName = getServerDisplayName(server, locale);
  const header = tp(
    locale,
    hybrid ? "export.textHeaderHybrid" : "export.textHeaderMods",
    mods.length,
    {
      serverName,
      loader: server.loader,
      mcVersion: server.mcVersion,
    },
  );
  const lines = mods.map((m, idx) => {
    const kindPrefix = hybrid
      ? `[${t(locale, m.kind === "plugin" ? "export.kindPlugin" : "export.kindMod")}] `
      : "";
    const description = formatExportDescription(m, locale, false, options);
    return `${idx + 1}. ${kindPrefix}${formatModTitle(m, locale)} — v${m.version} [${translateSideRequirement(m.side, locale)}]${description ? ` — ${description}` : ""}`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}

export function formatExportMarkdown(
  server: ServerCatalog,
  mods: readonly ModItem[],
  locale: Locale = DEFAULT_LOCALE,
  options?: ExportOptions,
): string {
  const hybrid = isHybridServer(server);
  const serverName = getServerDisplayName(server, locale);
  const colVersion = t(locale, "export.mdColVersion");
  const colSide = t(locale, "export.mdColSide");
  const colDescription = t(locale, "export.mdColDescription");
  const colLinks = t(locale, "export.mdColLinks");
  const header = hybrid
    ? `# ${serverName}(${server.loader} ${server.mcVersion})\n\n| ${t(locale, "export.mdColKind")} | ${t(locale, "export.mdColName")} | ${colVersion} | ${colSide} | ${colDescription} | ${colLinks} |\n| --- | --- | --- | --- | --- | --- |`
    : `# ${serverName}(${server.loader} ${server.mcVersion})\n\n| ${t(locale, "export.mdColModName")} | ${colVersion} | ${colSide} | ${colDescription} | ${colLinks} |\n| --- | --- | --- | --- | --- |`;
  const mcmodLabel = t(locale, "platform.mcmod");
  const localOnly = t(locale, "export.localOnly");
  const lines = mods.map((m) => {
    const links = [
      m.links.modrinth ? `[Modrinth](${m.links.modrinth})` : null,
      m.links.curseforge ? `[CurseForge](${m.links.curseforge})` : null,
      m.links.mcmod ? `[${mcmodLabel}](${m.links.mcmod})` : null,
    ]
      .filter(Boolean)
      .join(" / ");
    const sideLabel = translateSideRequirement(m.side, locale);
    const description = formatExportDescription(m, locale, true, options);
    if (hybrid) {
      const kindLabel = t(locale, m.kind === "plugin" ? "export.kindPlugin" : "export.kindMod");
      return `| ${kindLabel} | ${formatModTitle(m, locale)} | \`${m.version}\` | ${sideLabel} | ${description} | ${links || localOnly} |`;
    }
    return `| ${formatModTitle(m, locale)} | \`${m.version}\` | ${sideLabel} | ${description} | ${links || localOnly} |`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}

export function normalizeDescription(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function isValidatedTranslation(
  translation: CachedTranslation | null | undefined,
  currentDescription: string,
): translation is CachedTranslation {
  if (!translation) return false;
  return (
    normalizeDescription(translation.original) === normalizeDescription(currentDescription) &&
    normalizeDescription(translation.translated).length > 0
  );
}

export interface SourceInventoryInput {
  source: ServerSource;
  rawInventory: RawInventoryRequest;
}

export function mergeServerCatalog(input: {
  serverConfig: ServerConfigEntry;
  rawInventory?: RawInventoryRequest;
  sourceInventories?: readonly SourceInventoryInput[];
  cacheBySha512: ReadonlyMap<string, CachedModRecord>;
  communityIndex: ReadonlyMap<string, CommunityIndexEntry>;
  overrides: Readonly<Record<string, ModOverride>>;
}): ServerCatalog {
  const configuredSources = resolveServerSources(input.serverConfig);
  const entries: SourceInventoryInput[] =
    input.sourceInventories && input.sourceInventories.length > 0
      ? [...input.sourceInventories]
      : input.rawInventory
        ? [{ source: configuredSources[0], rawInventory: input.rawInventory }]
        : [];

  const mods: ModItem[] = [];
  for (const { source, rawInventory } of entries) {
    const mrPathSegment = source.kind === "plugin" ? "plugin" : "mod";
    const cfPathSegment = source.kind === "plugin" ? "bukkit-plugins" : "mc-mods";
    const rawHasExplicitKinds = hasExplicitKinds(rawInventory);
    for (const raw of rawInventory.mods) {
      const itemKind = raw.kind ?? (rawHasExplicitKinds ? "mod" : source.kind);
      if (itemKind !== source.kind) continue;
      const cached = input.cacheBySha512.get(raw.sha512);
      const modId = (raw.jarMeta?.modId ?? raw.filename.replace(/\.jar$/i, "")).trim();
      const override =
        input.overrides[`sha512:${raw.sha512.slice(0, 12)}`] ?? input.overrides[modId];
      const indexHit =
        input.communityIndex.get(modId.toLowerCase()) ??
        (cached?.modrinth?.slug
          ? input.communityIndex.get(cached.modrinth.slug.toLowerCase())
          : undefined) ??
        (cached?.curseforge?.slug
          ? input.communityIndex.get(cached.curseforge.slug.toLowerCase())
          : undefined);

      const nameEn = (
        cached?.modrinth?.title ??
        cached?.curseforge?.name ??
        raw.jarMeta?.displayName ??
        modId
      ).trim();

      const nameZh = indexHit?.nameZh ?? parseBracketChinesePrefix(raw.filename) ?? null;

      const version = (raw.jarMeta?.version ?? cached?.modrinth?.versionNumber ?? "unknown").trim();

      const { side, detail } = resolveSideRequirement({
        overrideSide: override?.side,
        modrinthClient: cached?.modrinth?.clientSide,
        modrinthServer: cached?.modrinth?.serverSide,
        jarSideHint: raw.jarMeta?.sideHint,
        kind: source.kind,
        loaderName: source.loader,
      });

      const rawCategories =
        (cached?.modrinth?.categories?.length ?? 0) > 0
          ? (cached?.modrinth?.categories ?? [])
          : (cached?.curseforge?.categories ?? []);
      const categories = override?.categories
        ? override.categories
        : [...new Set(rawCategories.map((c) => CATEGORY_SLUG_TO_KEY[c.toLowerCase()] ?? c))];

      const rawDescription =
        cached?.modrinth?.description ??
        cached?.curseforge?.summary ??
        raw.jarMeta?.description ??
        null;
      const description = rawDescription ? normalizeDescription(rawDescription) : null;
      const cachedTranslation = cached?.translation;
      const translatedDescription =
        description && isValidatedTranslation(cachedTranslation, description)
          ? normalizeDescription(cachedTranslation.translated)
          : null;

      const mrUrl =
        override?.links?.modrinth !== undefined
          ? override.links.modrinth
          : cached?.modrinth?.slug
            ? `https://modrinth.com/${mrPathSegment}/${cached.modrinth.slug}`
            : indexHit?.mrSlug
              ? `https://modrinth.com/${mrPathSegment}/${indexHit.mrSlug}`
              : null;

      const cfSlug = indexHit?.cfSlug;
      const cfUrl =
        override?.links?.curseforge !== undefined
          ? override.links.curseforge
          : (cached?.curseforge?.websiteUrl ??
            (cached?.curseforge?.slug
              ? `https://www.curseforge.com/minecraft/${cfPathSegment}/${cached.curseforge.slug}`
              : cfSlug
                ? `https://www.curseforge.com/minecraft/${cfPathSegment}/${cfSlug}`
                : null));

      const mcmodUrl =
        override?.links?.mcmod !== undefined
          ? override.links.mcmod
          : indexHit?.mcmodId
            ? `https://www.mcmod.cn/class/${indexHit.mcmodId}.html`
            : null;

      const iconUrl =
        override?.iconUrl !== undefined
          ? override.iconUrl
          : (cached?.modrinth?.iconUrl ?? cached?.curseforge?.iconUrl ?? null);

      mods.push({
        id: `${input.serverConfig.id}:${source.kind}:${modId}:${raw.sha512.slice(0, 10)}`,
        modId,
        filename: raw.filename,
        source: "server",
        kind: source.kind,
        loader: source.loader,
        nameZh,
        nameEn,
        version,
        side,
        sideDetail: detail,
        iconUrl,
        description: description || null,
        translatedDescription,
        categories,
        links: {
          modrinth: mrUrl,
          curseforge: cfUrl,
          mcmod: mcmodUrl,
        },
        searchFallbacks: buildSearchFallbacks(nameEn, nameZh, source.kind),
      });
    }
  }

  const seenLoaderKeys = new Set<string>();
  const loaders: ServerLoader[] = [];
  for (const src of configuredSources) {
    const key = `${src.kind}:${src.loader}`;
    if (seenLoaderKeys.has(key)) continue;
    seenLoaderKeys.add(key);
    loaders.push({ kind: src.kind, name: src.loader });
  }

  let lastSyncedAt = "";
  for (const { rawInventory } of entries) {
    if (!lastSyncedAt || rawInventory.scannedAt > lastSyncedAt) {
      lastSyncedAt = rawInventory.scannedAt;
    }
  }

  return {
    id: input.serverConfig.id,
    name: input.serverConfig.id,
    loader: [...new Set(loaders.map((l) => l.name))].join(" + "),
    loaders,
    mcVersion: input.serverConfig.mcVersion,
    port: input.serverConfig.port,
    lastSyncedAt,
    mods,
  };
}

export function getBestModLink(
  mod: ModItem,
  locale: Locale = DEFAULT_LOCALE,
): {
  label: string;
  url: string;
  direct: boolean;
} {
  if (mod.links.modrinth) {
    return { label: "Modrinth", url: mod.links.modrinth, direct: true };
  }
  if (mod.links.curseforge) {
    return { label: "CurseForge", url: mod.links.curseforge, direct: true };
  }
  if (mod.links.mcmod) {
    return { label: t(locale, "platform.mcmod"), url: mod.links.mcmod, direct: true };
  }
  return { label: "Modrinth", url: getModSearchFallbacks(mod).modrinth, direct: false };
}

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

export function evaluateCrossServerQuery(
  servers: readonly ServerCatalog[],
  paletteQuery: string,
  locale: Locale = DEFAULT_LOCALE,
): CrossServerModEntry[] {
  const plan = parseQueryPlan(paletteQuery);
  const results: CrossServerModEntry[] = [];
  for (const server of servers) {
    for (const mod of server.mods) {
      if (plan.filter && !matchesModQuery(mod, plan.filter, { server, locale })) {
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
