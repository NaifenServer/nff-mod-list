import {
  type BedrockAnimationDef,
  type BedrockKeyframeObject,
  DEFAULT_ANIMATION_PACK,
  type KeyframeLerpMode,
  type Vec3,
} from "./animationData.js";

interface KeyframePoint {
  t: number;
  v: Vec3;
  pre?: Vec3;
  lerpMode?: KeyframeLerpMode;
}

type CanonicalBoneName =
  | "root"
  | "head"
  | "torso"
  | "leftArm"
  | "rightArm"
  | "leftLeg"
  | "rightLeg"
  | "leftLegBend"
  | "rightLegBend";

interface CompiledBoneTrack {
  rotation: KeyframePoint[] | null;
  position: KeyframePoint[] | null;
}

interface CompiledAnimationClip {
  name: string;
  shortKey?: string;
  loop: boolean;
  length: number;
  bones: Partial<Record<CanonicalBoneName, CompiledBoneTrack>>;
}

export type AnimationPackMap = Record<string, CompiledAnimationClip>;

export const MAX_ANIMATION_FILE_BYTES = 1024 * 1024;
export const MAX_ANIMATION_CLIPS = 256;
export const MAX_KEYFRAMES_PER_TRACK = 512;

function finiteNumber(value: unknown): number {
  const n = typeof value === "number" ? value : Number(value);
  return Number.isFinite(n) ? n : 0;
}

function parseVec3(raw: unknown): Vec3 | null {
  if (!Array.isArray(raw) || raw.length < 3) return null;
  return [finiteNumber(raw[0]), finiteNumber(raw[1]), finiteNumber(raw[2])];
}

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
