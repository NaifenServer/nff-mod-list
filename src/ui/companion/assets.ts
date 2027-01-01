import type { Locale } from "../../domain/locale.js";
import type {
  CompanionArmModel,
  CompanionBehavior,
  CompanionSize,
  CompanionSkinPreset,
} from "../../domain/userSettings.js";
import { type MessageKey, t, tp } from "../../i18n/messages.js";
import {
  type AnimationPackMap,
  compileAnimationPack,
  filterPlayableAnimations,
  getDefaultAnimationPack,
  MAX_ANIMATION_CLIPS,
  MAX_ANIMATION_FILE_BYTES,
  MAX_KEYFRAMES_PER_TRACK,
  normalizeBoneName,
  parseKeyframeChannel,
  sampleChannel,
  serializeDefaultAnimationPack,
} from "./assets/animation.js";
import {
  BUILTIN_SKIN_PRESETS,
  type DetectedArmModel,
  detectSkinArmModelFromRgba,
  fixOpaqueSkinRgba,
  isPngSignature,
  isValidSkinDimensions,
  MAX_SKIN_FILE_BYTES,
  parsePngDimensions,
  parseUploadedSkinFile,
  type SkinUploadResult,
} from "./assets/skin.js";
import {
  COMPANION_SKIN_STORAGE_KEY,
  clearStoredCompanionSkin,
  MAX_SKIN_DATA_URL_CHARS,
  readStoredCompanionSkin,
  saveStoredCompanionSkin,
} from "./assets/skinStorage.js";

export {
  type AnimationPackMap,
  BUILTIN_SKIN_PRESETS,
  COMPANION_SKIN_STORAGE_KEY,
  clearStoredCompanionSkin,
  compileAnimationPack,
  type DetectedArmModel,
  detectSkinArmModelFromRgba,
  filterPlayableAnimations,
  fixOpaqueSkinRgba,
  getDefaultAnimationPack,
  isPngSignature,
  isValidSkinDimensions,
  MAX_ANIMATION_CLIPS,
  MAX_ANIMATION_FILE_BYTES,
  MAX_KEYFRAMES_PER_TRACK,
  MAX_SKIN_DATA_URL_CHARS,
  MAX_SKIN_FILE_BYTES,
  normalizeBoneName,
  parseKeyframeChannel,
  parsePngDimensions,
  parseUploadedSkinFile,
  readStoredCompanionSkin,
  type SkinUploadResult,
  sampleChannel,
  saveStoredCompanionSkin,
  serializeDefaultAnimationPack,
};

export const COMPANION_ANIMATION_EXPORT_FILENAME = "nff-companion.animation.json";

export interface CompanionAssetFeedback {
  readonly locale: Locale;
  showToast(message: string, tone?: "error"): void;
}

export interface CompanionAssetRuntime {
  setCustomSkin(dataUrl: string, model: DetectedArmModel): boolean;
  setCustomAnimPack(clips: AnimationPackMap): void;
}

const SKIN_PRESET_LABEL_KEYS: Record<CompanionSkinPreset, MessageKey> = {
  naifen: "settings.companionPresetNaifen",
  steve: "settings.companionPresetSteve",
  alex: "settings.companionPresetAlex",
};

const ARM_MODEL_LABEL_KEYS: Record<CompanionArmModel, MessageKey> = {
  auto: "settings.companionArmsAuto",
  classic: "settings.companionArmsClassic",
  slim: "settings.companionArmsSlim",
};

const SIZE_LABEL_KEYS: Record<CompanionSize, MessageKey> = {
  small: "settings.companionSizeSmall",
  medium: "settings.companionSizeMedium",
  large: "settings.companionSizeLarge",
  xlarge: "settings.companionSizeXlarge",
};

const BEHAVIOR_LABEL_KEYS: Record<CompanionBehavior, MessageKey> = {
  active: "settings.companionBehaviorActive",
  calm: "settings.companionBehaviorCalm",
  still: "settings.companionBehaviorStill",
};

export function skinLabel(locale: Locale, preset: CompanionSkinPreset): string {
  return t(locale, SKIN_PRESET_LABEL_KEYS[preset]);
}

export function armLabel(locale: Locale, model: CompanionArmModel): string {
  return t(locale, ARM_MODEL_LABEL_KEYS[model]);
}

export function sizeLabel(locale: Locale, size: CompanionSize): string {
  return t(locale, SIZE_LABEL_KEYS[size]);
}

export function behaviorLabel(locale: Locale, behavior: CompanionBehavior): string {
  return t(locale, BEHAVIOR_LABEL_KEYS[behavior]);
}

export function detectedArmLabel(locale: Locale, model: DetectedArmModel): string {
  return t(
    locale,
    model === "slim" ? "settings.companionDetectedSlim" : "settings.companionDetectedClassic",
  );
}

export async function uploadCompanionSkin(
  file: File,
  runtime: CompanionAssetRuntime,
  feedback: CompanionAssetFeedback,
): Promise<void> {
  const { locale } = feedback;
  const result = await parseUploadedSkinFile(file);
  if (!result.ok) {
    if (result.reason === "too-large") {
      feedback.showToast(t(locale, "companion.skinErrorTooLarge"), "error");
    } else if (result.reason === "invalid-dimensions") {
      feedback.showToast(
        t(locale, "companion.skinErrorDimensions", {
          width: result.width ?? 0,
          height: result.height ?? 0,
        }),
        "error",
      );
    } else if (result.reason === "not-png") {
      feedback.showToast(t(locale, "companion.skinErrorNotPng"), "error");
    } else {
      feedback.showToast(t(locale, "companion.skinErrorDecode"), "error");
    }
    return;
  }
  const persisted = runtime.setCustomSkin(result.dataUrl, result.detectedModel);
  if (!persisted) {
    feedback.showToast(t(locale, "companion.skinSaveFailed"), "error");
    return;
  }
  const modelLabel = armLabel(locale, result.detectedModel);
  feedback.showToast(t(locale, "companion.skinApplied", { name: file.name, model: modelLabel }));
}

export async function importCompanionAnimationPack(
  file: File,
  runtime: Pick<CompanionAssetRuntime, "setCustomAnimPack">,
  feedback: CompanionAssetFeedback,
): Promise<void> {
  const { locale } = feedback;
  if (file.size > MAX_ANIMATION_FILE_BYTES) {
    feedback.showToast(t(locale, "companion.animErrorTooLarge"), "error");
    return;
  }
  try {
    const text = await file.text();
    const parsed: unknown = JSON.parse(text);
    const imported = filterPlayableAnimations(compileAnimationPack(parsed));
    const uniqueClips = new Set(Object.values(imported));
    if (uniqueClips.size === 0) {
      feedback.showToast(t(locale, "companion.animErrorInvalid"), "error");
      return;
    }
    runtime.setCustomAnimPack(imported);
    feedback.showToast(tp(locale, "companion.animLoaded", uniqueClips.size, { name: file.name }));
  } catch {
    feedback.showToast(t(locale, "companion.animErrorParse"), "error");
  }
}

export function serializeCompanionAnimationExport(): string {
  return serializeDefaultAnimationPack();
}

export function exportCompanionAnimationPack(feedback: CompanionAssetFeedback): void {
  const blob = new Blob([serializeCompanionAnimationExport()], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = COMPANION_ANIMATION_EXPORT_FILENAME;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
  feedback.showToast(t(feedback.locale, "companion.animExported"));
}
