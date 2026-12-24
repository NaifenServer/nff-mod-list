export type Vec3 = [number, number, number];

export const MAX_ANIMATION_FILE_BYTES = 1024 * 1024;
export const MAX_ANIMATION_CLIPS = 256;
export const MAX_KEYFRAMES_PER_TRACK = 512;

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

interface BedrockKeyframeObject {
  vector?: unknown;
  post?: unknown;
  pre?: unknown;
  lerp_mode?: KeyframeLerpMode;
}

type BedrockChannel = Record<string, unknown> | unknown[];

interface BedrockBoneDef {
  rotation?: BedrockChannel;
  position?: BedrockChannel;
}

interface BedrockAnimationDef {
  loop?: boolean | "hold_on_last_frame";
  animation_length?: number;
  bones?: Record<string, BedrockBoneDef>;
}

interface BedrockAnimationPack {
  format_version: string;
  animations: Record<string, BedrockAnimationDef>;
}

function cr(v: Vec3): BedrockKeyframeObject {
  return { vector: v, lerp_mode: "catmullrom" };
}

function lin(v: Vec3): BedrockKeyframeObject {
  return { vector: v, lerp_mode: "linear" };
}

function finiteNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function parseVec3(raw: unknown): Vec3 | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  return [finiteNumber(raw[0]), finiteNumber(raw[1]), finiteNumber(raw[2])];
}

const CLIP_SIT_2: BedrockAnimationDef = {
  loop: true,
  animation_length: 2.4,
  bones: {
    root: {
      position: { "0.0": [0, 21, 0], "1.2": [0, 21.4, 0], "2.4": [0, 21, 0] },
    },
    torso: {
      rotation: {
        "0.0": cr([-2, -2, -1]),
        "1.2": cr([-5, 2, 1]),
        "2.4": cr([-2, -2, -1]),
      },
    },
    head: {
      rotation: {
        "0.0": cr([4, -12, -3]),
        "0.75": cr([2, -4, 2]),
        "1.35": cr([5, 14, 3]),
        "2.4": cr([4, -12, -3]),
      },
    },
    leftArm: {
      rotation: {
        "0.0": cr([16, -4, -3]),
        "1.2": cr([20, -2, -5]),
        "2.4": cr([16, -4, -3]),
      },
    },
    rightArm: {
      rotation: {
        "0.0": cr([16, 4, 3]),
        "1.2": cr([12, 2, 5]),
        "2.4": cr([16, 4, 3]),
      },
    },
    leftLeg: { rotation: { "0.0": [86, 0, -4], "2.4": [86, 0, -4] } },
    rightLeg: { rotation: { "0.0": [86, 0, 4], "2.4": [86, 0, 4] } },
    leftLegBend: {
      rotation: {
        "0.0": cr([-68, 0, 0]),
        "0.6": cr([-82, 0, 0]),
        "1.2": cr([-88, 0, 0]),
        "1.8": cr([-74, 0, 0]),
        "2.4": cr([-68, 0, 0]),
      },
    },
    rightLegBend: {
      rotation: {
        "0.0": cr([-88, 0, 0]),
        "0.6": cr([-74, 0, 0]),
        "1.2": cr([-68, 0, 0]),
        "1.8": cr([-82, 0, 0]),
        "2.4": cr([-88, 0, 0]),
      },
    },
  },
};

const CLIP_GREET: BedrockAnimationDef = {
  loop: true,
  animation_length: 0.96,
  bones: {
    root: {
      rotation: { "0.0": [0, 0, 0] },
      position: {
        "0.0": cr([0, 0, 0]),
        "0.16": cr([0, -2.0, 0]),
        "0.48": cr([0, 0.3, 0]),
        "0.72": cr([0, -1.6, 0]),
        "0.96": cr([0, 0, 0]),
      },
    },
    torso: {
      rotation: {
        "0.0": cr([0, 6, -4]),
        "0.24": cr([2, 10, -7]),
        "0.56": cr([0, 4, -3]),
        "0.96": cr([0, 6, -4]),
      },
    },
    head: {
      rotation: {
        "0.0": cr([2, -4, 6]),
        "0.24": cr([5, 6, 9]),
        "0.56": cr([0, -6, 3]),
        "0.78": cr([4, 4, 8]),
        "0.96": cr([2, -4, 6]),
      },
    },
    rightArm: {
      rotation: {
        "0.0": cr([148, -10, 32]),
        "0.22": cr([154, -14, 2]),
        "0.46": cr([146, -8, 34]),
        "0.70": cr([154, -14, 4]),
        "0.96": cr([148, -10, 32]),
      },
    },
    leftArm: {
      rotation: {
        "0.0": cr([6, 4, -6]),
        "0.48": cr([12, 6, -10]),
        "0.96": cr([6, 4, -6]),
      },
    },
  },
};

const DEFAULT_ANIMATION_PACK: BedrockAnimationPack = {
  format_version: "1.8.0",
  animations: {
    "animation.player.idle": {
      loop: true,
      animation_length: 3.2,
      bones: {
        root: {
          position: {
            "0.0": cr([0, 0, 0]),
            "0.9": cr([0, -0.7, 0]),
            "1.7": cr([0, 0.2, 0]),
            "2.5": cr([0, -0.5, 0]),
            "3.2": cr([0, 0, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([0, -3, -1]),
            "1.0": cr([-2, 2, 1.5]),
            "2.1": cr([1, 4, 1]),
            "3.2": cr([0, -3, -1]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([0, -10, -3]),
            "0.85": cr([3, -2, 4]),
            "1.7": cr([2, 12, 2]),
            "2.5": cr([-1, 5, -2]),
            "3.2": cr([0, -10, -3]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([3, 2, -3.5]),
            "1.1": cr([-4, -2, -6]),
            "2.2": cr([1, 1, -4]),
            "3.2": cr([3, 2, -3.5]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([-3, -2, 3.5]),
            "0.9": cr([2, 2, 5.5]),
            "2.0": cr([5, 3, 4]),
            "3.2": cr([-3, -2, 3.5]),
          },
        },
      },
    },
    "animation.player.walk": {
      loop: true,
      animation_length: 0.76,
      bones: {
        root: {
          position: {
            "0.0": cr([0, 0.2, 0]),
            "0.19": cr([0, -0.7, 0]),
            "0.38": cr([0, 0.2, 0]),
            "0.57": cr([0, -0.7, 0]),
            "0.76": cr([0, 0.2, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([-2, -2.5, -0.8]),
            "0.19": cr([-3, 0, 0]),
            "0.38": cr([-2, 2.5, 0.8]),
            "0.57": cr([-3, 0, 0]),
            "0.76": cr([-2, -2.5, -0.8]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([0.5, 1.5, 0.5]),
            "0.19": cr([1.5, 0, 0]),
            "0.38": cr([0.5, -1.5, -0.5]),
            "0.57": cr([1.5, 0, 0]),
            "0.76": cr([0.5, 1.5, 0.5]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([24, 0, -2.5]),
            "0.19": cr([0, 0, -3.5]),
            "0.38": cr([-24, 0, -2.5]),
            "0.57": cr([0, 0, -3]),
            "0.76": cr([24, 0, -2.5]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([-24, 0, 2.5]),
            "0.19": cr([0, 0, 3]),
            "0.38": cr([24, 0, 2.5]),
            "0.57": cr([0, 0, 3.5]),
            "0.76": cr([-24, 0, 2.5]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": cr([-26, 0, -1]),
            "0.19": cr([4, 0, -1]),
            "0.38": cr([26, 0, -1]),
            "0.57": cr([0, 0, -1]),
            "0.76": cr([-26, 0, -1]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": cr([26, 0, 1]),
            "0.19": cr([0, 0, 1]),
            "0.38": cr([-26, 0, 1]),
            "0.57": cr([4, 0, 1]),
            "0.76": cr([26, 0, 1]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": cr([-2, 0, 0]),
            "0.19": cr([-14, 0, 0]),
            "0.38": cr([-3, 0, 0]),
            "0.57": cr([-1, 0, 0]),
            "0.76": cr([-2, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": cr([-3, 0, 0]),
            "0.19": cr([-1, 0, 0]),
            "0.38": cr([-2, 0, 0]),
            "0.57": cr([-14, 0, 0]),
            "0.76": cr([-3, 0, 0]),
          },
        },
      },
    },
    "animation.player.sit": CLIP_SIT_2,
    "animation.player.sleep": {
      loop: true,
      animation_length: 3.0,
      bones: {
        root: {
          rotation: { "0.0": [84, 0, 0], "3.0": [84, 0, 0] },
          position: { "0.0": [0, 0, 0], "1.5": [0, -0.8, 0], "3.0": [0, 0, 0] },
        },
        head: { rotation: { "0.0": [-6, -4, -2], "1.5": [-10, 4, 2], "3.0": [-6, -4, -2] } },
        leftArm: { rotation: { "0.0": [6, 0, -4], "1.5": [10, 0, -6], "3.0": [6, 0, -4] } },
        rightArm: { rotation: { "0.0": [6, 0, 4], "1.5": [10, 0, 6], "3.0": [6, 0, 4] } },
        leftLeg: { rotation: { "0.0": [2, 0, -2], "3.0": [2, 0, -2] } },
        rightLeg: { rotation: { "0.0": [-2, 0, 2], "3.0": [-2, 0, 2] } },
        leftLegBend: { rotation: { "0.0": [-4, 0, 0], "3.0": [-4, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-4, 0, 0], "3.0": [-4, 0, 0] } },
      },
    },
    "animation.player.stand": {
      loop: true,
      animation_length: 2.6,
      bones: {
        root: { position: { "0.0": [0, 0, 0], "1.3": [0, -0.6, 0], "2.6": [0, 0, 0] } },
        torso: { rotation: { "0.0": [0, -2, 0], "1.3": [0, 2, 0], "2.6": [0, -2, 0] } },
        head: { rotation: { "0.0": [0, -4, -2], "1.3": [2, 4, 2], "2.6": [0, -4, -2] } },
        leftArm: { rotation: { "0.0": [2, 0, -2.5], "1.3": [-2, 0, -3.5], "2.6": [2, 0, -2.5] } },
        rightArm: { rotation: { "0.0": [-2, 0, 2.5], "1.3": [2, 0, 3.5], "2.6": [-2, 0, 2.5] } },
      },
    },
    "animation.player.sit_1": {
      loop: true,
      animation_length: 2.4,
      bones: {
        root: { position: { "0.0": [0, 17.5, 0], "2.4": [0, 17.5, 0] } },
        torso: {
          rotation: {
            "0.0": cr([-10, -2, -1]),
            "1.2": cr([-13, 2, 1]),
            "2.4": cr([-10, -2, -1]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([4, -8, -3]),
            "1.2": cr([2, 10, 3]),
            "2.4": cr([4, -8, -3]),
          },
        },
        leftArm: { rotation: { "0.0": [46, 0, 6], "1.2": [50, 2, 8], "2.4": [46, 0, 6] } },
        rightArm: { rotation: { "0.0": [46, 0, -6], "1.2": [50, -2, -8], "2.4": [46, 0, -6] } },
        leftLeg: { rotation: { "0.0": [78, 0, -5], "1.2": [82, 0, -6], "2.4": [78, 0, -5] } },
        rightLeg: { rotation: { "0.0": [78, 0, 5], "1.2": [82, 0, 6], "2.4": [78, 0, 5] } },
        leftLegBend: { rotation: { "0.0": [-20, 0, 0], "1.2": [-24, 0, 0], "2.4": [-20, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-20, 0, 0], "1.2": [-24, 0, 0], "2.4": [-20, 0, 0] } },
      },
    },
    "animation.player.sit_2": CLIP_SIT_2,
    "animation.player.nod": {
      loop: true,
      animation_length: 1.2,
      bones: {
        torso: {
          rotation: {
            "0.0": cr([0, 0, 0]),
            "0.25": cr([-7, 0, 0]),
            "0.5": cr([1, 0, 0]),
            "0.75": cr([-6, 0, 0]),
            "1.0": cr([1, 0, 0]),
            "1.2": cr([0, 0, 0]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([0, 0, 0]),
            "0.25": cr([-30, 0, 2]),
            "0.5": cr([6, 0, -1]),
            "0.75": cr([-28, 0, -2]),
            "1.0": cr([4, 0, 1]),
            "1.2": cr([0, 0, 0]),
          },
        },
        leftArm: { rotation: { "0.0": [2, 0, -2], "0.6": [-2, 0, -3], "1.2": [2, 0, -2] } },
        rightArm: { rotation: { "0.0": [-2, 0, 2], "0.6": [2, 0, 3], "1.2": [-2, 0, 2] } },
      },
    },
    "animation.player.crouch": {
      loop: true,
      animation_length: 1.8,
      bones: {
        root: { position: { "0.0": [0, 3.5, 0], "0.9": [0, 4.1, 0], "1.8": [0, 3.5, 0] } },
        torso: {
          rotation: {
            "0.0": cr([-26, -2, -1]),
            "0.9": cr([-28, 2, 1]),
            "1.8": cr([-26, -2, -1]),
          },
        },
        head: { rotation: { "0.0": [2, -6, -2], "0.9": [0, 6, 2], "1.8": [2, -6, -2] } },
        leftArm: { rotation: { "0.0": [22, 0, -3], "0.9": [24, 0, -5], "1.8": [22, 0, -3] } },
        rightArm: { rotation: { "0.0": [22, 0, 3], "0.9": [24, 0, 5], "1.8": [22, 0, 3] } },
        leftLeg: { rotation: { "0.0": [48, 0, -3], "1.8": [48, 0, -3] } },
        rightLeg: { rotation: { "0.0": [48, 0, 3], "1.8": [48, 0, 3] } },
        leftLegBend: { rotation: { "0.0": [-48, 0, 0], "1.8": [-48, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-48, 0, 0], "1.8": [-48, 0, 0] } },
      },
    },
    "animation.player.jump": {
      loop: false,
      animation_length: 0.48,
      bones: {
        root: {
          position: {
            "0.0": lin([0, 2.5, 0]),
            "0.12": cr([0, -2.5, 0]),
            "0.3": cr([0, -1.0, 0]),
            "0.48": cr([0, 0, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": lin([-16, 0, 0]),
            "0.12": cr([8, 4, -2]),
            "0.3": cr([4, 2, 0]),
            "0.48": cr([2, 0, 0]),
          },
        },
        head: {
          rotation: {
            "0.0": lin([-8, 0, 0]),
            "0.12": cr([10, -4, 3]),
            "0.3": cr([4, 0, 0]),
            "0.48": cr([0, 0, 0]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": lin([28, 0, -6]),
            "0.12": cr([132, -8, -18]),
            "0.3": cr([116, -4, -14]),
            "0.48": cr([108, 0, -12]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": lin([28, 0, 6]),
            "0.12": cr([124, 8, 18]),
            "0.3": cr([112, 4, 14]),
            "0.48": cr([108, 0, 12]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": lin([34, 0, -2]),
            "0.12": cr([54, 0, -4]),
            "0.3": cr([44, 0, -3]),
            "0.48": cr([40, 0, -2]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": lin([22, 0, 2]),
            "0.12": cr([-22, 0, 4]),
            "0.3": cr([-16, 0, 3]),
            "0.48": cr([-14, 0, 2]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": lin([-38, 0, 0]),
            "0.12": cr([-54, 0, 0]),
            "0.3": cr([-44, 0, 0]),
            "0.48": cr([-40, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": lin([-26, 0, 0]),
            "0.12": cr([-14, 0, 0]),
            "0.3": cr([-18, 0, 0]),
            "0.48": cr([-18, 0, 0]),
          },
        },
      },
    },
    "animation.player.greet": CLIP_GREET,
    "animation.player.doze": {
      loop: true,
      animation_length: 2.6,
      bones: {
        root: {
          rotation: { "0.0": [0, 0, -1.5], "1.3": [0, 0, 1.5], "2.6": [0, 0, -1.5] },
          position: { "0.0": [0, 0.8, 0], "1.3": [0, 1.8, 0], "2.6": [0, 0.8, 0] },
        },
        torso: {
          rotation: {
            "0.0": cr([-6, 0, -1.5]),
            "1.3": cr([-12, 0, 1.5]),
            "2.6": cr([-6, 0, -1.5]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([-8, -2, -4]),
            "0.65": cr([-28, 3, 5]),
            "1.3": cr([-14, 0, 2]),
            "1.95": cr([-30, -3, -5]),
            "2.6": cr([-8, -2, -4]),
          },
        },
        leftArm: { rotation: { "0.0": [6, 0, -4], "1.3": [12, 0, -6], "2.6": [6, 0, -4] } },
        rightArm: { rotation: { "0.0": [6, 0, 4], "1.3": [12, 0, 6], "2.6": [6, 0, 4] } },
      },
    },
    "animation.player.sneak": {
      loop: true,
      animation_length: 0.96,
      bones: {
        root: {
          position: {
            "0.0": cr([0, 3.6, 0]),
            "0.24": cr([0, 2.9, 0]),
            "0.48": cr([0, 3.6, 0]),
            "0.72": cr([0, 2.9, 0]),
            "0.96": cr([0, 3.6, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([-26, -6, -2]),
            "0.24": cr([-29, 0, 0]),
            "0.48": cr([-26, 6, 2]),
            "0.72": cr([-29, 0, 0]),
            "0.96": cr([-26, -6, -2]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([5, -5, -3]),
            "0.48": cr([5, 5, 3]),
            "0.96": cr([5, -5, -3]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([14, -4, -3]),
            "0.48": cr([34, 4, -5]),
            "0.96": cr([14, -4, -3]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([34, -4, 5]),
            "0.48": cr([14, 4, 3]),
            "0.96": cr([34, -4, 5]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": cr([26, 0, -2]),
            "0.48": cr([60, 0, -2]),
            "0.96": cr([26, 0, -2]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": cr([60, 0, 2]),
            "0.48": cr([26, 0, 2]),
            "0.96": cr([60, 0, 2]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": cr([-32, 0, 0]),
            "0.24": cr([-58, 0, 0]),
            "0.48": cr([-44, 0, 0]),
            "0.96": cr([-32, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": cr([-44, 0, 0]),
            "0.48": cr([-32, 0, 0]),
            "0.72": cr([-58, 0, 0]),
            "0.96": cr([-44, 0, 0]),
          },
        },
      },
    },
    "animation.player.t_bag": {
      loop: true,
      animation_length: 0.36,
      bones: {
        root: {
          position: { "0.0": [0, 0, 0], "0.18": [0, 4.4, 0], "0.36": [0, 0, 0] },
        },
        torso: {
          rotation: { "0.0": [0, 0, 0], "0.18": [-28, 0, 0], "0.36": [0, 0, 0] },
        },
        leftArm: {
          rotation: { "0.0": [4, 0, -2], "0.18": [26, 0, -6], "0.36": [4, 0, -2] },
        },
        rightArm: {
          rotation: { "0.0": [4, 0, 2], "0.18": [26, 0, 6], "0.36": [4, 0, 2] },
        },
        leftLeg: { rotation: { "0.0": [0, 0, -2], "0.18": [48, 0, -4], "0.36": [0, 0, -2] } },
        rightLeg: { rotation: { "0.0": [0, 0, 2], "0.18": [48, 0, 4], "0.36": [0, 0, 2] } },
        leftLegBend: { rotation: { "0.0": [0, 0, 0], "0.18": [-48, 0, 0], "0.36": [0, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [0, 0, 0], "0.18": [-48, 0, 0], "0.36": [0, 0, 0] } },
      },
    },
    "animation.player.shush": {
      loop: true,
      animation_length: 1.6,
      bones: {
        root: { position: { "0.0": [0, 3.5, 0], "0.8": [0, 3.9, 0], "1.6": [0, 3.5, 0] } },
        torso: { rotation: { "0.0": [-24, -4, -2], "0.8": [-24, 4, 2], "1.6": [-24, -4, -2] } },
        head: { rotation: { "0.0": [4, -4, -4], "0.8": [2, 4, 4], "1.6": [4, -4, -4] } },
        leftArm: { rotation: { "0.0": [20, 0, -4], "1.6": [20, 0, -4] } },
        rightArm: {
          rotation: { "0.0": [136, 6, -14], "0.8": [142, 8, -10], "1.6": [136, 6, -14] },
        },
        leftLeg: { rotation: { "0.0": [48, 0, -3], "1.6": [48, 0, -3] } },
        rightLeg: { rotation: { "0.0": [48, 0, 3], "1.6": [48, 0, 3] } },
        leftLegBend: { rotation: { "0.0": [-48, 0, 0], "1.6": [-48, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-48, 0, 0], "1.6": [-48, 0, 0] } },
      },
    },
    "animation.player.snooze_1": {
      loop: true,
      animation_length: 2.8,
      bones: {
        root: { position: { "0.0": [0, 17.5, 0], "2.8": [0, 17.5, 0] } },
        torso: { rotation: { "0.0": [-16, 0, -1], "1.4": [-20, 0, 1], "2.8": [-16, 0, -1] } },
        head: { rotation: { "0.0": [-16, -2, -4], "1.4": [-30, 2, 4], "2.8": [-16, -2, -4] } },
        leftArm: { rotation: { "0.0": [46, 0, 6], "1.4": [48, 0, 8], "2.8": [46, 0, 6] } },
        rightArm: { rotation: { "0.0": [46, 0, -6], "1.4": [48, 0, -8], "2.8": [46, 0, -6] } },
        leftLeg: { rotation: { "0.0": [78, 0, -4], "2.8": [78, 0, -4] } },
        rightLeg: { rotation: { "0.0": [78, 0, 4], "2.8": [78, 0, 4] } },
        leftLegBend: { rotation: { "0.0": [-22, 0, 0], "2.8": [-22, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-22, 0, 0], "2.8": [-22, 0, 0] } },
      },
    },
    "animation.player.snooze_2": {
      loop: true,
      animation_length: 2.8,
      bones: {
        root: { position: { "0.0": [0, 21, 0], "2.8": [0, 21, 0] } },
        torso: { rotation: { "0.0": [-18, 0, -1], "1.4": [-22, 0, 1], "2.8": [-18, 0, -1] } },
        head: { rotation: { "0.0": [-18, -3, -4], "1.4": [-30, 3, 4], "2.8": [-18, -3, -4] } },
        leftArm: { rotation: { "0.0": [18, 0, -3], "1.4": [22, 0, -5], "2.8": [18, 0, -3] } },
        rightArm: { rotation: { "0.0": [18, 0, 3], "1.4": [22, 0, 5], "2.8": [18, 0, 3] } },
        leftLeg: { rotation: { "0.0": [86, 0, -4], "2.8": [86, 0, -4] } },
        rightLeg: { rotation: { "0.0": [86, 0, 4], "2.8": [86, 0, 4] } },
        leftLegBend: { rotation: { "0.0": [-78, 0, 0], "1.4": [-84, 0, 0], "2.8": [-78, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-84, 0, 0], "1.4": [-78, 0, 0], "2.8": [-84, 0, 0] } },
      },
    },
    "animation.player.crawl": {
      loop: true,
      animation_length: 0.96,
      bones: {
        root: {
          rotation: {
            "0.0": [-86, 0, 0],
            "0.96": [-86, 0, 0],
          },
          position: { "0.0": [0, -2, 0], "0.48": [0, -1, 0], "0.96": [0, -2, 0] },
        },
        torso: {
          rotation: {
            "0.0": cr([0, -6, -3]),
            "0.48": cr([0, 6, 3]),
            "0.96": cr([0, -6, -3]),
          },
        },
        head: { rotation: { "0.0": [36, -6, -2], "0.48": [36, 6, 2], "0.96": [36, -6, -2] } },
        leftArm: {
          rotation: { "0.0": [146, 0, -10], "0.48": [174, 0, -16], "0.96": [146, 0, -10] },
        },
        rightArm: {
          rotation: { "0.0": [174, 0, 16], "0.48": [146, 0, 10], "0.96": [174, 0, 16] },
        },
        leftLeg: { rotation: { "0.0": [-12, 0, -2], "0.48": [14, 0, -2], "0.96": [-12, 0, -2] } },
        rightLeg: { rotation: { "0.0": [14, 0, 2], "0.48": [-12, 0, 2], "0.96": [14, 0, 2] } },
        leftLegBend: {
          rotation: { "0.0": [-10, 0, 0], "0.48": [-34, 0, 0], "0.96": [-10, 0, 0] },
        },
        rightLegBend: {
          rotation: { "0.0": [-34, 0, 0], "0.48": [-10, 0, 0], "0.96": [-34, 0, 0] },
        },
      },
    },
    "animation.player.mine": {
      loop: true,
      animation_length: 0.72,
      bones: {
        root: {
          position: {
            "0.0": cr([0, -0.6, 0]),
            "0.22": cr([0, -1.0, 0]),
            "0.36": cr([0, 2.2, 0]),
            "0.46": cr([0, 1.4, 0]),
            "0.72": cr([0, -0.6, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([6, -16, -4]),
            "0.22": lin([8, -20, -5]),
            "0.36": cr([-22, 14, 4]),
            "0.46": cr([-18, 10, 3]),
            "0.72": cr([6, -16, -4]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([-12, 12, -3]),
            "0.22": lin([-10, 14, -4]),
            "0.36": cr([-24, -8, 3]),
            "0.46": cr([-20, -4, 2]),
            "0.72": cr([-12, 12, -3]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([158, -12, 14]),
            "0.22": lin([166, -14, 16]),
            "0.36": cr([28, 12, -10]),
            "0.46": cr([38, 10, -8]),
            "0.72": cr([158, -12, 14]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([18, 6, -10]),
            "0.22": lin([26, 8, -12]),
            "0.36": cr([-20, -6, -14]),
            "0.46": cr([-10, -2, -12]),
            "0.72": cr([18, 6, -10]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": cr([14, 0, -3]),
            "0.22": cr([16, 0, -3]),
            "0.36": cr([28, 0, -4]),
            "0.46": cr([24, 0, -3]),
            "0.72": cr([14, 0, -3]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": cr([-10, 0, 3]),
            "0.22": cr([-12, 0, 3]),
            "0.36": cr([12, 0, 4]),
            "0.46": cr([6, 0, 3]),
            "0.72": cr([-10, 0, 3]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": cr([-14, 0, 0]),
            "0.22": cr([-16, 0, 0]),
            "0.36": cr([-28, 0, 0]),
            "0.46": cr([-24, 0, 0]),
            "0.72": cr([-14, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": cr([-10, 0, 0]),
            "0.22": cr([-12, 0, 0]),
            "0.36": cr([-18, 0, 0]),
            "0.46": cr([-14, 0, 0]),
            "0.72": cr([-10, 0, 0]),
          },
        },
      },
    },
    "animation.player.craft": {
      loop: true,
      animation_length: 2.2,
      bones: {
        root: {
          position: {
            "0.0": cr([0, 0, 0]),
            "0.55": cr([0, 0.2, 0]),
            "1.05": cr([0, 0, 0]),
            "1.22": cr([0, 0.8, 0]),
            "1.36": cr([0, 0.1, 0]),
            "1.5": cr([0, 0.8, 0]),
            "1.85": cr([0, 0, 0]),
            "2.2": cr([0, 0, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([-10, -4, -1]),
            "0.35": cr([-16, -2, -1]),
            "0.55": cr([-14, 2, 1]),
            "0.85": cr([-18, 4, 1.5]),
            "1.05": cr([-16, -3, -1]),
            "1.22": lin([-24, 3, 1]),
            "1.36": cr([-15, -2, -1]),
            "1.5": lin([-24, 3, 1]),
            "1.85": cr([-10, 0, 0]),
            "2.2": cr([-10, -4, -1]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([-16, -6, -2]),
            "0.35": cr([-22, -4, -2]),
            "0.55": cr([-20, 4, 2]),
            "0.85": cr([-24, 6, 3]),
            "1.05": cr([-18, -4, -1]),
            "1.22": cr([-24, -2, -1]),
            "1.36": cr([-19, 2, 1]),
            "1.5": cr([-24, -2, -1]),
            "1.85": cr([-14, -4, 2]),
            "2.02": cr([-18, -8, -1]),
            "2.2": cr([-16, -6, -2]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([46, 0, 10]),
            "0.55": cr([48, 0, 10]),
            "0.8": cr([34, 0, 14]),
            "1.05": cr([42, 0, 12]),
            "1.22": cr([38, 0, 12]),
            "1.5": cr([38, 0, 12]),
            "1.85": cr([44, 0, 10]),
            "2.2": cr([46, 0, 10]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([50, 0, -10]),
            "0.3": cr([36, 0, -14]),
            "0.55": cr([54, 0, -10]),
            "0.85": cr([66, 0, -8]),
            "1.05": cr([60, 0, -8]),
            "1.22": lin([32, 0, -12]),
            "1.36": cr([58, 0, -8]),
            "1.5": lin([32, 0, -12]),
            "1.85": cr([48, 0, -10]),
            "2.2": cr([50, 0, -10]),
          },
        },
      },
    },
    "animation.player.chest": {
      loop: false,
      animation_length: 4.2,
      bones: {
        root: {
          position: {
            "0.0": [0, 0, 0],
            "0.45": [0, 0, 0],
            "1.0": cr([0, 2.6, 0]),
            "1.35": cr([0, 3.4, 0]),
            "2.35": cr([0, 3.4, 0]),
            "2.55": cr([0, 2.6, 0]),
            "2.75": cr([0, 3.0, 0]),
            "3.45": cr([0, 0.8, 0]),
            "4.2": [0, 0, 0],
          },
        },
        torso: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.45": cr([-6, 0, 0]),
            "1.0": cr([-18, -3, 0]),
            "1.35": cr([-26, -5, -1]),
            "1.85": cr([-30, 5, 1]),
            "2.35": cr([-26, -4, -1]),
            "2.55": cr([-20, 2, 1]),
            "2.75": cr([-24, 0, 0]),
            "3.45": cr([-8, 0, 0]),
            "4.2": [0, 0, 0],
          },
        },
        head: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.45": cr([-16, 0, 0]),
            "1.0": cr([-24, -4, -1]),
            "1.35": cr([-28, -10, -4]),
            "1.85": cr([-34, 10, 4]),
            "2.2": cr([-30, -8, -3]),
            "2.55": cr([-18, 4, 2]),
            "2.75": cr([-22, 0, 0]),
            "3.45": cr([-8, 0, 0]),
            "4.2": [0, 0, 0],
          },
        },
        leftArm: {
          rotation: {
            "0.0": [4, 0, -2],
            "0.45": cr([18, 0, 4]),
            "0.95": cr([68, 0, 8]),
            "1.35": cr([34, 0, 14]),
            "1.75": cr([56, 0, 10]),
            "2.15": cr([34, 0, 14]),
            "2.55": cr([50, 0, 12]),
            "2.85": cr([44, 0, 10]),
            "3.45": cr([16, 0, 2]),
            "4.2": [4, 0, -2],
          },
        },
        rightArm: {
          rotation: {
            "0.0": [4, 0, 2],
            "0.55": cr([42, 0, -6]),
            "0.95": cr([96, 0, -8]),
            "1.35": cr([56, 0, -10]),
            "1.75": cr([34, 0, -14]),
            "2.15": cr([56, 0, -10]),
            "2.55": cr([40, 0, -12]),
            "2.85": cr([92, 0, -8]),
            "3.35": cr([40, 0, -6]),
            "3.85": cr([12, 0, 0]),
            "4.2": [4, 0, 2],
          },
        },
        leftLeg: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.45": [0, 0, 0],
            "1.0": cr([26, 0, -2]),
            "1.35": cr([34, 0, -3]),
            "2.75": cr([34, 0, -3]),
            "3.45": cr([10, 0, -1]),
            "4.2": [0, 0, 0],
          },
        },
        rightLeg: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.45": [0, 0, 0],
            "1.0": cr([26, 0, 2]),
            "1.35": cr([34, 0, 3]),
            "2.75": cr([34, 0, 3]),
            "3.45": cr([10, 0, 1]),
            "4.2": [0, 0, 0],
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.45": [0, 0, 0],
            "1.0": cr([-26, 0, 0]),
            "1.35": cr([-34, 0, 0]),
            "2.75": cr([-34, 0, 0]),
            "3.45": cr([-10, 0, 0]),
            "4.2": [0, 0, 0],
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.45": [0, 0, 0],
            "1.0": cr([-26, 0, 0]),
            "1.35": cr([-34, 0, 0]),
            "2.75": cr([-34, 0, 0]),
            "3.45": cr([-10, 0, 0]),
            "4.2": [0, 0, 0],
          },
        },
      },
    },
    "animation.player.wave": CLIP_GREET,
    "animation.player.mount_wall": {
      loop: false,
      animation_length: 0.34,
      bones: {
        torso: { rotation: { "0.0": [0, 0, 0], "0.34": [-6, 0, 0] } },
        leftArm: { rotation: { "0.0": [20, 0, -4], "0.34": [115, 0, -6] } },
        rightArm: { rotation: { "0.0": [20, 0, 4], "0.34": [105, 0, 6] } },
        leftLeg: { rotation: { "0.0": [0, 0, 0], "0.34": [16, 0, -2] } },
        rightLeg: { rotation: { "0.0": [0, 0, 0], "0.34": [-6, 0, 2] } },
        leftLegBend: { rotation: { "0.0": [0, 0, 0], "0.34": [-24, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [0, 0, 0], "0.34": [-16, 0, 0] } },
      },
    },
    "animation.player.climb": {
      loop: true,
      animation_length: 0.64,
      bones: {
        torso: {
          rotation: {
            "0.0": cr([-4, -6, -3]),
            "0.32": cr([-4, 6, 3]),
            "0.64": cr([-4, -6, -3]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([10, 4, -2]),
            "0.32": cr([10, -4, 2]),
            "0.64": cr([10, 4, -2]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([148, 0, -6]),
            "0.32": cr([94, 0, -4]),
            "0.64": cr([148, 0, -6]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([94, 0, 4]),
            "0.32": cr([148, 0, 6]),
            "0.64": cr([94, 0, 4]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": cr([0, 0, -3]),
            "0.32": cr([46, 0, -3]),
            "0.64": cr([0, 0, -3]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": cr([46, 0, 3]),
            "0.32": cr([0, 0, 3]),
            "0.64": cr([46, 0, 3]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": cr([-18, 0, 0]),
            "0.32": cr([-48, 0, 0]),
            "0.64": cr([-18, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": cr([-48, 0, 0]),
            "0.32": cr([-18, 0, 0]),
            "0.64": cr([-48, 0, 0]),
          },
        },
      },
    },
    "animation.player.mantle": {
      loop: false,
      animation_length: 0.42,
      bones: {
        torso: { rotation: { "0.0": [-10, 0, 0], "0.2": [-22, 4, 0], "0.42": [0, 0, 0] } },
        head: { rotation: { "0.0": [6, 0, 0], "0.2": [10, -4, 0], "0.42": [0, 0, 0] } },
        leftArm: { rotation: { "0.0": [85, 0, -4], "0.22": [35, 0, -6], "0.42": [6, 0, -2] } },
        rightArm: { rotation: { "0.0": [85, 0, 4], "0.22": [35, 0, 6], "0.42": [6, 0, 2] } },
        leftLeg: { rotation: { "0.0": [18, 0, -2], "0.22": [42, 0, -3], "0.42": [0, 0, 0] } },
        rightLeg: { rotation: { "0.0": [8, 0, 2], "0.22": [18, 0, 2], "0.42": [0, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-24, 0, 0], "0.22": [-46, 0, 0], "0.42": [0, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-14, 0, 0], "0.22": [-20, 0, 0], "0.42": [0, 0, 0] } },
      },
    },
    "animation.player.resist_drag": {
      loop: true,
      animation_length: 0.6,
      bones: {
        root: { position: { "0.0": [0, 5.0, 0], "0.3": [0, 6.2, 0], "0.6": [0, 5.0, 0] } },
        torso: {
          rotation: { "0.0": [-24, -4, 0], "0.3": [-28, 4, 0], "0.6": [-24, -4, 0] },
        },
        head: { rotation: { "0.0": [14, 0, -3], "0.3": [14, 0, 3], "0.6": [14, 0, -3] } },
        leftArm: {
          rotation: { "0.0": [58, 0, -8], "0.3": [64, 0, -12], "0.6": [58, 0, -8] },
        },
        rightArm: {
          rotation: { "0.0": [58, 0, 8], "0.3": [64, 0, 12], "0.6": [58, 0, 8] },
        },
        leftLeg: { rotation: { "0.0": [48, 0, -4] } },
        rightLeg: { rotation: { "0.0": [44, 0, 4] } },
        leftLegBend: { rotation: { "0.0": [-48, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-44, 0, 0] } },
      },
    },
    "animation.player.dragged": {
      loop: true,
      animation_length: 0.8,
      bones: {
        torso: { rotation: { "0.0": [0, -4, -2], "0.4": [0, 4, 2], "0.8": [0, -4, -2] } },
        head: { rotation: { "0.0": [6, -6, 4], "0.4": [6, 6, -4], "0.8": [6, -6, 4] } },
        leftArm: {
          rotation: { "0.0": [140, 0, -10], "0.4": [154, 0, -16], "0.8": [140, 0, -10] },
        },
        rightArm: {
          rotation: { "0.0": [154, 0, 16], "0.4": [140, 0, 10], "0.8": [154, 0, 16] },
        },
        leftLeg: { rotation: { "0.0": [-14, 0, -3], "0.4": [14, 0, -3], "0.8": [-14, 0, -3] } },
        rightLeg: { rotation: { "0.0": [14, 0, 3], "0.4": [-14, 0, 3], "0.8": [14, 0, 3] } },
        leftLegBend: { rotation: { "0.0": [-18, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-18, 0, 0] } },
      },
    },
    "animation.player.fall": {
      loop: true,
      animation_length: 0.48,
      bones: {
        torso: { rotation: { "0.0": [8, -4, -2], "0.24": [8, 4, 2], "0.48": [8, -4, -2] } },
        head: { rotation: { "0.0": [-4, 0, -3], "0.24": [-4, 0, 3], "0.48": [-4, 0, -3] } },
        leftArm: {
          rotation: { "0.0": [126, 0, -14], "0.24": [148, 0, -20], "0.48": [126, 0, -14] },
        },
        rightArm: {
          rotation: { "0.0": [148, 0, 20], "0.24": [126, 0, 14], "0.48": [148, 0, 20] },
        },
        leftLeg: { rotation: { "0.0": [32, 0, -3], "0.24": [-8, 0, -3], "0.48": [32, 0, -3] } },
        rightLeg: { rotation: { "0.0": [-8, 0, 3], "0.24": [32, 0, 3], "0.48": [-8, 0, 3] } },
        leftLegBend: { rotation: { "0.0": [-28, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-28, 0, 0] } },
      },
    },
    "animation.player.land": {
      loop: false,
      animation_length: 0.28,
      bones: {
        root: {
          position: {
            "0.0": lin([0, 5.2, 0]),
            "0.15": cr([0, -0.8, 0]),
            "0.28": cr([0, 0, 0]),
          },
        },
        torso: {
          rotation: {
            "0.0": lin([-18, 0, 0]),
            "0.15": cr([2, 0, 0]),
            "0.28": cr([0, 0, 0]),
          },
        },
        head: {
          rotation: {
            "0.0": lin([-10, 0, 0]),
            "0.15": cr([4, 0, 0]),
            "0.28": cr([0, 0, 0]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": lin([26, 0, -16]),
            "0.15": cr([-4, 0, -4]),
            "0.28": cr([0, 0, 0]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": lin([26, 0, 16]),
            "0.15": cr([-4, 0, 4]),
            "0.28": cr([0, 0, 0]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": lin([38, 0, -5]),
            "0.15": cr([-2, 0, -1]),
            "0.28": cr([0, 0, 0]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": lin([38, 0, 5]),
            "0.15": cr([-2, 0, 1]),
            "0.28": cr([0, 0, 0]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": lin([-38, 0, 0]),
            "0.15": cr([-2, 0, 0]),
            "0.28": cr([0, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": lin([-38, 0, 0]),
            "0.15": cr([-2, 0, 0]),
            "0.28": cr([0, 0, 0]),
          },
        },
      },
    },
    "animation.player.edge_grab": {
      loop: true,
      animation_length: 1.4,
      bones: {
        root: {
          position: {
            "0.0": cr([0, 0, 0]),
            "0.7": cr([0, 0.8, 0]),
            "1.4": cr([0, 0, 0]),
          },
          rotation: {
            "0.0": cr([0, 0, -5]),
            "0.7": cr([0, 0, -8]),
            "1.4": cr([0, 0, -5]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([-4, -10, -4]),
            "0.7": cr([-8, -6, -7]),
            "1.4": cr([-4, -10, -4]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([22, -14, 6]),
            "0.7": cr([18, -8, 10]),
            "1.4": cr([22, -14, 6]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([168, 0, -8]),
            "0.7": cr([164, 0, -10]),
            "1.4": cr([168, 0, -8]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([32, 6, -34]),
            "0.35": cr([46, 10, -44]),
            "0.7": cr([24, 4, -28]),
            "1.05": cr([42, 8, -40]),
            "1.4": cr([32, 6, -34]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": cr([12, 0, -4]),
            "0.45": cr([-10, 0, -6]),
            "0.95": cr([16, 0, -3]),
            "1.4": cr([12, 0, -4]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": cr([-12, 0, 4]),
            "0.45": cr([16, 0, 6]),
            "0.95": cr([-10, 0, 3]),
            "1.4": cr([-12, 0, 4]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": cr([-22, 0, 0]),
            "0.45": cr([-46, 0, 0]),
            "0.95": cr([-28, 0, 0]),
            "1.4": cr([-22, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": cr([-42, 0, 0]),
            "0.45": cr([-24, 0, 0]),
            "0.95": cr([-44, 0, 0]),
            "1.4": cr([-42, 0, 0]),
          },
        },
      },
    },
    "animation.player.climb_down": {
      loop: false,
      animation_length: 0.56,
      bones: {
        root: {
          position: {
            "0.0": cr([0, 0, 0]),
            "0.26": cr([0, 1.2, 0]),
            "0.56": cr([0, 0.4, 0]),
          },
          rotation: {
            "0.0": cr([0, 0, -4]),
            "0.26": cr([0, 0, -8]),
            "0.56": cr([0, 0, -5]),
          },
        },
        torso: {
          rotation: {
            "0.0": cr([-22, -12, -4]),
            "0.26": cr([-14, -10, -8]),
            "0.56": cr([-8, -6, -6]),
          },
        },
        head: {
          rotation: {
            "0.0": cr([-24, -10, 4]),
            "0.26": cr([-28, -8, 6]),
            "0.56": cr([-16, -6, 4]),
          },
        },
        rightArm: {
          rotation: {
            "0.0": cr([52, -8, 12]),
            "0.26": cr([122, -4, -2]),
            "0.56": cr([158, 0, -8]),
          },
        },
        leftArm: {
          rotation: {
            "0.0": cr([28, 6, -24]),
            "0.26": cr([44, 8, -34]),
            "0.56": cr([30, 4, -24]),
          },
        },
        leftLeg: {
          rotation: {
            "0.0": cr([34, 0, -4]),
            "0.26": cr([10, 0, -4]),
            "0.56": cr([14, 0, -3]),
          },
        },
        rightLeg: {
          rotation: {
            "0.0": cr([20, 0, 4]),
            "0.26": cr([-6, 0, 4]),
            "0.56": cr([6, 0, 3]),
          },
        },
        leftLegBend: {
          rotation: {
            "0.0": cr([-38, 0, 0]),
            "0.26": cr([-22, 0, 0]),
            "0.56": cr([-26, 0, 0]),
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": cr([-24, 0, 0]),
            "0.26": cr([-18, 0, 0]),
            "0.56": cr([-20, 0, 0]),
          },
        },
      },
    },
  },
};

const BONE_ALIASES: Record<string, CanonicalBoneName> = {
  root: "root",
  all: "root",
  waist: "root",
  player: "root",
  head: "head",
  torso: "torso",
  body: "torso",
  chest: "torso",
  leftarm: "leftArm",
  left_arm: "leftArm",
  larm: "leftArm",
  rightarm: "rightArm",
  right_arm: "rightArm",
  rarm: "rightArm",
  leftleg: "leftLeg",
  left_leg: "leftLeg",
  lleg: "leftLeg",
  rightleg: "rightLeg",
  right_leg: "rightLeg",
  rleg: "rightLeg",
  leftlegbend: "leftLegBend",
  left_shin: "leftLegBend",
  leftshin: "leftLegBend",
  rightlegbend: "rightLegBend",
  right_shin: "rightLegBend",
  rightshin: "rightLegBend",
};

export function normalizeBoneName(raw: string): CanonicalBoneName | null {
  return (
    BONE_ALIASES[
      String(raw)
        .toLowerCase()
        .replace(/[^a-z0-9_]/g, "")
    ] ?? null
  );
}

export function parseKeyframeChannel(channel: unknown): KeyframePoint[] | null {
  if (!channel) return null;
  if (Array.isArray(channel)) {
    if (channel.length < 3) return null;
    return [{ t: 0, v: parseVec3(channel) ?? [0, 0, 0] }];
  }
  if (typeof channel === "object") {
    const record = channel as Record<string, unknown>;
    const pts: KeyframePoint[] = [];
    let scanned = 0;
    for (const k in record) {
      if (!Object.hasOwn(record, k)) continue;
      if (scanned >= MAX_KEYFRAMES_PER_TRACK) break;
      scanned++;
      const t = Number(k);
      if (!Number.isFinite(t)) continue;
      let vec: Vec3 | null = null;
      let pre: Vec3 | null = null;
      let lerpMode: KeyframeLerpMode | undefined;
      const raw = record[k];
      if (Array.isArray(raw)) {
        vec = parseVec3(raw);
      } else if (raw && typeof raw === "object") {
        const kf = raw as BedrockKeyframeObject;
        vec = parseVec3(Array.isArray(kf.post) ? kf.post : kf.vector);
        pre = parseVec3(kf.pre);
        if (
          kf.lerp_mode === "linear" ||
          kf.lerp_mode === "smooth" ||
          kf.lerp_mode === "catmullrom"
        ) {
          lerpMode = kf.lerp_mode;
        }
      }
      if (vec) {
        const pt: KeyframePoint = { t, v: vec };
        if (pre) pt.pre = pre;
        if (lerpMode === "linear") {
          pt.lerpMode = "linear";
        } else if (lerpMode === "catmullrom") {
          pt.lerpMode = "catmullrom";
        }
        pts.push(pt);
      }
    }
    pts.sort((a, b) => a.t - b.t);
    return pts.length ? pts : null;
  }
  return null;
}

export function compileAnimationPack(json: unknown): AnimationPackMap {
  const compiled: AnimationPackMap = {};
  if (!json || typeof json !== "object") return compiled;

  const rootObj = json as Record<string, unknown>;

  // 1) Emotecraft JSON format
  if (
    rootObj.emote &&
    typeof rootObj.emote === "object" &&
    Array.isArray((rootObj.emote as Record<string, unknown>).moves)
  ) {
    const em = rootObj.emote as {
      degrees?: boolean;
      endTick?: number;
      isLoop?: boolean;
      moves: Array<Record<string, unknown>>;
    };
    const degScale = em.degrees ? 1 : 180 / Math.PI;
    const clipName = String(rootObj.name || "custom_emote")
      .toLowerCase()
      .replace(/\s+/g, "_");
    const bones: Partial<
      Record<CanonicalBoneName, { rotation: KeyframePoint[]; position: KeyframePoint[] }>
    > = {};
    let maxT = (finiteNumber(em.endTick) || 20) / 20;

    let moveCount = 0;
    for (const move of em.moves) {
      if (moveCount >= MAX_KEYFRAMES_PER_TRACK) break;
      moveCount++;
      if (!move || typeof move !== "object") continue;
      const t = (finiteNumber(move.tick) || 0) / 20;
      const easing = typeof move.easing === "string" ? move.easing.toUpperCase() : "";
      const isLinear = easing === "LINEAR";
      if (t > maxT) maxT = t;
      for (const [partKey, val] of Object.entries(move)) {
        if (!val || typeof val !== "object") continue;
        const bone = normalizeBoneName(partKey);
        if (!bone) continue;
        const part = val as Record<string, unknown>;
        if (!bones[bone]) bones[bone] = { rotation: [], position: [] };
        const entry = bones[bone];
        if (!entry) continue;
        if ("pitch" in part || "yaw" in part || "roll" in part) {
          const pt: KeyframePoint = {
            t,
            v: [
              finiteNumber(finiteNumber(part.pitch) * degScale),
              finiteNumber(finiteNumber(part.yaw) * degScale),
              finiteNumber(finiteNumber(part.roll) * degScale),
            ],
          };
          if (isLinear) {
            pt.lerpMode = "linear";
          }
          entry.rotation.push(pt);
        }
        if ("x" in part || "y" in part || "z" in part) {
          const pt: KeyframePoint = {
            t,
            v: [finiteNumber(part.x), finiteNumber(part.y), finiteNumber(part.z)],
          };
          if (isLinear) {
            pt.lerpMode = "linear";
          }
          entry.position.push(pt);
        }
        if ("bend" in part && (bone === "leftLeg" || bone === "rightLeg")) {
          const bendBone: CanonicalBoneName = bone === "leftLeg" ? "leftLegBend" : "rightLegBend";
          if (!bones[bendBone]) bones[bendBone] = { rotation: [], position: [] };
          const pt: KeyframePoint = {
            t,
            v: [-finiteNumber(finiteNumber(part.bend) * degScale), 0, 0],
          };
          if (isLinear) {
            pt.lerpMode = "linear";
          }
          bones[bendBone]?.rotation.push(pt);
        }
      }
    }

    const finalBones: Partial<Record<CanonicalBoneName, CompiledBoneTrack>> = {};
    for (const [boneKey, b] of Object.entries(bones) as Array<
      [CanonicalBoneName, { rotation: KeyframePoint[]; position: KeyframePoint[] }]
    >) {
      b.rotation.sort((a, c) => a.t - c.t);
      b.position.sort((a, c) => a.t - c.t);
      finalBones[boneKey] = {
        rotation: b.rotation.length ? b.rotation : null,
        position: b.position.length ? b.position : null,
      };
    }

    compiled[clipName] = {
      name: clipName,
      loop: Boolean(em.isLoop),
      length: Math.max(0.2, maxT),
      bones: finalBones,
    };
    return compiled;
  }

  // 2) Bedrock / Blockbench / GeckoLib .animation.json format
  const source =
    rootObj.animations && typeof rootObj.animations === "object"
      ? (rootObj.animations as Record<string, unknown>)
      : rootObj;

  let scannedDefs = 0;
  for (const rawName in source) {
    if (!Object.hasOwn(source, rawName)) continue;
    if (scannedDefs >= MAX_ANIMATION_CLIPS) break;
    scannedDefs++;
    const defRaw = source[rawName];
    if (!defRaw || typeof defRaw !== "object") continue;
    const def = defRaw as BedrockAnimationDef;
    if (!def.bones || typeof def.bones !== "object") continue;
    const bones: Partial<Record<CanonicalBoneName, CompiledBoneTrack>> = {};
    let maxT = finiteNumber(def.animation_length);
    for (const [bName, bData] of Object.entries(def.bones)) {
      const norm = normalizeBoneName(bName);
      if (!norm || !bData || typeof bData !== "object") continue;
      const rot = parseKeyframeChannel(bData.rotation);
      const pos = parseKeyframeChannel(bData.position);
      if (rot) maxT = Math.max(maxT, rot[rot.length - 1].t);
      if (pos) maxT = Math.max(maxT, pos[pos.length - 1].t);
      bones[norm] = { rotation: rot, position: pos };
    }
    const shortKey = rawName.split(".").pop();
    const clip: CompiledAnimationClip = {
      name: rawName,
      shortKey,
      loop: def.loop === true,
      length: Math.max(0.1, maxT || 1.0),
      bones,
    };
    compiled[rawName] = clip;
    if (shortKey && !compiled[shortKey]) {
      compiled[shortKey] = clip;
    }
    if (shortKey?.includes("_")) {
      const hyphenKey = shortKey.replace(/_/g, "-");
      if (!compiled[hyphenKey]) compiled[hyphenKey] = clip;
    } else if (shortKey?.includes("-")) {
      const underscoreKey = shortKey.replace(/-/g, "_");
      if (!compiled[underscoreKey]) compiled[underscoreKey] = clip;
    }
  }

  return compiled;
}

function catmullRom1D(p0: number, p1: number, p2: number, p3: number, u: number): number {
  const u2 = u * u;
  const u3 = u2 * u;
  return (
    0.5 *
    (2 * p1 +
      (-p0 + p2) * u +
      (2 * p0 - 5 * p1 + 4 * p2 - p3) * u2 +
      (-p0 + 3 * p1 - 3 * p2 + p3) * u3)
  );
}

export function sampleChannel(
  track: KeyframePoint[] | null | undefined,
  t: number,
  loop = false,
): Vec3 | null {
  if (!track?.length) return null;
  if (track.length === 1 || t <= track[0].t) return track[0].v;
  const last = track[track.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    if (t >= a.t && t <= b.t) {
      if (t === b.t) return b.v;
      const target = b.pre ?? b.v;
      const u = (t - a.t) / Math.max(0.0001, b.t - a.t);
      if (a.lerpMode === "linear") {
        return [
          a.v[0] + (target[0] - a.v[0]) * u,
          a.v[1] + (target[1] - a.v[1]) * u,
          a.v[2] + (target[2] - a.v[2]) * u,
        ];
      }
      if (a.lerpMode === "catmullrom" && track.length >= 3) {
        const lastIdx = track.length - 1;
        const p0 = i > 0 ? track[i - 1].v : loop ? track[lastIdx - 1].v : a.v;
        const p3 = i + 2 <= lastIdx ? track[i + 2].v : loop ? track[1].v : target;
        return [
          catmullRom1D(p0[0], a.v[0], target[0], p3[0], u),
          catmullRom1D(p0[1], a.v[1], target[1], p3[1], u),
          catmullRom1D(p0[2], a.v[2], target[2], p3[2], u),
        ];
      }
      const e = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return [
        a.v[0] + (target[0] - a.v[0]) * e,
        a.v[1] + (target[1] - a.v[1]) * e,
        a.v[2] + (target[2] - a.v[2]) * e,
      ];
    }
  }
  return last.v;
}

let cachedDefaultPack: AnimationPackMap | null = null;

export function getDefaultAnimationPack(): AnimationPackMap {
  if (!cachedDefaultPack) {
    cachedDefaultPack = compileAnimationPack(DEFAULT_ANIMATION_PACK);
  }
  return cachedDefaultPack;
}

export function filterPlayableAnimations(pack: AnimationPackMap): AnimationPackMap {
  const defaults = getDefaultAnimationPack();
  const filtered: AnimationPackMap = {};
  for (const key of Object.keys(pack)) {
    if (!Object.hasOwn(defaults, key)) continue;
    const clip = pack[key];
    if (clip) filtered[key] = clip;
  }
  return filtered;
}

export function serializeDefaultAnimationPack(): string {
  return JSON.stringify(DEFAULT_ANIMATION_PACK, null, 2);
}
