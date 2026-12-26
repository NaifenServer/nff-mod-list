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
  translatedDescription: z.string().nullable().optional(),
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
