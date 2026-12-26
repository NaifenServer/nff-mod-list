import { z } from "zod";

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
