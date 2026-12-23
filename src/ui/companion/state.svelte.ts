import { type AnimationPackMap, getDefaultAnimationPack } from "./animation.js";
import {
  clearStoredCompanionSkin,
  type DetectedArmModel,
  loadSkinCanvasFromDataUrl,
  readStoredCompanionSkin,
  saveStoredCompanionSkin,
} from "./skin.js";

function createCompanionState() {
  let customSkinDataUrl = $state<string | null>(null);
  let detectedArmModel = $state<DetectedArmModel | null>(null);
  let customAnimClips = $state<AnimationPackMap | null>(null);
  let customAnimName = $state<string | null>(null);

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
      void loadSkinCanvasFromDataUrl(stored).then((loaded) => {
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

  function setCustomAnimPack(name: string, clips: AnimationPackMap): void {
    customAnimName = name;
    customAnimClips = clips;
  }

  function clearCustomAnimPack(): void {
    customAnimName = null;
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
    get customAnimName() {
      return customAnimName;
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
