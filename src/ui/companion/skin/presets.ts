import type { CompanionSkinPreset } from "../../../domain/userSettings.js";
import alexSkinUrl from "./assets/alex.png";
import naifenSkinUrl from "./assets/naifen.png";
import steveSkinUrl from "./assets/steve.png";
import type { DetectedArmModel } from "./png.js";

export interface BuiltinSkinMeta {
  url: string;
  armModel: DetectedArmModel;
}

export const BUILTIN_SKIN_PRESETS: Record<CompanionSkinPreset, BuiltinSkinMeta> = {
  naifen: { url: naifenSkinUrl, armModel: "classic" },
  steve: { url: steveSkinUrl, armModel: "classic" },
  alex: { url: alexSkinUrl, armModel: "slim" },
};
