import { clearStoredCompanionSkin } from "./assets/skinStorage.js";

type CompanionRuntimeReset = () => void;

let runtimeReset: CompanionRuntimeReset | null = null;

export function registerCompanionRuntimeReset(handler: CompanionRuntimeReset | null): void {
  runtimeReset = handler;
}

export function resetCompanionPreferences(): void {
  clearStoredCompanionSkin();
  runtimeReset?.();
}
