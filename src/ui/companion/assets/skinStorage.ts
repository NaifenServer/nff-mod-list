export const COMPANION_SKIN_STORAGE_KEY = "nff-companion-skin";
export const MAX_SKIN_DATA_URL_CHARS = 120_000;

export function readStoredCompanionSkin(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(COMPANION_SKIN_STORAGE_KEY);
    if (!value?.startsWith("data:image/png;base64,")) return null;
    if (value.length > MAX_SKIN_DATA_URL_CHARS) return null;
    return value;
  } catch {
    return null;
  }
}

export function saveStoredCompanionSkin(dataUrl: string): boolean {
  if (typeof window === "undefined") return false;
  if (dataUrl.length > MAX_SKIN_DATA_URL_CHARS) return false;
  try {
    window.localStorage.setItem(COMPANION_SKIN_STORAGE_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function clearStoredCompanionSkin(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(COMPANION_SKIN_STORAGE_KEY);
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}
