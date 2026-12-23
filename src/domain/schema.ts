import { z } from "zod";

export const SideRequirementSchema = z.enum([
  "server_only",
  "both_required",
  "client_optional",
  "client_only",
  "unknown",
]);

export type SideRequirement = z.infer<typeof SideRequirementSchema>;

export const PlatformLinksSchema = z.object({
  modrinth: z.string().url().nullable(),
  curseforge: z.string().url().nullable(),
  mcmod: z.string().url().nullable(),
});

export type PlatformLinks = z.infer<typeof PlatformLinksSchema>;

export const SearchFallbacksSchema = z.object({
  modrinth: z.string().url(),
  curseforge: z.string().url(),
  mcmod: z.string().url(),
});

export type SearchFallbacks = z.infer<typeof SearchFallbacksSchema>;

export const EntryKindSchema = z.enum(["mod", "plugin"]);

export type EntryKind = z.infer<typeof EntryKindSchema>;

export const ServerLoaderSchema = z.object({
  kind: EntryKindSchema,
  name: z.string().min(1),
});

export type ServerLoader = z.infer<typeof ServerLoaderSchema>;

export const ServerSourceSchema = z.object({
  inventoryId: z.string().min(1),
  kind: EntryKindSchema,
  loader: z.string().min(1),
});

export type ServerSource = z.infer<typeof ServerSourceSchema>;

export const ModItemSchema = z.object({
  id: z.string(),
  modId: z.string(),
  filename: z.string(),
  source: z.enum(["server", "client"]).default("server"),
  kind: EntryKindSchema.default("mod"),
  loader: z.string().min(1).optional(),
  nameZh: z.string().nullable(),
  nameEn: z.string(),
  version: z.string(),
  side: SideRequirementSchema,
  sideDetail: z.string(),
  iconUrl: z.string().url().nullable(),
  description: z.string().nullable(),
  categories: z.array(z.string()),
  links: PlatformLinksSchema,
  searchFallbacks: SearchFallbacksSchema,
});

export type ModItem = z.infer<typeof ModItemSchema>;

export const ServerCatalogSchema = z.object({
  id: z.string(),
  name: z.string(),
  loader: z.string(),
  loaders: z.array(ServerLoaderSchema).optional(),
  mcVersion: z.string(),
  port: z.number().int().nullable(),
  lastSyncedAt: z.string(),
  mods: z.array(ModItemSchema),
});

export type ServerCatalog = z.infer<typeof ServerCatalogSchema>;

export const PublishedCatalogSchema = z.object({
  schemaVersion: z.literal(1),
  generatedAt: z.string(),
  servers: z.array(ServerCatalogSchema),
});

export type PublishedCatalog = z.infer<typeof PublishedCatalogSchema>;

export const RawJarMetaSchema = z.object({
  loaderHint: z
    .enum(["fabric", "neoforge", "forge", "quilt", "paper", "unknown"])
    .default("unknown"),
  modId: z.string().min(1),
  displayName: z.string().nullable().default(null),
  version: z.string().nullable().default(null),
  description: z.string().nullable().default(null),
  sideHint: SideRequirementSchema.default("unknown"),
});

export type RawJarMeta = z.infer<typeof RawJarMetaSchema>;

export const RawModFileSchema = z.object({
  kind: EntryKindSchema.optional(),
  filename: z.string().min(1),
  sizeBytes: z.number().int().nonnegative(),
  sha512: z.string().regex(/^[0-9a-f]{128}$/i),
  murmur2: z.number().int().nonnegative(),
  jarMeta: RawJarMetaSchema.optional(),
});

export type RawModFile = z.infer<typeof RawModFileSchema>;

export const RawInventoryRequestSchema = z.object({
  serverId: z.string().min(1),
  inventoryHash: z.string().min(16),
  scannedAt: z.string(),
  mods: z.array(RawModFileSchema),
  enrichmentIncomplete: z.boolean().optional(),
});

export type RawInventoryRequest = z.infer<typeof RawInventoryRequestSchema>;

const ServerConfigFieldsSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  loader: z.string().min(1).optional(),
  mcVersion: z.string().min(1),
  port: z.number().int().nullable(),
  hidden: z.boolean(),
  sources: z.array(ServerSourceSchema).min(1).optional(),
});

export const ServerConfigEntrySchema = ServerConfigFieldsSchema.extend({
  port: ServerConfigFieldsSchema.shape.port.default(null),
  hidden: ServerConfigFieldsSchema.shape.hidden.optional().default(false),
}).refine((entry) => Boolean(entry.loader) || (entry.sources?.length ?? 0) > 0, {
  message: "ServerConfigEntry must specify either loader or sources",
});

export type ServerConfigEntry = z.infer<typeof ServerConfigEntrySchema>;

/** Optional per-server overlay merged on top of auto-discovered R2 inventories. */
export const ServerConfigOverrideSchema = ServerConfigFieldsSchema.partial().extend({
  id: ServerConfigFieldsSchema.shape.id,
});

export type ServerConfigOverride = z.infer<typeof ServerConfigOverrideSchema>;

export const ServersConfigSchema = z.object({
  servers: z.array(ServerConfigOverrideSchema),
});

export type ServersConfig = z.infer<typeof ServersConfigSchema>;

export const ModOverrideSchema = z.object({
  nameZh: z.string().nullable().optional(),
  nameEn: z.string().optional(),
  description: z.string().nullable().optional(),
  iconUrl: z.string().url().nullable().optional(),
  categories: z.array(z.string()).optional(),
  side: SideRequirementSchema.optional(),
  links: z
    .object({
      modrinth: z.string().url().nullable().optional(),
      curseforge: z.string().url().nullable().optional(),
      mcmod: z.string().url().nullable().optional(),
    })
    .optional(),
});

export type ModOverride = z.infer<typeof ModOverrideSchema>;

export const OverridesConfigSchema = z.object({
  overrides: z.record(z.string(), ModOverrideSchema),
});

export type OverridesConfig = z.infer<typeof OverridesConfigSchema>;

export const CachedModRecordSchema = z.object({
  sha512: z.string(),
  murmur2: z.number().int().nonnegative(),
  modrinth: z
    .object({
      projectId: z.string(),
      slug: z.string(),
      title: z.string(),
      description: z.string(),
      iconUrl: z.string().url().nullable(),
      categories: z.array(z.string()),
      clientSide: z.string(),
      serverSide: z.string(),
      versionNumber: z.string().nullable(),
    })
    .nullable()
    .default(null),
  curseforge: z
    .object({
      modId: z.number().int(),
      slug: z.string(),
      name: z.string(),
      summary: z.string(),
      iconUrl: z.string().url().nullable(),
      websiteUrl: z.string().url().nullable(),
      categories: z.array(z.string()).default([]),
    })
    .nullable()
    .default(null),
  cfChecked: z.boolean().optional().default(false),
  incomplete: z.boolean().optional().default(false),
  cachedAt: z.string(),
});

export type CachedModRecord = z.infer<typeof CachedModRecordSchema>;

export const ModCacheIndexSchema = z.object({
  schemaVersion: z.literal(1),
  updatedAt: z.string(),
  records: z.record(z.string(), CachedModRecordSchema),
});

export type ModCacheIndex = z.infer<typeof ModCacheIndexSchema>;

export const CommunityIndexEntrySchema = z.object({
  nameZh: z.string().optional(),
  mcmodId: z.union([z.string(), z.number()]).optional(),
  cfSlug: z.string().optional(),
  mrSlug: z.string().optional(),
});

export type CommunityIndexEntry = z.infer<typeof CommunityIndexEntrySchema>;

export const SUPPORTED_LOCALES = ["en", "zh-CN"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export type SortField = "name" | "side" | "version";
export const SORT_FIELD_ORDER = ["name", "side"] as const;
export type ActiveSortField = (typeof SORT_FIELD_ORDER)[number];

export const FILTER_FACET_ORDER = ["server", "side", "category", "mod", "plugin"] as const;
export type FilterFacet = (typeof FILTER_FACET_ORDER)[number];

export const COMMAND_CATEGORY_ORDER = ["actions", "sorts", "filters"] as const;
export type CommandCategory = (typeof COMMAND_CATEGORY_ORDER)[number];

export type SortDir = "asc" | "desc";
export type ThemeMode = "light" | "dark" | "auto";
export const PAGE_VIEW_IDS = ["list", "table"] as const;
export type PageView = (typeof PAGE_VIEW_IDS)[number];

export function isPageView(value: string): value is PageView {
  return (PAGE_VIEW_IDS as readonly string[]).includes(value);
}

export const DescriptionLinesSchema = z.enum(["2-lines", "1-line", "hidden"]);
export type DescriptionLines = z.infer<typeof DescriptionLinesSchema>;

export const ListDensitySchema = z.enum(["comfortable", "compact"]);
export type ListDensity = z.infer<typeof ListDensitySchema>;

export const PlatformLinksVisibilitySchema = z.enum(["hover", "always", "hidden"]);
export type PlatformLinksVisibility = z.infer<typeof PlatformLinksVisibilitySchema>;

export const MotionModeSchema = z.enum(["system", "reduce", "standard"]);
export type MotionMode = z.infer<typeof MotionModeSchema>;

export const CompanionSkinPresetSchema = z.enum(["explorer", "redstone", "knight"]);
export type CompanionSkinPreset = z.infer<typeof CompanionSkinPresetSchema>;

export const CompanionArmModelSchema = z.enum(["auto", "classic", "slim"]);
export type CompanionArmModel = z.infer<typeof CompanionArmModelSchema>;

export const CompanionSizeSchema = z.enum(["small", "medium", "large", "xlarge"]);
export type CompanionSize = z.infer<typeof CompanionSizeSchema>;

export const CompanionBehaviorSchema = z.enum(["active", "calm", "still"]);
export type CompanionBehavior = z.infer<typeof CompanionBehaviorSchema>;

export const UserSettingsSchema = z.object({
  keyboardShortcuts: z.boolean().default(true),
  motionMode: MotionModeSchema.default("system"),
  showSecondaryName: z.boolean().default(true),
  showMissingZhBadge: z.boolean().default(false),
  descriptionLines: DescriptionLinesSchema.default("2-lines"),
  listDensity: ListDensitySchema.default("comfortable"),
  showModIcons: z.boolean().default(true),
  showVersion: z.boolean().default(true),
  showSideBadges: z.boolean().default(true),
  showCategories: z.boolean().default(true),
  showFilenames: z.boolean().default(true),
  platformLinksVisibility: PlatformLinksVisibilitySchema.default("hover"),
  showSearchFallbacks: z.boolean().default(true),
  companionEnabled: z.boolean().default(true),
  companionSkinPreset: CompanionSkinPresetSchema.default("explorer"),
  companionArmModel: CompanionArmModelSchema.default("auto"),
  companionSize: CompanionSizeSchema.default("medium"),
  companionBehavior: CompanionBehaviorSchema.default("active"),
  companionDraggable: z.boolean().default(true),
  companionLookAtCursor: z.boolean().default(true),
  companionScrollReact: z.boolean().default(true),
  companionShowEmotes: z.boolean().default(true),
  companionShowShadow: z.boolean().default(true),
});

export type UserSettings = z.infer<typeof UserSettingsSchema>;

export const DEFAULT_USER_SETTINGS: UserSettings = UserSettingsSchema.parse({});

export function parseStoredUserSettings(raw: string | null): UserSettings {
  if (!raw) return { ...DEFAULT_USER_SETTINGS };
  try {
    const parsed: unknown = JSON.parse(raw);
    const result = UserSettingsSchema.safeParse(parsed);
    return result.success ? result.data : { ...DEFAULT_USER_SETTINGS };
  } catch {
    return { ...DEFAULT_USER_SETTINGS };
  }
}

export type SideTag = "server" | "client" | "unknown";

export const SIDE_ORDER: Record<SideRequirement, number> = {
  both_required: 1,
  server_only: 2,
  client_optional: 3,
  client_only: 3,
  unknown: 4,
};

export const SIDE_FACET_ORDER: SideTag[] = ["server", "client", "unknown"];

export const CANONICAL_CATEGORY_KEYS = [
  "technology",
  "utility",
  "library",
  "mobs",
  "optimization",
  "storage",
  "magic",
  "adventure",
  "worldgen",
  "decoration",
  "food",
  "equipment",
  "management",
  "social",
  "game-mechanics",
  "cursed",
  "economy",
  "minigame",
  "transportation",
  "addons",
] as const;

export type CanonicalCategoryKey = (typeof CANONICAL_CATEGORY_KEYS)[number];

export const CATEGORY_SLUG_TO_KEY: Record<string, CanonicalCategoryKey> = {
  // Modrinth categories
  technology: "technology",
  utility: "utility",
  library: "library",
  mobs: "mobs",
  optimization: "optimization",
  storage: "storage",
  magic: "magic",
  adventure: "adventure",
  worldgen: "worldgen",
  decoration: "decoration",
  food: "food",
  equipment: "equipment",
  management: "management",
  social: "social",
  "game-mechanics": "game-mechanics",
  cursed: "cursed",
  economy: "economy",
  minigame: "minigame",
  transportation: "transportation",
  // CurseForge Minecraft mod category slugs
  "library-api": "library",
  "api-and-library": "library",
  "adventure-rpg": "adventure",
  "armor-weapons-tools": "equipment",
  cosmetic: "decoration",
  "mc-food": "food",
  "world-gen": "worldgen",
  "world-biomes": "worldgen",
  "world-ores-resources": "worldgen",
  "world-structures": "worldgen",
  "world-dimensions": "worldgen",
  "world-mobs": "mobs",
  "technology-processing": "technology",
  "technology-player-transport": "transportation",
  "technology-energy": "technology",
  "technology-item-fluid-energy-transport": "technology",
  "technology-farming": "technology",
  "technology-automation": "technology",
  "technology-genetics": "technology",
  "technology-networking": "technology",
  "technology-redstone": "technology",
  redstone: "technology",
  "server-utility": "management",
  "map-information": "utility",
  "utility-qol": "utility",
  "mc-miscellaneous": "utility",
  miscellaneous: "utility",
  bugfixes: "utility",
  education: "utility",
  "mc-creator": "utility",
  performance: "optimization",
  "mc-addons": "addons",
  "applied-energistics-2": "technology",
  "thermal-expansion": "technology",
  "industrial-craft": "technology",
  buildcraft: "technology",
  forestry: "technology",
  "tinkers-construct": "equipment",
  create: "technology",
  "integrated-dynamics": "technology",
  "blood-magic": "magic",
  thaumcraft: "magic",
  crafttweaker: "game-mechanics",
  kubejs: "game-mechanics",
  "twitch-integration": "social",
};

/** Backward-compatibility map for already-published schemaVersion: 1 catalogs containing Chinese categories. */
export const LEGACY_ZH_CATEGORY_TO_KEY: Record<string, CanonicalCategoryKey> = {
  科技: "technology",
  实用工具: "utility",
  前置库: "library",
  生物: "mobs",
  性能优化: "optimization",
  仓储: "storage",
  魔法: "magic",
  冒险: "adventure",
  世界生成: "worldgen",
  装饰: "decoration",
  食物: "food",
  装备: "equipment",
  管理: "management",
  社交: "social",
  游戏机制: "game-mechanics",
  整活: "cursed",
  经济: "economy",
  小游戏: "minigame",
  交通: "transportation",
  附属模组: "addons",
};

export function normalizeCategoryKey(raw: string): string {
  return CATEGORY_SLUG_TO_KEY[raw.toLowerCase()] ?? LEGACY_ZH_CATEGORY_TO_KEY[raw] ?? raw;
}
