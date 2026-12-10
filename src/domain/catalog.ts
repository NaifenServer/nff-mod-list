import {
  CATEGORY_ZH,
  type CachedModRecord,
  type CommunityIndexEntry,
  type ModItem,
  type ModOverride,
  type RawInventoryRequest,
  type SearchFallbacks,
  type ServerCatalog,
  type ServerConfigEntry,
  SIDE_META,
  type SideRequirement,
  type SortDir,
  type SortField,
} from "./schema.js";
import { normalizeSideBucket, resolveSideRequirement } from "./side.js";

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

export function buildSearchFallbacks(nameEn: string, nameZh: string | null): SearchFallbacks {
  const qEn = encodeURIComponent(nameEn);
  const qZh = encodeURIComponent(nameZh ?? nameEn);
  return {
    modrinth: `https://modrinth.com/mods?q=${qEn}`,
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

export function filterAndSortMods(
  mods: readonly ModItem[],
  options: {
    query: string;
    sideFilters: readonly SideRequirement[];
    categoryFilters: readonly string[];
    sortBy: SortField;
    sortDir: SortDir;
  },
): ModItem[] {
  const q = options.query.trim().toLowerCase();
  const matched = mods.filter((mod) => {
    if (
      options.sideFilters.length > 0 &&
      !options.sideFilters.includes(normalizeSideBucket(mod.side))
    ) {
      return false;
    }
    if (
      options.categoryFilters.length > 0 &&
      !mod.categories.some((c) => options.categoryFilters.includes(c))
    ) {
      return false;
    }
    if (!q) return true;
    return (
      (mod.nameZh?.toLowerCase().includes(q) ?? false) ||
      mod.nameEn.toLowerCase().includes(q) ||
      mod.modId.toLowerCase().includes(q) ||
      mod.filename.toLowerCase().includes(q) ||
      (mod.description?.toLowerCase().includes(q) ?? false) ||
      mod.categories.some((c) => c.toLowerCase().includes(q))
    );
  });

  const dir = options.sortDir === "asc" ? 1 : -1;
  return [...matched].sort((a, b) => {
    if (options.sortBy === "side") {
      const diff = SIDE_META[a.side].order - SIDE_META[b.side].order;
      if (diff !== 0) return diff * dir;
    } else if (options.sortBy === "version") {
      const diff = zhCollator.compare(a.version, b.version);
      if (diff !== 0) return diff * dir;
    }
    const aPrimary = a.nameZh ?? a.nameEn;
    const bPrimary = b.nameZh ?? b.nameEn;
    return zhCollator.compare(aPrimary, bPrimary) * dir;
  });
}

export function computeSideCounts(mods: readonly ModItem[]): Record<SideRequirement, number> {
  const counts: Record<SideRequirement, number> = {
    server_only: 0,
    both_required: 0,
    client_optional: 0,
    client_only: 0,
    unknown: 0,
  };
  for (const mod of mods) {
    counts[normalizeSideBucket(mod.side)] += 1;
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
  const header = `${server.name}[${server.loader} ${server.mcVersion}](共${mods.length}个模组)`;
  const lines = mods.map(
    (m, idx) => `${idx + 1}. ${formatModTitle(m)} — v${m.version} [${SIDE_META[m.side].label}]`,
  );
  return `${header}\n${lines.join("\n")}\n`;
}

export function formatExportMarkdown(server: ServerCatalog, mods: readonly ModItem[]): string {
  const header = `# ${server.name}(${server.loader} ${server.mcVersion})\n\n| 模组名称 | 版本 | 端侧 | 外部链接 |\n| --- | --- | --- | --- |`;
  const lines = mods.map((m) => {
    const links = [
      m.links.modrinth ? `[Modrinth](${m.links.modrinth})` : null,
      m.links.curseforge ? `[CurseForge](${m.links.curseforge})` : null,
      m.links.mcmod ? `[MC百科](${m.links.mcmod})` : null,
    ]
      .filter(Boolean)
      .join(" / ");
    return `| ${formatModTitle(m)} | \`${m.version}\` | ${SIDE_META[m.side].label} | ${links || "仅本地"} |`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}

export function mergeServerCatalog(input: {
  serverConfig: ServerConfigEntry;
  rawInventory: RawInventoryRequest;
  cacheBySha512: ReadonlyMap<string, CachedModRecord>;
  communityIndex: ReadonlyMap<string, CommunityIndexEntry>;
  overrides: Readonly<Record<string, ModOverride>>;
}): ServerCatalog {
  const mods: ModItem[] = input.rawInventory.mods.map((raw) => {
    const cached = input.cacheBySha512.get(raw.sha512);
    const modId = (raw.jarMeta?.modId ?? raw.filename.replace(/\.jar$/i, "")).trim();
    const override = input.overrides[`sha512:${raw.sha512.slice(0, 12)}`] ?? input.overrides[modId];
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
          ? `https://modrinth.com/mod/${cached.modrinth.slug}`
          : indexHit?.mrSlug
            ? `https://modrinth.com/mod/${indexHit.mrSlug}`
            : null;

    const cfSlug = indexHit?.cfSlug;
    const cfUrl =
      override?.links?.curseforge !== undefined
        ? override.links.curseforge
        : (cached?.curseforge?.websiteUrl ??
          (cached?.curseforge?.slug
            ? `https://www.curseforge.com/minecraft/mc-mods/${cached.curseforge.slug}`
            : cfSlug
              ? `https://www.curseforge.com/minecraft/mc-mods/${cfSlug}`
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

    return {
      id: `${input.serverConfig.id}:${modId}:${raw.sha512.slice(0, 10)}`,
      modId,
      filename: raw.filename,
      source: "server",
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
      searchFallbacks: buildSearchFallbacks(nameEn, nameZh),
    };
  });

  return {
    id: input.serverConfig.id,
    name: input.serverConfig.name,
    loader: input.serverConfig.loader,
    mcVersion: input.serverConfig.mcVersion,
    port: input.serverConfig.port,
    lastSyncedAt: input.rawInventory.scannedAt,
    mods,
  };
}
