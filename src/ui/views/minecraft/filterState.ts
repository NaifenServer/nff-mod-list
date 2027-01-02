import type { ServerCatalog } from "../../../domain/shared/catalogSchema.js";
import type { CrossServerModEntry } from "../../../domain/crossServer.js";
import { DEFAULT_LOCALE, type Locale } from "../../../i18n/locale.js";
import { getServerLoaders, isHybridServer } from "../../../domain/shared/serverConfig.js";
import { resolveLoaderNames } from "../../shared/catalogPresentation.js";

export type McFilterRailEntry =
  | {
      kind: "header";
      key: string;
      group: "mod" | "plugin";
      loader: string;
      count: number;
      collapsed: boolean;
    }
  | {
      kind: "entry";
      key: string;
      entry: CrossServerModEntry;
      isPlugin: boolean;
    };

export function buildMcFilterRailEntries(input: {
  entries: readonly CrossServerModEntry[];
  scopedServer: ServerCatalog | null;
  modsCollapsed?: boolean;
  pluginsCollapsed?: boolean;
  locale?: Locale;
}): McFilterRailEntry[] {
  const { scopedServer } = input;
  if (!scopedServer) {
    return input.entries.map((entry) => ({
      kind: "entry",
      key: entry.key,
      entry,
      isPlugin: entry.mod.kind === "plugin",
    }));
  }

  const serverEntries = input.entries.filter((entry) => entry.server.id === scopedServer.id);
  if (!isHybridServer(scopedServer)) {
    return serverEntries.map((entry) => ({
      kind: "entry",
      key: entry.key,
      entry,
      isPlugin: entry.mod.kind === "plugin",
    }));
  }

  const modEntries = serverEntries.filter((entry) => entry.mod.kind !== "plugin");
  const pluginEntries = serverEntries.filter((entry) => entry.mod.kind === "plugin");
  const loaders = getServerLoaders(scopedServer);
  const loaderNames = resolveLoaderNames(loaders, input.locale ?? DEFAULT_LOCALE);
  const modLoader = loaderNames.mod;
  const pluginLoader = loaderNames.plugin;
  const modsCollapsed = Boolean(input.modsCollapsed);
  const pluginsCollapsed = Boolean(input.pluginsCollapsed);

  const items: McFilterRailEntry[] = [];
  if (modEntries.length > 0) {
    items.push({
      kind: "header",
      key: "header:mod",
      group: "mod",
      loader: modLoader,
      count: modEntries.length,
      collapsed: modsCollapsed,
    });
    if (!modsCollapsed) {
      for (const entry of modEntries) {
        items.push({
          kind: "entry",
          key: entry.key,
          entry,
          isPlugin: false,
        });
      }
    }
  }
  if (pluginEntries.length > 0) {
    items.push({
      kind: "header",
      key: "header:plugin",
      group: "plugin",
      loader: pluginLoader,
      count: pluginEntries.length,
      collapsed: pluginsCollapsed,
    });
    if (!pluginsCollapsed) {
      for (const entry of pluginEntries) {
        items.push({
          kind: "entry",
          key: entry.key,
          entry,
          isPlugin: true,
        });
      }
    }
  }
  return items;
}

export function resolveSelectedFilterEntry(
  entries: readonly CrossServerModEntry[],
  selectedKey: string | null,
): CrossServerModEntry | null {
  if (entries.length === 0) return null;
  if (selectedKey) {
    const found = entries.find((entry) => entry.key === selectedKey);
    if (found) return found;
  }
  return entries[0];
}
