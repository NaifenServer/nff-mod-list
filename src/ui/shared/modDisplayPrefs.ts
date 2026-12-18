import { getContext, setContext } from "svelte";
import { DEFAULT_USER_PREFERENCES, type UserPreferences } from "../../domain/schema.js";

export type ModDisplayPrefs = Pick<
  UserPreferences,
  | "showSecondaryName"
  | "showMissingZhBadge"
  | "descriptionLines"
  | "listDensity"
  | "showModIcons"
  | "showVersion"
  | "showSideBadges"
  | "showCategories"
  | "showFilenames"
  | "platformLinksVisibility"
  | "showSearchFallbacks"
>;

export const DEFAULT_MOD_DISPLAY_PREFS: ModDisplayPrefs = DEFAULT_USER_PREFERENCES;

const MOD_DISPLAY_PREFS_KEY = Symbol("nff-mod-display-prefs");
const defaultGetter = (): ModDisplayPrefs => DEFAULT_MOD_DISPLAY_PREFS;

export function setModDisplayPrefs(getter: () => ModDisplayPrefs): void {
  setContext(MOD_DISPLAY_PREFS_KEY, getter);
}

export function getModDisplayPrefs(): () => ModDisplayPrefs {
  return getContext<(() => ModDisplayPrefs) | undefined>(MOD_DISPLAY_PREFS_KEY) ?? defaultGetter;
}
