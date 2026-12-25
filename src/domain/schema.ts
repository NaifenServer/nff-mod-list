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

export const UiLocaleCatalogSchema = z
  .object({
    app: z
      .object({
        title: z.string(),
        loading: z.string(),
        loadFailed: z.string(),
        loadErrorFallback: z.string(),
      })
      .strict(),
    sidebar: z
      .object({
        toggle: z.string(),
        servers: z.string(),
        side: z.string(),
        clear: z.string(),
        all: z.string(),
        categories: z.string(),
        modCategories: z.string(),
        sideHelpLabel: z.string(),
        sideHelpServer: z.string(),
        sideHelpClient: z.string(),
        sideHelpUnknown: z.string(),
      })
      .strict(),
    settings: z
      .object({
        open: z.string(),
        title: z.string(),
        description: z.string(),
        language: z.string(),
        close: z.string(),
        searchPlaceholder: z.string(),
        searchEmpty: z.string(),
        groupSettings: z.string(),
        navGeneral: z.string(),
        navAppearance: z.string(),
        navDisplay: z.string(),
        navShortcuts: z.string(),
        subLanguage: z.string(),
        subFeatures: z.string(),
        subReset: z.string(),
        subTheme: z.string(),
        subView: z.string(),
        subMotion: z.string(),
        subNamingDesc: z.string(),
        subRowElements: z.string(),
        subPlatformLinks: z.string(),
        subKeybindingsGlobal: z.string(),
        subKeybindingsPalette: z.string(),
        showSecondaryName: z.string(),
        showMissingZhBadge: z.string(),
        descriptionLines: z.string(),
        descTwoLines: z.string(),
        descOneLine: z.string(),
        descHidden: z.string(),
        translatedDesc: z.string(),
        translatedDescHelp: z.string(),
        translatedDescHoverHelp: z.string(),
        translatedHover: z.string(),
        translatedOff: z.string(),
        translatedAlways: z.string(),
        density: z.string(),
        densityComfortable: z.string(),
        densityCompact: z.string(),
        showModIcons: z.string(),
        showVersion: z.string(),
        showSideBadges: z.string(),
        showCategories: z.string(),
        showFilenames: z.string(),
        platformLinks: z.string(),
        linksOnHover: z.string(),
        linksAlways: z.string(),
        linksHidden: z.string(),
        showSearchFallbacks: z.string(),
        showSearchFallbacksHelp: z.string(),
        motionMode: z.string(),
        motionSystem: z.string(),
        motionReduce: z.string(),
        motionStandard: z.string(),
        shortcuts: z.string(),
        showShortcuts: z.string(),
        shortcutPalette: z.string(),
        shortcutSearch: z.string(),
        shortcutEsc: z.string(),
        shortcutHintColon: z.string(),
        shortcutTabFill: z.string(),
        shortcutArrows: z.string(),
        shortcutEnter: z.string(),
        shortcutDeleteUnit: z.string(),
        shortcutUndoRedo: z.string(),
        resetTitle: z.string(),
        resetDesc: z.string(),
        resetButton: z.string(),
        comingSoon: z.string(),
        preview: z.string(),
        back: z.string(),
        navCompanion: z.string(),
        subCompanionGeneral: z.string(),
        subCompanionSkin: z.string(),
        subCompanionDisplay: z.string(),
        subCompanionBehavior: z.string(),
        subCompanionAnimations: z.string(),
        companionEnabled: z.string(),
        companionEnabledHelp: z.string(),
        companionPreset: z.string(),
        companionPresetNaifen: z.string(),
        companionPresetSteve: z.string(),
        companionPresetAlex: z.string(),
        companionArms: z.string(),
        companionArmsHelp: z.string(),
        companionArmsAuto: z.string(),
        companionArmsClassic: z.string(),
        companionArmsSlim: z.string(),
        companionDetectedClassic: z.string(),
        companionDetectedSlim: z.string(),
        companionSize: z.string(),
        companionSizeSmall: z.string(),
        companionSizeMedium: z.string(),
        companionSizeLarge: z.string(),
        companionSizeXlarge: z.string(),
        companionShowEmotes: z.string(),
        companionShowEmotesHelp: z.string(),
        companionShowShadow: z.string(),
        companionBehavior: z.string(),
        companionBehaviorHelp: z.string(),
        companionBehaviorActive: z.string(),
        companionBehaviorCalm: z.string(),
        companionBehaviorStill: z.string(),
        companionDraggable: z.string(),
        companionDraggableHelp: z.string(),
        companionLookAtCursor: z.string(),
        companionLookAtCursorHelp: z.string(),
        companionScrollReact: z.string(),
        companionScrollReactHelp: z.string(),
        companionCustomSkin: z.string(),
        companionCustomSkinHelp: z.string(),
        companionUploadSkin: z.string(),
        companionResetSkin: z.string(),
        companionAnimPack: z.string(),
        companionAnimPackHelp: z.string(),
        companionUploadAnim: z.string(),
        companionExportAnim: z.string(),
        companionResetAnim: z.string(),
      })
      .strict(),
    view: z
      .object({
        listLabel: z.string(),
        listDesc: z.string(),
        tableLabel: z.string(),
        tableDesc: z.string(),
        pixelLabel: z.string(),
        pixelDesc: z.string(),
      })
      .strict(),
    table: z
      .object({
        columnsButton: z.string(),
        showColumnsTitle: z.string(),
        showAllColumns: z.string(),
        colIcon: z.string(),
        colName: z.string(),
        colSecondaryName: z.string(),
        colVersion: z.string(),
        colSide: z.string(),
        colCategories: z.string(),
        colFilename: z.string(),
        colLinks: z.string(),
        filterColumn: z.string(),
        filterSideTitle: z.string(),
        filterCategoryTitle: z.string(),
        filterCategoryPlaceholder: z.string(),
        filterMultiHint: z.string(),
        clearSelected: z.string(),
        noFilterMatches: z.string(),
        expandCategories: z.string(),
        collapseCategories: z.string(),
        shownMods_one: z.string(),
        shownMods_other: z.string(),
        shownHybrid: z.string(),
        hybridModsCount_one: z.string(),
        hybridModsCount_other: z.string(),
        hybridPluginsCount_one: z.string(),
        hybridPluginsCount_other: z.string(),
        noDescription: z.string(),
        uncategorized: z.string(),
        sheetTabsAriaLabel: z.string(),
      })
      .strict(),
    language: z
      .object({
        en: z.string(),
        zhCN: z.string(),
      })
      .strict(),
    header: z
      .object({
        singleSummary_one: z.string(),
        singleSummary_other: z.string(),
        hybridSummary: z.string(),
        modsCount_one: z.string(),
        modsCount_other: z.string(),
        pluginsCount_one: z.string(),
        pluginsCount_other: z.string(),
        lastSynced: z.string(),
        portLabel: z.string(),
        copyPortTooltip: z.string(),
        copyPortAria: z.string(),
        portCopiedTooltip: z.string(),
      })
      .strict(),
    toolbar: z
      .object({
        searchLabel: z.string(),
        searchLabelHybrid: z.string(),
        searchPlaceholder: z.string(),
        searchPlaceholderHybrid: z.string(),
        clearSearch: z.string(),
        modsJump: z.string(),
        pluginsJump: z.string(),
        showingCount: z.string(),
        reset: z.string(),
        sortName: z.string(),
        sortSide: z.string(),
        sortAscHint: z.string(),
        sortDescHint: z.string(),
      })
      .strict(),
    list: z
      .object({
        emptyMods: z.string(),
        emptyHybrid: z.string(),
        resetFilters: z.string(),
        modsSection: z.string(),
        pluginsSection: z.string(),
        serverOnlyNote: z.string(),
      })
      .strict(),
    palette: z
      .object({
        title: z.string(),
        description: z.string(),
        inputPlaceholder: z.string(),
        empty: z.string(),
        booleanHint: z.string(),
        actions: z.string(),
        sorts: z.string(),
        filters: z.string(),
        facetServer: z.string(),
        facetCategory: z.string(),
        sortAsc: z.string(),
        sortDesc: z.string(),
        sortCurrent: z.string(),
        sortBy: z.string(),
        sortDirection: z.string(),
        cycleTheme: z.string(),
        allMods: z.string(),
        allPlugins: z.string(),
        searchSuffix: z.string(),
        applyQuery: z.string(),
        query: z.string(),
        matchesHeading: z.string(),
        crossServerMatchesHeading: z.string(),
        modsHeading: z.string(),
        hintNavigate: z.string(),
        hintFill: z.string(),
        hintSwitchVariant: z.string(),
        hintExitQuotes: z.string(),
        hintRun: z.string(),
        hintOpen: z.string(),
        hintOpenLink: z.string(),
        hintApply: z.string(),
        hintDeleteUnit: z.string(),
        hintJumpToError: z.string(),
        hintExit: z.string(),
        filterByModFallback: z.string(),
        variantsHeading: z.string(),
        variantKwExclude: z.string(),
        variantKwInclude: z.string(),
        variantKwAnd: z.string(),
        variantKwBoth: z.string(),
        variantKwOr: z.string(),
        variantNotAnd: z.string(),
        variantNotOrGroup: z.string(),
        variantNotOr: z.string(),
        variantNotAndGroup: z.string(),
        variantAnd: z.string(),
        variantOr: z.string(),
        errDroppedNegation: z.string(),
        errDroppedBinaryOp: z.string(),
        errSingleQuotes: z.string(),
        errUnquotedValue: z.string(),
        errUnknownFacet: z.string(),
        errUnknownSortField: z.string(),
        errInvalidSortDirection: z.string(),
        errUnmatchedParen: z.string(),
        errUnclosedQuote: z.string(),
        errIncompleteExpr: z.string(),
        errBareWord: z.string(),
        errEmptyValue: z.string(),
      })
      .strict(),
    filterView: z
      .object({
        title: z.string(),
        clear: z.string(),
        noQuery: z.string(),
        searchPlaceholder: z.string(),
        openServer: z.string(),
        collapseAll: z.string(),
        expandAll: z.string(),
        emptyTitle: z.string(),
        emptyHint: z.string(),
        editQuery: z.string(),
        exportHeader_one: z.string(),
        exportHeader_other: z.string(),
        exportColServer: z.string(),
      })
      .strict(),
    mod: z
      .object({
        missingZhBadge: z.string(),
      })
      .strict(),
    platform: z
      .object({
        mcmod: z.string(),
        openTooltip: z.string(),
        searchTooltip: z.string(),
      })
      .strict(),
    export: z
      .object({
        textButton: z.string(),
        markdownButton: z.string(),
        textHeaderMods_one: z.string(),
        textHeaderMods_other: z.string(),
        textHeaderHybrid_one: z.string(),
        textHeaderHybrid_other: z.string(),
        kindMod: z.string(),
        kindPlugin: z.string(),
        mdColKind: z.string(),
        mdColName: z.string(),
        mdColModName: z.string(),
        mdColVersion: z.string(),
        mdColSide: z.string(),
        mdColDescription: z.string(),
        mdColLinks: z.string(),
        localOnly: z.string(),
      })
      .strict(),
    toast: z
      .object({
        portCopied: z.string(),
        clipboardUnavailable: z.string(),
        exported_one: z.string(),
        exported_other: z.string(),
        exportedMods_one: z.string(),
        exportedMods_other: z.string(),
        dismiss: z.string(),
      })
      .strict(),
    theme: z
      .object({
        auto: z.string(),
        light: z.string(),
        dark: z.string(),
      })
      .strict(),
    side: z
      .object({
        server: z.string(),
        client: z.string(),
        unknown: z.string(),
      })
      .strict(),
    sideRequirement: z
      .object({
        both_required: z.string(),
        server_only: z.string(),
        client_optional: z.string(),
        client_only: z.string(),
        unknown: z.string(),
      })
      .strict(),
    sideDetail: z
      .object({
        manualOverride: z.string(),
        jarMetadata: z.string(),
        pluginServerOnly: z.string(),
        pluginLoaderServerOnly: z.string(),
      })
      .strict(),
    category: z
      .object({
        technology: z.string(),
        utility: z.string(),
        library: z.string(),
        mobs: z.string(),
        optimization: z.string(),
        storage: z.string(),
        magic: z.string(),
        adventure: z.string(),
        worldgen: z.string(),
        decoration: z.string(),
        food: z.string(),
        equipment: z.string(),
        management: z.string(),
        social: z.string(),
        "game-mechanics": z.string(),
        cursed: z.string(),
        economy: z.string(),
        minigame: z.string(),
        transportation: z.string(),
        addons: z.string(),
      })
      .strict(),
    companion: z
      .object({
        ariaLabel: z.string(),
        hide: z.string(),
        settings: z.string(),
        emoteGreet: z.string(),
        emoteShush: z.string(),
        skinApplied: z.string(),
        skinSaveFailed: z.string(),
        skinReset: z.string(),
        skinErrorNotPng: z.string(),
        skinErrorTooLarge: z.string(),
        skinErrorDimensions: z.string(),
        skinErrorDecode: z.string(),
        animLoaded_one: z.string(),
        animLoaded_other: z.string(),
        animExported: z.string(),
        animReset: z.string(),
        animErrorInvalid: z.string(),
        animErrorTooLarge: z.string(),
        animErrorParse: z.string(),
      })
      .strict(),
  })
  .strict();

export type UiLocaleCatalog = z.infer<typeof UiLocaleCatalogSchema>;

export const ServerLocaleCatalogSchema = z.object({
  servers: z.record(z.string(), z.string()),
});

export type ServerLocaleCatalog = z.infer<typeof ServerLocaleCatalogSchema>;

export const ModLocaleCatalogSchema = z.object({
  modNames: z.record(z.string(), z.string()),
  modDescriptions: z.record(z.string(), z.string()),
});

export type ModLocaleCatalog = z.infer<typeof ModLocaleCatalogSchema>;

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

export const CompanionSkinPresetSchema = z.enum(["naifen", "steve", "alex"]);
export type CompanionSkinPreset = z.infer<typeof CompanionSkinPresetSchema>;

export const CompanionArmModelSchema = z.enum(["auto", "classic", "slim"]);
export type CompanionArmModel = z.infer<typeof CompanionArmModelSchema>;

export const CompanionSizeSchema = z.enum(["small", "medium", "large", "xlarge"]);
export type CompanionSize = z.infer<typeof CompanionSizeSchema>;

export const CompanionBehaviorSchema = z.enum(["active", "calm", "still"]);
export type CompanionBehavior = z.infer<typeof CompanionBehaviorSchema>;

export const TranslatedDescModeSchema = z.enum(["off", "hover", "always"]);
export type TranslatedDescMode = z.infer<typeof TranslatedDescModeSchema>;

export const UserSettingsSchema = z.object({
  keyboardShortcuts: z.boolean().default(true),
  motionMode: MotionModeSchema.default("system"),
  showSecondaryName: z.boolean().default(true),
  showMissingZhBadge: z.boolean().default(false),
  descriptionLines: DescriptionLinesSchema.default("2-lines"),
  translatedDesc: TranslatedDescModeSchema.default("always"),
  listDensity: ListDensitySchema.default("comfortable"),
  showModIcons: z.boolean().default(true),
  showVersion: z.boolean().default(true),
  showSideBadges: z.boolean().default(true),
  showCategories: z.boolean().default(true),
  showFilenames: z.boolean().default(true),
  platformLinksVisibility: PlatformLinksVisibilitySchema.default("hover"),
  showSearchFallbacks: z.boolean().default(true),
  companionEnabled: z.boolean().default(true),
  companionSkinPreset: CompanionSkinPresetSchema.default("naifen"),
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
