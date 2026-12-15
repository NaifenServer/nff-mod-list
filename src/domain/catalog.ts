import { matchesModQuery, parseQueryPlan } from "./query.js";
import {
  CATEGORY_ZH,
  type CachedModRecord,
  type CommunityIndexEntry,
  type EntryKind,
  type ModItem,
  type ModOverride,
  type RawInventoryRequest,
  type SearchFallbacks,
  type ServerCatalog,
  type ServerConfigEntry,
  type ServerLoader,
  type ServerSource,
  SIDE_META,
  type SideTag,
  type SortDir,
  type SortField,
} from "./schema.js";
import { getSideTags, resolveSideRequirement } from "./side.js";

const zhCollator = new Intl.Collator("zh-Hans-CN", { sensitivity: "base", numeric: true });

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

export function resolveServerSources(entry: ServerConfigEntry): ServerSource[] {
  if (entry.sources && entry.sources.length > 0) {
    return [...entry.sources];
  }
  return [
    {
      inventoryId: entry.id,
      kind: "mod",
      loader: entry.loader ?? "Unknown",
    },
  ];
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

export function sortMods(mods: readonly ModItem[], sortBy: SortField, sortDir: SortDir): ModItem[] {
  const dir = sortDir === "asc" ? 1 : -1;
  return [...mods].sort((a, b) => {
    if (sortBy === "side") {
      const diff = SIDE_META[a.side].order - SIDE_META[b.side].order;
      if (diff !== 0) return diff * dir;
    } else if (sortBy === "version") {
      const diff = zhCollator.compare(a.version, b.version);
      if (diff !== 0) return diff * dir;
    }
    const aPrimary = a.nameZh ?? a.nameEn;
    const bPrimary = b.nameZh ?? b.nameEn;
    return zhCollator.compare(aPrimary, bPrimary) * dir;
  });
}

export function filterAndSortMods(
  mods: readonly ModItem[],
  options: {
    query: string;
    sideFilters: readonly SideTag[];
    categoryFilters: readonly string[];
    sortBy: SortField;
    sortDir: SortDir;
    server?: Pick<ServerCatalog, "id" | "name" | "loader" | "mcVersion">;
  },
): ModItem[] {
  const plan = parseQueryPlan(options.query);
  const matched = mods.filter((mod) => {
    if (
      options.sideFilters.length > 0 &&
      !getSideTags(mod.side).some((tag) => options.sideFilters.includes(tag))
    ) {
      return false;
    }
    if (
      options.categoryFilters.length > 0 &&
      !mod.categories.some((c) => options.categoryFilters.includes(c))
    ) {
      return false;
    }
    if (!plan.filter) return true;
    return matchesModQuery(mod, plan.filter, { server: options.server });
  });

  if (plan.sort) return sortMods(matched, plan.sort.field, plan.sort.dir);
  return sortMods(matched, options.sortBy, options.sortDir);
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
): Array<{ name: string; count: number }> {
  const map = new Map<string, number>();
  for (const mod of mods) {
    for (const cat of mod.categories) {
      map.set(cat, (map.get(cat) ?? 0) + 1);
    }
  }
  return [...map.entries()]
    .sort((a, b) => b[1] - a[1] || zhCollator.compare(a[0], b[0]))
    .map(([name, count]) => ({ name, count }));
}

function formatModTitle(mod: ModItem): string {
  return mod.nameZh ? `${mod.nameZh}(${mod.nameEn})` : mod.nameEn;
}

export function formatExportText(server: ServerCatalog, mods: readonly ModItem[]): string {
  const hybrid = isHybridServer(server);
  const unit = hybrid ? "项" : "个模组";
  const header = `${server.name}[${server.loader} ${server.mcVersion}](共${mods.length}${unit})`;
  const lines = mods.map((m, idx) => {
    const kindPrefix = hybrid ? `[${m.kind === "plugin" ? "插件" : "模组"}] ` : "";
    return `${idx + 1}. ${kindPrefix}${formatModTitle(m)} — v${m.version} [${SIDE_META[m.side].label}]`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}

export function formatExportMarkdown(server: ServerCatalog, mods: readonly ModItem[]): string {
  const hybrid = isHybridServer(server);
  const header = hybrid
    ? `# ${server.name}(${server.loader} ${server.mcVersion})\n\n| 类型 | 名称 | 版本 | 端侧 | 外部链接 |\n| --- | --- | --- | --- | --- |`
    : `# ${server.name}(${server.loader} ${server.mcVersion})\n\n| 模组名称 | 版本 | 端侧 | 外部链接 |\n| --- | --- | --- | --- |`;
  const lines = mods.map((m) => {
    const links = [
      m.links.modrinth ? `[Modrinth](${m.links.modrinth})` : null,
      m.links.curseforge ? `[CurseForge](${m.links.curseforge})` : null,
      m.links.mcmod ? `[MC百科](${m.links.mcmod})` : null,
    ]
      .filter(Boolean)
      .join(" / ");
    if (hybrid) {
      const kindLabel = m.kind === "plugin" ? "插件" : "模组";
      return `| ${kindLabel} | ${formatModTitle(m)} | \`${m.version}\` | ${SIDE_META[m.side].label} | ${links || "仅本地"} |`;
    }
    return `| ${formatModTitle(m)} | \`${m.version}\` | ${SIDE_META[m.side].label} | ${links || "仅本地"} |`;
  });
  return `${header}\n${lines.join("\n")}\n`;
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

    for (const raw of rawInventory.mods) {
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
        override?.nameEn ??
        cached?.modrinth?.title ??
        cached?.curseforge?.name ??
        raw.jarMeta?.displayName ??
        modId
      ).trim();

      const nameZh =
        override?.nameZh !== undefined
          ? override.nameZh
          : (indexHit?.nameZh ?? parseBracketChinesePrefix(raw.filename) ?? null);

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
        : [...new Set(rawCategories.map((c) => CATEGORY_ZH[c.toLowerCase()] ?? c))];

      const rawDescription =
        override?.description !== undefined
          ? override.description
          : (cached?.modrinth?.description ??
            cached?.curseforge?.summary ??
            raw.jarMeta?.description ??
            null);
      const description = rawDescription ? rawDescription.replace(/\s+/g, " ").trim() : null;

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
    name: input.serverConfig.name,
    loader: loaders.map((l) => l.name).join(" + "),
    loaders,
    mcVersion: input.serverConfig.mcVersion,
    port: input.serverConfig.port,
    lastSyncedAt,
    mods,
  };
}

export function getBestModLink(mod: ModItem): {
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
    return { label: "MC百科", url: mod.links.mcmod, direct: true };
  }
  return { label: "Modrinth", url: mod.searchFallbacks.modrinth, direct: false };
}
