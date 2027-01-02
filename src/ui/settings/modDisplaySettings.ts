import { getContext, setContext } from "svelte";
import { DEFAULT_USER_SETTINGS, type UserSettings } from "../../domain/userSettings.js";

export type ModDisplaySettings = Pick<
  UserSettings,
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
  | "translatedDesc"
>;

export const DEFAULT_MOD_DISPLAY_SETTINGS: ModDisplaySettings = DEFAULT_USER_SETTINGS;

const MOD_DISPLAY_SETTINGS_KEY = Symbol("nff-mod-display-settings");
const defaultGetter = (): ModDisplaySettings => DEFAULT_MOD_DISPLAY_SETTINGS;

export function setModDisplaySettings(getter: () => ModDisplaySettings): void {
  setContext(MOD_DISPLAY_SETTINGS_KEY, getter);
}

export function getModDisplaySettings(): () => ModDisplaySettings {
  return (
    getContext<(() => ModDisplaySettings) | undefined>(MOD_DISPLAY_SETTINGS_KEY) ?? defaultGetter
  );
}
