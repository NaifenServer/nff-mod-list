import { DEFAULT_USER_SETTINGS, type UserSettings } from "../domain/userSettings.js";
import { applyMotionPreference } from "./documentEffects.js";
import { persistSettings, readStoredSettings } from "./storage.js";

export function createSettingsController() {
  let settings = $state<UserSettings>({ ...DEFAULT_USER_SETTINGS });

  function initSettings(): void {
    if (typeof window === "undefined") return;
    settings = readStoredSettings();
    applyMotionPreference(settings.motionMode);
  }

  function updateSettings(patch: Partial<UserSettings>): void {
    const next: UserSettings = { ...settings, ...patch };
    settings = next;
    applyMotionPreference(next.motionMode);
    persistSettings(next);
  }

  function resetSettings(): void {
    settings = { ...DEFAULT_USER_SETTINGS };
    applyMotionPreference("system");
  }

  return {
    get settings() {
      return settings;
    },
    initSettings,
    updateSettings,
    resetSettings,
  };
}
