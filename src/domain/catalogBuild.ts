import type { ModItem, ServerCatalog, ServerLoader, ServerSource } from "./catalogSchema.js";
import { CATEGORY_SLUG_TO_KEY } from "./categories.js";
import {
  isValidatedTranslation,
  normalizeDescription,
  parseBracketChinesePrefix,
} from "./modText.js";
import { buildSearchFallbacks } from "./searchFallbacks.js";
import { hasExplicitKinds, resolveServerSources } from "./serverConfig.js";
import { resolveSideRequirement } from "./side.js";
import type {
  CachedModRecord,
  CommunityIndexEntry,
  ModOverride,
  RawInventoryRequest,
  ServerConfigEntry,
} from "./workerSchema.js";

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
