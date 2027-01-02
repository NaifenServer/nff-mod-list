import type { ModItem, ServerCatalog } from "../../../domain/shared/catalogSchema.js";
import { formatModTitle } from "../../../domain/exportFormat.js";
import { DEFAULT_LOCALE, type Locale } from "../../../i18n/locale.js";
import { getServerLoaders, isHybridServer } from "../../../domain/shared/serverConfig.js";
import { translateSideRequirement } from "../../../i18n/messages.js";
import { resolveLoaderNames } from "../../shared/catalogPresentation.js";
import type { McBlockIconKind, McRailEntry, McServerPresenceEntry } from "./types.js";

const BLOCK_CYCLE: readonly McBlockIconKind[] = ["grass", "copper", "obsidian", "amethyst"];

function hashString(input: string): number {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) | 0;
  }
  return Math.abs(hash);
}

export function resolveServerBlockIcon(
  server: Pick<ServerCatalog, "id" | "loader" | "loaders" | "mods">,
): McBlockIconKind {
  if (isHybridServer(server)) return "moss";
  const loaderLower = server.loader.toLowerCase();
  if (loaderLower.includes("neoforge")) return "grass";
  if (loaderLower.includes("fabric")) return "amethyst";
  if (loaderLower.includes("paper") || loaderLower.includes("spigot")) return "copper";
  if (loaderLower.includes("forge")) {
    const idx = hashString(server.id) % 3;
    return idx === 0 ? "copper" : idx === 1 ? "obsidian" : "grass";
  }
  return BLOCK_CYCLE[hashString(server.id) % BLOCK_CYCLE.length];
}

export function buildRailEntries(input: {
  server: ServerCatalog | null;
  filteredMods: readonly ModItem[];
  filteredModItems: readonly ModItem[];
  filteredPluginItems: readonly ModItem[];
  isHybrid: boolean;
  modsCollapsed?: boolean;
  pluginsCollapsed?: boolean;
  locale?: Locale;
}): McRailEntry[] {
  if (!input.server) return [];
  if (!input.isHybrid) {
    return input.filteredMods.map((mod) => ({
      kind: "mod",
      key: `mod:${mod.id}`,
      mod,
      isPlugin: mod.kind === "plugin",
    }));
  }
  const loaders = getServerLoaders(input.server);
  const loaderNames = resolveLoaderNames(loaders, input.locale ?? DEFAULT_LOCALE);
  const modLoader = loaderNames.mod;
  const pluginLoader = loaderNames.plugin;
  const modsCollapsed = Boolean(input.modsCollapsed);
  const pluginsCollapsed = Boolean(input.pluginsCollapsed);
  const entries: McRailEntry[] = [];
  if (input.filteredModItems.length > 0) {
    entries.push({
      kind: "header",
      key: "header:mod",
      group: "mod",
      loader: modLoader,
      count: input.filteredModItems.length,
      collapsed: modsCollapsed,
    });
    if (!modsCollapsed) {
      for (const mod of input.filteredModItems) {
        entries.push({
          kind: "mod",
          key: `mod:${mod.id}`,
          mod,
          isPlugin: false,
        });
      }
    }
  }
  if (input.filteredPluginItems.length > 0) {
    entries.push({
      kind: "header",
      key: "header:plugin",
      group: "plugin",
      loader: pluginLoader,
      count: input.filteredPluginItems.length,
      collapsed: pluginsCollapsed,
    });
    if (!pluginsCollapsed) {
      for (const mod of input.filteredPluginItems) {
        entries.push({
          kind: "mod",
          key: `plugin:${mod.id}`,
          mod,
          isPlugin: true,
        });
      }
    }
  }
  return entries;
}

export function resolveSelectedMod(
  mods: readonly ModItem[],
  selectedModId: string | null,
): ModItem | null {
  if (mods.length === 0) return null;
  if (selectedModId) {
    const found = mods.find((m) => m.id === selectedModId);
    if (found) return found;
  }
  return mods[0];
}

function normalizeModMatchKey(mod: Pick<ModItem, "id" | "modId">): string {
  const modId = mod.modId.trim().toLowerCase();
  return modId.length > 0 ? modId : mod.id.trim().toLowerCase();
}

export function computeServerPresence(
  mod: Pick<ModItem, "id" | "modId">,
  servers: readonly ServerCatalog[],
  activeServerId: string,
): McServerPresenceEntry[] {
  const targetKey = normalizeModMatchKey(mod);
  return servers.map((server) => {
    const installedMod =
      server.mods.find((item) => normalizeModMatchKey(item) === targetKey) ?? null;
    return {
      server,
      installed: installedMod !== null,
      isCurrent: server.id === activeServerId,
      installedMod,
    };
  });
}

export function formatSingleModMarkdown(mod: ModItem, locale: Locale): string {
  const title = formatModTitle(mod, locale);
  const sideLabel = translateSideRequirement(mod.side, locale);
  return `- **${title}** \`v${mod.version}\` [${sideLabel}]`;
}
