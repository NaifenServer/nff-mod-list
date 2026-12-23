export type Vec3 = [number, number, number];

export interface KeyframePoint {
  t: number;
  v: Vec3;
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
}

type BedrockChannel = Record<string, unknown> | unknown[];

interface BedrockBoneDef {
  rotation?: BedrockChannel;
  position?: BedrockChannel;
}

interface BedrockAnimationDef {
  loop?: boolean;
  animation_length?: number;
  bones?: Record<string, BedrockBoneDef>;
}

interface BedrockAnimationPack {
  format_version: string;
  animations: Record<string, BedrockAnimationDef>;
}

const DEFAULT_ANIMATION_PACK: BedrockAnimationPack = {
  format_version: "1.8.0",
  animations: {
    "animation.player.idle": {
      loop: true,
      animation_length: 2.8,
      bones: {
        head: { rotation: { "0.0": [0, -10, 0], "1.4": [3, 12, 0], "2.8": [0, -10, 0] } },
        leftArm: { rotation: { "0.0": [3, 0, 3], "1.4": [-3, 0, 5], "2.8": [3, 0, 3] } },
        rightArm: { rotation: { "0.0": [-3, 0, -3], "1.4": [3, 0, -5], "2.8": [-3, 0, -3] } },
      },
    },
    "animation.player.walk": {
      loop: true,
      animation_length: 0.72,
      bones: {
        root: {
          position: {
            "0.0": [0, 0, 0],
            "0.18": [0, -2.2, 0],
            "0.36": [0, 0, 0],
            "0.54": [0, -2.2, 0],
            "0.72": [0, 0, 0],
          },
        },
        head: { rotation: { "0.0": [0, -5, 0], "0.36": [0, 5, 0], "0.72": [0, -5, 0] } },
        leftArm: { rotation: { "0.0": [32, 0, 0], "0.36": [-32, 0, 0], "0.72": [32, 0, 0] } },
        rightArm: { rotation: { "0.0": [-32, 0, 0], "0.36": [32, 0, 0], "0.72": [-32, 0, 0] } },
        leftLeg: { rotation: { "0.0": [-30, 0, 0], "0.36": [30, 0, 0], "0.72": [-30, 0, 0] } },
        rightLeg: { rotation: { "0.0": [30, 0, 0], "0.36": [-30, 0, 0], "0.72": [30, 0, 0] } },
        leftLegBend: {
          rotation: {
            "0.0": [-4, 0, 0],
            "0.18": [-22, 0, 0],
            "0.36": [-4, 0, 0],
            "0.72": [-4, 0, 0],
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": [-4, 0, 0],
            "0.36": [-4, 0, 0],
            "0.54": [-22, 0, 0],
            "0.72": [-4, 0, 0],
          },
        },
      },
    },
    "animation.player.sit": {
      loop: true,
      animation_length: 2.2,
      bones: {
        root: { position: { "0.0": [0, 21, 0], "2.2": [0, 21, 0] } },
        head: { rotation: { "0.0": [4, -12, 0], "1.1": [4, 14, 0], "2.2": [4, -12, 0] } },
        leftArm: { rotation: { "0.0": [16, 0, 2], "2.2": [16, 0, 2] } },
        rightArm: { rotation: { "0.0": [16, 0, -2], "2.2": [16, 0, -2] } },
        leftLeg: { rotation: { "0.0": [86, 0, 0], "2.2": [86, 0, 0] } },
        rightLeg: { rotation: { "0.0": [86, 0, 0], "2.2": [86, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-70, 0, 0], "1.1": [-86, 0, 0], "2.2": [-70, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-86, 0, 0], "1.1": [-70, 0, 0], "2.2": [-86, 0, 0] } },
      },
    },
    "animation.player.sleep": {
      loop: true,
      animation_length: 3.0,
      bones: {
        root: { position: { "0.0": [0, 21, 0], "3.0": [0, 21, 0] } },
        torso: {
          rotation: { "0.0": [-18, 0, 0], "1.5": [-21, 0, 0], "3.0": [-18, 0, 0] },
          position: { "0.0": [0, 1.5, 0] },
        },
        head: {
          rotation: { "0.0": [-22, 0, 0], "1.5": [-26, 0, 0], "3.0": [-22, 0, 0] },
          position: { "0.0": [0, 2.5, 2.5] },
        },
        leftArm: { rotation: { "0.0": [26, 0, 0] }, position: { "0.0": [0, 1.5, 0] } },
        rightArm: { rotation: { "0.0": [26, 0, 0] }, position: { "0.0": [0, 1.5, 0] } },
        leftLeg: { rotation: { "0.0": [86, 0, 0] } },
        rightLeg: { rotation: { "0.0": [86, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-80, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-80, 0, 0] } },
      },
    },
    "animation.player.wave": {
      loop: true,
      animation_length: 0.9,
      bones: {
        root: {
          rotation: { "0.0": [0, 0, 0] },
          position: { "0.0": [0, 0, 0], "0.45": [0, -1.5, 0], "0.9": [0, 0, 0] },
        },
        head: { rotation: { "0.0": [0, -6, 0], "0.45": [0, 6, 0], "0.9": [0, -6, 0] } },
        rightArm: {
          rotation: { "0.0": [146, 0, -28], "0.45": [146, 0, 6], "0.9": [146, 0, -28] },
        },
        leftArm: { rotation: { "0.0": [6, 0, 4] } },
      },
    },
    "animation.player.sneak": {
      loop: true,
      animation_length: 0.7,
      bones: {
        root: {
          position: {
            "0.0": [0, 0, 0],
            "0.18": [0, 3.8, 0],
            "0.35": [0, 3.8, 0],
            "0.52": [0, 0, 0],
            "0.7": [0, 0, 0],
          },
        },
        torso: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.18": [-26, 0, 0],
            "0.35": [-26, 0, 0],
            "0.52": [0, 0, 0],
            "0.7": [0, 0, 0],
          },
          position: { "0.0": [0, 0, 0], "0.18": [0, 1.5, 0], "0.52": [0, 0, 0] },
        },
        head: {
          position: {
            "0.0": [0, 0, 0],
            "0.18": [0, 2.2, 3.2],
            "0.35": [0, 2.2, 3.2],
            "0.52": [0, 0, 0],
          },
        },
        leftArm: {
          rotation: {
            "0.0": [4, 0, 0],
            "0.18": [24, 0, 0],
            "0.35": [24, 0, 0],
            "0.52": [4, 0, 0],
          },
          position: { "0.0": [0, 0, 0], "0.18": [0, 1.5, 0], "0.52": [0, 0, 0] },
        },
        rightArm: {
          rotation: {
            "0.0": [4, 0, 0],
            "0.18": [24, 0, 0],
            "0.35": [24, 0, 0],
            "0.52": [4, 0, 0],
          },
          position: { "0.0": [0, 0, 0], "0.18": [0, 1.5, 0], "0.52": [0, 0, 0] },
        },
        leftLeg: {
          rotation: { "0.0": [0, 0, 0], "0.18": [42, 0, 0], "0.35": [42, 0, 0], "0.52": [0, 0, 0] },
        },
        rightLeg: {
          rotation: { "0.0": [0, 0, 0], "0.18": [42, 0, 0], "0.35": [42, 0, 0], "0.52": [0, 0, 0] },
        },
        leftLegBend: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.18": [-42, 0, 0],
            "0.35": [-42, 0, 0],
            "0.52": [0, 0, 0],
          },
        },
        rightLegBend: {
          rotation: {
            "0.0": [0, 0, 0],
            "0.18": [-42, 0, 0],
            "0.35": [-42, 0, 0],
            "0.52": [0, 0, 0],
          },
        },
      },
    },
    "animation.player.mount_wall": {
      loop: false,
      animation_length: 0.34,
      bones: {
        leftArm: { rotation: { "0.0": [20, 0, 0], "0.34": [115, 0, 0] } },
        rightArm: { rotation: { "0.0": [20, 0, 0], "0.34": [105, 0, 0] } },
        leftLeg: { rotation: { "0.0": [0, 0, 0], "0.34": [16, 0, 0] } },
        rightLeg: { rotation: { "0.0": [0, 0, 0], "0.34": [-6, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [0, 0, 0], "0.34": [-24, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [0, 0, 0], "0.34": [-16, 0, 0] } },
      },
    },
    "animation.player.climb": {
      loop: true,
      animation_length: 0.64,
      bones: {
        leftArm: { rotation: { "0.0": [146, 0, 0], "0.32": [96, 0, 0], "0.64": [146, 0, 0] } },
        rightArm: { rotation: { "0.0": [96, 0, 0], "0.32": [146, 0, 0], "0.64": [96, 0, 0] } },
        leftLeg: { rotation: { "0.0": [0, 0, 0], "0.32": [46, 0, 0], "0.64": [0, 0, 0] } },
        rightLeg: { rotation: { "0.0": [46, 0, 0], "0.32": [0, 0, 0], "0.64": [46, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-18, 0, 0], "0.32": [-48, 0, 0], "0.64": [-18, 0, 0] } },
        rightLegBend: {
          rotation: { "0.0": [-48, 0, 0], "0.32": [-18, 0, 0], "0.64": [-48, 0, 0] },
        },
      },
    },
    "animation.player.mantle": {
      loop: false,
      animation_length: 0.42,
      bones: {
        torso: { rotation: { "0.0": [-10, 0, 0], "0.2": [-20, 0, 0], "0.42": [0, 0, 0] } },
        leftArm: { rotation: { "0.0": [85, 0, 0], "0.22": [35, 0, 0], "0.42": [6, 0, 0] } },
        rightArm: { rotation: { "0.0": [85, 0, 0], "0.22": [35, 0, 0], "0.42": [6, 0, 0] } },
        leftLeg: { rotation: { "0.0": [18, 0, 0], "0.22": [42, 0, 0], "0.42": [0, 0, 0] } },
        rightLeg: { rotation: { "0.0": [8, 0, 0], "0.22": [18, 0, 0], "0.42": [0, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-24, 0, 0], "0.22": [-46, 0, 0], "0.42": [0, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-14, 0, 0], "0.22": [-20, 0, 0], "0.42": [0, 0, 0] } },
      },
    },
    "animation.player.resist_drag": {
      loop: true,
      animation_length: 0.6,
      bones: {
        root: { position: { "0.0": [0, 6, 0], "0.3": [0, 7.5, 0], "0.6": [0, 6, 0] } },
        torso: {
          rotation: { "0.0": [-24, 0, 0], "0.3": [-28, 0, 0], "0.6": [-24, 0, 0] },
          position: { "0.0": [0, 1.5, 0] },
        },
        head: { rotation: { "0.0": [14, 0, 0] }, position: { "0.0": [0, 2.2, 2.5] } },
        leftArm: {
          rotation: { "0.0": [58, 0, 6], "0.3": [64, 0, 8], "0.6": [58, 0, 6] },
          position: { "0.0": [0, 1.5, 0] },
        },
        rightArm: {
          rotation: { "0.0": [58, 0, -6], "0.3": [64, 0, -8], "0.6": [58, 0, -6] },
          position: { "0.0": [0, 1.5, 0] },
        },
        leftLeg: { rotation: { "0.0": [44, 0, 0] } },
        rightLeg: { rotation: { "0.0": [40, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-48, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-44, 0, 0] } },
      },
    },
    "animation.player.dragged": {
      loop: true,
      animation_length: 0.8,
      bones: {
        leftArm: { rotation: { "0.0": [140, 0, 8], "0.4": [152, 0, 12], "0.8": [140, 0, 8] } },
        rightArm: { rotation: { "0.0": [152, 0, -12], "0.4": [140, 0, -8], "0.8": [152, 0, -12] } },
        leftLeg: { rotation: { "0.0": [-14, 0, 0], "0.4": [14, 0, 0], "0.8": [-14, 0, 0] } },
        rightLeg: { rotation: { "0.0": [14, 0, 0], "0.4": [-14, 0, 0], "0.8": [14, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-18, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-18, 0, 0] } },
      },
    },
    "animation.player.fall": {
      loop: true,
      animation_length: 0.48,
      bones: {
        torso: { rotation: { "0.0": [8, 0, 0] } },
        leftArm: { rotation: { "0.0": [126, 0, 14], "0.24": [148, 0, 18], "0.48": [126, 0, 14] } },
        rightArm: {
          rotation: { "0.0": [148, 0, -18], "0.24": [126, 0, -14], "0.48": [148, 0, -18] },
        },
        leftLeg: { rotation: { "0.0": [32, 0, 0], "0.24": [-8, 0, 0], "0.48": [32, 0, 0] } },
        rightLeg: { rotation: { "0.0": [-8, 0, 0], "0.24": [32, 0, 0], "0.48": [-8, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-28, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-28, 0, 0] } },
      },
    },
    "animation.player.land": {
      loop: false,
      animation_length: 0.28,
      bones: {
        root: { position: { "0.0": [0, 4.5, 0], "0.28": [0, 0, 0] } },
        torso: { rotation: { "0.0": [-14, 0, 0], "0.28": [0, 0, 0] } },
        leftArm: { rotation: { "0.0": [22, 0, 6], "0.28": [0, 0, 0] } },
        rightArm: { rotation: { "0.0": [22, 0, -6], "0.28": [0, 0, 0] } },
        leftLeg: { rotation: { "0.0": [32, 0, 0], "0.28": [0, 0, 0] } },
        rightLeg: { rotation: { "0.0": [32, 0, 0], "0.28": [0, 0, 0] } },
        leftLegBend: { rotation: { "0.0": [-32, 0, 0], "0.28": [0, 0, 0] } },
        rightLegBend: { rotation: { "0.0": [-32, 0, 0], "0.28": [0, 0, 0] } },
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
    return [
      {
        t: 0,
        v: [Number(channel[0]) || 0, Number(channel[1]) || 0, Number(channel[2]) || 0],
      },
    ];
  }
  if (typeof channel === "object") {
    const pts: KeyframePoint[] = [];
    for (const [k, raw] of Object.entries(channel)) {
      const t = Number(k);
      if (!Number.isFinite(t)) continue;
      let vec: unknown = null;
      if (Array.isArray(raw)) {
        vec = raw;
      } else if (raw && typeof raw === "object") {
        const kf = raw as BedrockKeyframeObject;
        if (Array.isArray(kf.vector)) vec = kf.vector;
        else if (Array.isArray(kf.post)) vec = kf.post;
      }
      if (Array.isArray(vec) && vec.length >= 3) {
        pts.push({
          t,
          v: [Number(vec[0]) || 0, Number(vec[1]) || 0, Number(vec[2]) || 0],
        });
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
    let maxT = (Number(em.endTick) || 20) / 20;

    for (const move of em.moves) {
      if (!move || typeof move !== "object") continue;
      const t = (Number(move.tick) || 0) / 20;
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
          entry.rotation.push({
            t,
            v: [
              (Number(part.pitch) || 0) * degScale,
              (Number(part.yaw) || 0) * degScale,
              (Number(part.roll) || 0) * degScale,
            ],
          });
        }
        if ("x" in part || "y" in part || "z" in part) {
          entry.position.push({
            t,
            v: [Number(part.x) || 0, Number(part.y) || 0, Number(part.z) || 0],
          });
        }
        if ("bend" in part && (bone === "leftLeg" || bone === "rightLeg")) {
          const bendBone: CanonicalBoneName = bone === "leftLeg" ? "leftLegBend" : "rightLegBend";
          if (!bones[bendBone]) bones[bendBone] = { rotation: [], position: [] };
          bones[bendBone]?.rotation.push({
            t,
            v: [-(Number(part.bend) || 0) * degScale, 0, 0],
          });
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

  for (const [rawName, defRaw] of Object.entries(source)) {
    if (!defRaw || typeof defRaw !== "object") continue;
    const def = defRaw as BedrockAnimationDef;
    if (!def.bones || typeof def.bones !== "object") continue;
    const bones: Partial<Record<CanonicalBoneName, CompiledBoneTrack>> = {};
    let maxT = Number(def.animation_length) || 0;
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
      loop: def.loop !== false,
      length: Math.max(0.1, maxT || 1.0),
      bones,
    };
    compiled[rawName] = clip;
    if (shortKey && !compiled[shortKey]) {
      compiled[shortKey] = clip;
    }
  }

  return compiled;
}

export function sampleChannel(track: KeyframePoint[] | null | undefined, t: number): Vec3 | null {
  if (!track?.length) return null;
  if (track.length === 1 || t <= track[0].t) return track[0].v;
  const last = track[track.length - 1];
  if (t >= last.t) return last.v;
  for (let i = 0; i < track.length - 1; i++) {
    const a = track[i];
    const b = track[i + 1];
    if (t >= a.t && t <= b.t) {
      const u = (t - a.t) / Math.max(0.0001, b.t - a.t);
      const e = 0.5 - 0.5 * Math.cos(u * Math.PI);
      return [
        a.v[0] + (b.v[0] - a.v[0]) * e,
        a.v[1] + (b.v[1] - a.v[1]) * e,
        a.v[2] + (b.v[2] - a.v[2]) * e,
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

export function serializeDefaultAnimationPack(): string {
  return JSON.stringify(DEFAULT_ANIMATION_PACK, null, 2);
}
