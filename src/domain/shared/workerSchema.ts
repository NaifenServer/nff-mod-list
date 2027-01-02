import { z } from "zod";
import { EntryKindSchema, ServerSourceSchema, SideRequirementSchema } from "./catalogSchema.js";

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
  translationVersion: z.number().int().optional(),
  mods: z.array(RawModFileSchema),
  enrichmentIncomplete: z.boolean().optional(),
});

export type RawInventoryRequest = z.infer<typeof RawInventoryRequestSchema>;

export const McimModrinthTranslationSchema = z.object({
  project_id: z.string().min(1),
  translated: z.string().trim().min(1),
  original: z.string().trim().min(1),
  translated_at: z.string().min(1),
});

export type McimModrinthTranslation = z.infer<typeof McimModrinthTranslationSchema>;

export const McimCurseForgeTranslationSchema = z.object({
  modid: z.number().int(),
  translated: z.string().trim().min(1),
  original: z.string().trim().min(1),
  translated_at: z.string().min(1),
});

export type McimCurseForgeTranslation = z.infer<typeof McimCurseForgeTranslationSchema>;

const ServerConfigFieldsSchema = z.object({
  id: z.string().min(1),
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

export const CachedTranslationSchema = z.object({
  original: z.string(),
  translated: z.string(),
  translatedAt: z.string(),
});

export type CachedTranslation = z.infer<typeof CachedTranslationSchema>;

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
  translation: CachedTranslationSchema.nullable().optional().default(null),
  translationChecked: z.boolean().optional().default(false),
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
