import { getDefaultAnimationPack } from "./animation/compiler.js";
import type { AnimationPackMap } from "./animation/types.js";
import { registerCompanionRuntimeReset } from "./preferences.js";
import { loadSkinCanvasFromUrl } from "./skin/canvas.js";
import type { DetectedArmModel } from "./skin/png.js";
import {
  clearStoredCompanionSkin,
  readStoredCompanionSkin,
  saveStoredCompanionSkin,
} from "./skin/storage.js";

function createCompanionState() {
  let customSkinDataUrl = $state<string | null>(null);
  let detectedArmModel = $state<DetectedArmModel | null>(null);
  let customAnimClips = $state<AnimationPackMap | null>(null);

  const activeClips = $derived<AnimationPackMap>(
    customAnimClips
      ? { ...getDefaultAnimationPack(), ...customAnimClips }
      : getDefaultAnimationPack(),
  );

  function init(): void {
    const stored = readStoredCompanionSkin();
    customSkinDataUrl = stored;
    detectedArmModel = null;
    if (stored) {
      void loadSkinCanvasFromUrl(stored).then((loaded) => {
        if (customSkinDataUrl === stored && loaded) {
          detectedArmModel = loaded.detectedModel;
        }
      });
    }
  }

  function setCustomSkin(dataUrl: string, model: DetectedArmModel): boolean {
    customSkinDataUrl = dataUrl;
    detectedArmModel = model;
    return saveStoredCompanionSkin(dataUrl);
  }

  function clearCustomSkin(): void {
    customSkinDataUrl = null;
    detectedArmModel = null;
    clearStoredCompanionSkin();
  }

  function setCustomAnimPack(clips: AnimationPackMap): void {
    customAnimClips = clips;
  }

  function clearCustomAnimPack(): void {
    customAnimClips = null;
  }

  function reset(): void {
    clearCustomSkin();
    clearCustomAnimPack();
  }

  return {
    get customSkinDataUrl() {
      return customSkinDataUrl;
    },
    get detectedArmModel() {
      return detectedArmModel;
    },
    get customAnimClips() {
      return customAnimClips;
    },
    get activeClips() {
      return activeClips;
    },
    init,
    setCustomSkin,
    clearCustomSkin,
    setCustomAnimPack,
    clearCustomAnimPack,
    reset,
  };
}

export const companionState = createCompanionState();
registerCompanionRuntimeReset(() => companionState.reset());
