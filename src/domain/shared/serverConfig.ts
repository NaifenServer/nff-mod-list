import type { ServerCatalog, ServerLoader, ServerSource } from "./catalogSchema.js";
import type {
  RawInventoryRequest,
  RawModFile,
  ServerConfigEntry,
  ServerConfigOverride,
} from "./workerSchema.js";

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

export function hasExplicitKinds(rawInventory: RawInventoryRequest): boolean {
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
