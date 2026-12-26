export type Vec3 = [number, number, number];

export type KeyframeLerpMode = "linear" | "smooth" | "catmullrom";

export interface KeyframePoint {
  t: number;
  v: Vec3;
  pre?: Vec3;
  lerpMode?: KeyframeLerpMode;
}

export type CanonicalBoneName =
  | "root"
  | "head"
  | "torso"
  | "leftArm"
  | "rightArm"
  | "leftLeg"
  | "rightLeg"
  | "leftLegBend"
  | "rightLegBend";

export interface CompiledBoneTrack {
  rotation: KeyframePoint[] | null;
  position: KeyframePoint[] | null;
}

export interface CompiledAnimationClip {
  name: string;
  shortKey?: string;
  loop: boolean;
  length: number;
  bones: Partial<Record<CanonicalBoneName, CompiledBoneTrack>>;
}

export type AnimationPackMap = Record<string, CompiledAnimationClip>;

export interface BedrockKeyframeObject {
  vector?: unknown;
  post?: unknown;
  pre?: unknown;
  lerp_mode?: KeyframeLerpMode;
}

export type BedrockChannel = Record<string, unknown> | unknown[];

export interface BedrockBoneDef {
  rotation?: BedrockChannel;
  position?: BedrockChannel;
}

export interface BedrockAnimationDef {
  loop?: boolean | "hold_on_last_frame";
  animation_length?: number;
  bones?: Record<string, BedrockBoneDef>;
}

export interface BedrockAnimationPack {
  format_version: string;
  animations: Record<string, BedrockAnimationDef>;
}
