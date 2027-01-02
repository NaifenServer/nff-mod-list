import type { ModItem, ServerCatalog, ServerLoader } from "../../domain/shared/catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "../../i18n/locale.js";
import { getModSearchFallbacks, hasModLocalizedZhName } from "../../i18n/catalog.js";
import { isHybridServer } from "../../domain/shared/serverConfig.js";
import { t, tp } from "../../i18n/messages.js";

export type PlatformKey = "modrinth" | "curseforge" | "mcmod";

export interface ResolvedPlatformLink {
  key: PlatformKey;
  label: string;
  url: string;
  direct: boolean;
  tooltip: string;
}

export interface BestModLink {
  label: string;
  url: string;
  direct: boolean;
}

type ModLinkTarget = Pick<ModItem, "modId" | "nameEn" | "nameZh" | "kind" | "links">;

const PLATFORM_ORDER: readonly PlatformKey[] = ["modrinth", "curseforge", "mcmod"];

function getPlatformLabel(platform: PlatformKey, locale: Locale): string {
  if (platform === "mcmod") return t(locale, "platform.mcmod");
  return platform === "modrinth" ? "Modrinth" : "CurseForge";
}

function buildPlatformLink(
  platform: PlatformKey,
  url: string,
  direct: boolean,
  locale: Locale,
): ResolvedPlatformLink {
  const label = getPlatformLabel(platform, locale);
  const tooltip = direct
    ? t(locale, "platform.openTooltip", { platform: label })
    : t(locale, "platform.searchTooltip", { platform: label });
  return { key: platform, label, url, direct, tooltip };
}

export function shouldShowMissingZhBadge(
  mod: Pick<ModItem, "modId" | "nameZh">,
  locale: Locale,
  showMissingZhBadge: boolean,
): boolean {
  return showMissingZhBadge && locale === "zh-CN" && !hasModLocalizedZhName(mod);
}

export function resolveModPlatformLinks(
  mod: ModLinkTarget,
  locale: Locale = DEFAULT_LOCALE,
  showSearchFallbacks = true,
): ResolvedPlatformLink[] {
  const fallbacks = getModSearchFallbacks(mod);
  const links: ResolvedPlatformLink[] = [];
  for (const platform of PLATFORM_ORDER) {
    const directUrl = mod.links[platform];
    if (directUrl) {
      links.push(buildPlatformLink(platform, directUrl, true, locale));
      continue;
    }
    if (!showSearchFallbacks) continue;
    links.push(buildPlatformLink(platform, fallbacks[platform], false, locale));
  }
  return links;
}

export function getBestModLink(mod: ModLinkTarget, locale: Locale = DEFAULT_LOCALE): BestModLink {
  for (const platform of PLATFORM_ORDER) {
    const url = mod.links[platform];
    if (url) {
      const { label, direct } = buildPlatformLink(platform, url, true, locale);
      return { label, url, direct };
    }
  }
  const fallback = getModSearchFallbacks(mod).modrinth;
  const { label, direct } = buildPlatformLink("modrinth", fallback, false, locale);
  return { label, url: fallback, direct };
}

export function resolveLoaderNames(
  loaders: readonly ServerLoader[],
  locale: Locale,
): { mod: string; plugin: string } {
  return {
    mod: loaders.find((loader) => loader.kind === "mod")?.name ?? t(locale, "export.kindMod"),
    plugin:
      loaders.find((loader) => loader.kind === "plugin")?.name ?? t(locale, "export.kindPlugin"),
  };
}

export interface ServerKindCounts {
  total: number;
  modCount: number;
  pluginCount: number;
}

export function countServerModKinds(server: Pick<ServerCatalog, "mods">): ServerKindCounts {
  let modCount = 0;
  let pluginCount = 0;
  for (const mod of server.mods) {
    if (mod.kind === "plugin") {
      pluginCount += 1;
    } else {
      modCount += 1;
    }
  }
  return { total: server.mods.length, modCount, pluginCount };
}

export function formatServerSummary(
  server: Pick<ServerCatalog, "loader" | "loaders" | "mods">,
  locale: Locale,
): string {
  const { total, modCount, pluginCount } = countServerModKinds(server);
  if (isHybridServer(server)) {
    return t(locale, "header.hybridSummary", {
      total,
      modsText: tp(locale, "header.modsCount", modCount),
      pluginsText: tp(locale, "header.pluginsCount", pluginCount),
    });
  }
  return tp(locale, "header.singleSummary", total);
}

export function formatServerStatusSummary(params: {
  server: Pick<ServerCatalog, "loader" | "loaders" | "mods">;
  filteredCount: number;
  filteredModCount: number;
  filteredPluginCount: number;
  locale: Locale;
}): string {
  const total = params.server.mods.length;
  if (isHybridServer(params.server)) {
    return t(params.locale, "table.shownHybrid", {
      shown: params.filteredCount,
      total,
      modsText: tp(params.locale, "table.hybridModsCount", params.filteredModCount),
      pluginsText: tp(params.locale, "table.hybridPluginsCount", params.filteredPluginCount),
    });
  }
  return tp(params.locale, "table.shownMods", params.filteredCount, {
    shown: params.filteredCount,
    total,
  });
}
