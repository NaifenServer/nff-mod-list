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

export const ServerConfigEntrySchema = z
  .object({
    id: z.string().min(1),
    name: z.string().min(1),
    loader: z.string().min(1).optional(),
    mcVersion: z.string().min(1),
    port: z.number().int().nullable().default(null),
    hidden: z.boolean().optional().default(false),
    sources: z.array(ServerSourceSchema).min(1).optional(),
  })
  .refine((entry) => Boolean(entry.loader) || (entry.sources?.length ?? 0) > 0, {
    message: "ServerConfigEntry must specify either loader or sources",
  });

export type ServerConfigEntry = z.infer<typeof ServerConfigEntrySchema>;

export const ServersConfigSchema = z.object({
  servers: z.array(ServerConfigEntrySchema),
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

export type SortField = "name" | "side" | "version";
export const SORT_FIELD_ORDER = ["name", "side"] as const;
export type ActiveSortField = (typeof SORT_FIELD_ORDER)[number];

export const FILTER_FACET_ORDER = ["server", "side", "category", "mod", "plugin"] as const;
export type FilterFacet = (typeof FILTER_FACET_ORDER)[number];

export const COMMAND_CATEGORY_ORDER = ["actions", "sorts", "filters"] as const;
export type CommandCategory = (typeof COMMAND_CATEGORY_ORDER)[number];

export type SortDir = "asc" | "desc";
export type ThemeMode = "light" | "dark" | "auto";
export type UiLanguage = "zh-CN" | "en";
export const PAGE_LAYOUT_IDS = ["default"] as const;
export type PageLayout = (typeof PAGE_LAYOUT_IDS)[number];

export function isPageLayout(value: string): value is PageLayout {
  return (PAGE_LAYOUT_IDS as readonly string[]).includes(value);
}

export type SideTag = "server" | "client" | "unknown";

export const SIDE_TAG_LABELS: Record<SideTag, string> = {
  server: "服务端",
  client: "客户端",
  unknown: "未知端侧",
};

export const SIDE_META: Record<SideRequirement, { label: string; order: number }> = {
  both_required: { label: "服务端/客户端", order: 1 },
  server_only: { label: "服务端", order: 2 },
  client_optional: { label: "客户端", order: 3 },
  client_only: { label: "客户端", order: 3 },
  unknown: { label: "未知端侧", order: 4 },
};

export const SIDE_FACET_ORDER: SideTag[] = ["server", "client", "unknown"];

export const CATEGORY_ZH: Record<string, string> = {
  // Modrinth categories
  technology: "科技",
  utility: "实用工具",
  library: "前置库",
  mobs: "生物",
  optimization: "性能优化",
  storage: "仓储",
  magic: "魔法",
  adventure: "冒险",
  worldgen: "世界生成",
  decoration: "装饰",
  food: "食物",
  equipment: "装备",
  management: "管理",
  social: "社交",
  "game-mechanics": "游戏机制",
  cursed: "整活",
  economy: "经济",
  minigame: "小游戏",
  transportation: "交通",
  // CurseForge Minecraft mod category slugs
  "library-api": "前置库",
  "api-and-library": "前置库",
  "adventure-rpg": "冒险",
  "armor-weapons-tools": "装备",
  cosmetic: "装饰",
  "mc-food": "食物",
  "world-gen": "世界生成",
  "world-biomes": "世界生成",
  "world-ores-resources": "世界生成",
  "world-structures": "世界生成",
  "world-dimensions": "世界生成",
  "world-mobs": "生物",
  "technology-processing": "科技",
  "technology-player-transport": "交通",
  "technology-energy": "科技",
  "technology-item-fluid-energy-transport": "科技",
  "technology-farming": "科技",
  "technology-automation": "科技",
  "technology-genetics": "科技",
  "technology-networking": "科技",
  "technology-redstone": "科技",
  redstone: "科技",
  "server-utility": "管理",
  "map-information": "实用工具",
  "utility-qol": "实用工具",
  "mc-miscellaneous": "实用工具",
  miscellaneous: "实用工具",
  bugfixes: "实用工具",
  education: "实用工具",
  "mc-creator": "实用工具",
  performance: "性能优化",
  "mc-addons": "附属模组",
  "applied-energistics-2": "科技",
  "thermal-expansion": "科技",
  "industrial-craft": "科技",
  buildcraft: "科技",
  forestry: "科技",
  "tinkers-construct": "装备",
  create: "科技",
  "integrated-dynamics": "科技",
  "blood-magic": "魔法",
  thaumcraft: "魔法",
  crafttweaker: "游戏机制",
  kubejs: "游戏机制",
  "twitch-integration": "社交",
};
