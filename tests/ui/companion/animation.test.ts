import { describe, expect, it } from "vitest";
import {
  compileAnimationPack,
  filterPlayableAnimations,
  getDefaultAnimationPack,
  MAX_ANIMATION_CLIPS,
  MAX_KEYFRAMES_PER_TRACK,
  normalizeBoneName,
  parseKeyframeChannel,
  sampleChannel,
  serializeDefaultAnimationPack,
} from "../../../src/ui/companion/animation/compiler.js";

describe("companion animation compiler", () => {
  it("compiles all default clips with full, short, and hyphenated keys", () => {
    const pack = getDefaultAnimationPack();
    const expected = [
      "idle",
      "stand",
      "walk",
      "sit",
      "sit_1",
      "sit_2",
      "nod",
      "crouch",
      "jump",
      "wave",
      "greet",
      "doze",
      "sneak",
      "t_bag",
      "shush",
      "snooze_1",
      "snooze_2",
      "sleep",
      "crawl",
      "mine",
      "craft",
      "chest",
      "mount_wall",
      "climb",
      "mantle",
      "edge_grab",
      "climb_down",
      "resist_drag",
      "dragged",
      "fall",
      "land",
    ];
    for (const key of expected) {
      expect(pack[key]).toBeDefined();
      expect(pack[`animation.player.${key}`]).toBe(pack[key]);
    }
    expect(pack["t-bag"]).toBe(pack.t_bag);
    expect(pack["edge-grab"]).toBe(pack.edge_grab);
    expect(pack.edge_grab.bones.rightArm?.rotation?.[0]?.v[0]).toBeGreaterThan(150);
    expect(pack["climb-down"]).toBe(pack.climb_down);
    expect(pack.climb_down.loop).toBe(false);
    expect(pack.climb_down.bones.rightArm?.rotation?.[0]?.v[0]).toBeLessThan(80);
    const climbDownEnd = pack.climb_down.bones.rightArm?.rotation?.at(-1)?.v[0] ?? 0;
    expect(climbDownEnd).toBeGreaterThan(140);
    expect(pack.climb_down.bones.head?.rotation?.[0]?.v[0]).toBeLessThan(-15);
    expect(pack.jump.loop).toBe(false);
    expect(pack.chest.loop).toBe(false);
    expect(pack.sleep.bones.root?.rotation?.[0]?.v[0]).toBeCloseTo(84);
    expect(pack.sneak.bones.leftLeg?.rotation?.length).toBeGreaterThanOrEqual(2);
    expect(pack.sneak.bones.torso?.rotation?.[0]?.v[0]).toBeLessThan(0);
    expect(JSON.parse(serializeDefaultAnimationPack()).format_version).toBe("1.8.0");
  });

  it("normalizes bone aliases", () => {
    expect(normalizeBoneName("left_arm")).toBe("leftArm");
    expect(normalizeBoneName("rArm")).toBe("rightArm");
    expect(normalizeBoneName("body")).toBe("torso");
    expect(normalizeBoneName("left_shin")).toBe("leftLegBend");
    expect(normalizeBoneName("waist")).toBe("root");
    expect(normalizeBoneName("unknown_bone")).toBeNull();
  });

  it("parses Bedrock array, vector, and post keyframes", () => {
    const pack = compileAnimationPack({
      animations: {
        "animation.custom.test": {
          loop: false,
          bones: {
            head: {
              rotation: [10, 20, 30],
            },
            left_arm: {
              rotation: {
                "0.0": { vector: [0, 0, 0] },
                "1.0": { post: [90, 0, 0] },
              },
            },
          },
        },
      },
    });
    const clip = pack.test;
    expect(clip).toBeDefined();
    expect(clip.loop).toBe(false);
    expect(clip.length).toBe(1.0);
    expect(clip.bones.head?.rotation).toEqual([{ t: 0, v: [10, 20, 30] }]);
    expect(clip.bones.leftArm?.rotation).toEqual([
      { t: 0, v: [0, 0, 0] },
      { t: 1, v: [90, 0, 0] },
    ]);
  });

  it("parses Emotecraft JSON format with tick conversion, radians, and leg bend", () => {
    const pack = compileAnimationPack({
      name: "Hop Emote",
      emote: {
        degrees: false,
        isLoop: true,
        endTick: 40,
        moves: [
          {
            tick: 10,
            leftLeg: { pitch: Math.PI / 2, bend: Math.PI / 4 },
            torso: { x: 1, y: 2, z: 3 },
          },
        ],
      },
    });
    const clip = pack.hop_emote;
    expect(clip).toBeDefined();
    expect(clip.loop).toBe(true);
    expect(clip.length).toBeCloseTo(2.0);
    expect(clip.bones.leftLeg?.rotation?.[0]?.t).toBeCloseTo(0.5);
    expect(clip.bones.leftLeg?.rotation?.[0]?.v[0]).toBeCloseTo(90);
    expect(clip.bones.leftLegBend?.rotation?.[0]?.v[0]).toBeCloseTo(-45);
    expect(clip.bones.torso?.position?.[0]?.v).toEqual([1, 2, 3]);
  });

  it("samples keyframes with clamping and smooth easing", () => {
    const track = [
      { t: 0, v: [0, 0, 0] as [number, number, number] },
      { t: 1, v: [10, 20, 30] as [number, number, number] },
    ];
    expect(sampleChannel(track, -1)).toEqual([0, 0, 0]);
    expect(sampleChannel(track, 2)).toEqual([10, 20, 30]);
    const mid = sampleChannel(track, 0.5);
    expect(mid?.[0]).toBeCloseTo(5);
    expect(mid?.[1]).toBeCloseTo(10);
    expect(mid?.[2]).toBeCloseTo(15);
    expect(sampleChannel(null, 0.5)).toBeNull();
  });

  it("supports linear lerp_mode segments and correct arm rotateZ abduction signs", () => {
    const linearTrack = [
      { t: 0, v: [0, 0, 0] as [number, number, number], lerpMode: "linear" as const },
      { t: 1, v: [100, 0, 0] as [number, number, number] },
    ];
    expect(sampleChannel(linearTrack, 0.25)?.[0]).toBeCloseTo(25);

    const smoothTrack = [
      { t: 0, v: [0, 0, 0] as [number, number, number] },
      { t: 1, v: [100, 0, 0] as [number, number, number] },
    ];
    expect(sampleChannel(smoothTrack, 0.25)?.[0]).toBeLessThan(20);

    const pack = getDefaultAnimationPack();
    expect(pack.idle.bones.leftArm?.rotation?.[0]?.v[2]).toBeLessThan(0);
    expect(pack.idle.bones.rightArm?.rotation?.[0]?.v[2]).toBeGreaterThan(0);
    expect(pack.sit_1.bones.leftArm?.rotation?.[0]?.v[2]).toBeGreaterThan(0);
    expect(pack.sit_1.bones.rightArm?.rotation?.[0]?.v[2]).toBeLessThan(0);
    expect(pack.crawl.bones.root?.rotation?.[0]?.v[2]).toBe(0);
  });

  it("defaults omitted Bedrock loop to false and treats hold_on_last_frame as non-looping", () => {
    const pack = compileAnimationPack({
      animations: {
        "animation.player.omitted": { bones: { head: { rotation: [0, 0, 0] } } },
        "animation.player.hold": {
          loop: "hold_on_last_frame",
          bones: { head: { rotation: [0, 0, 0] } },
        },
      },
    });
    expect(pack.omitted.loop).toBe(false);
    expect(pack["animation.player.omitted"].loop).toBe(false);
    expect(pack.hold.loop).toBe(false);
    expect(pack["animation.player.hold"].loop).toBe(false);
  });

  it("uses Bedrock pre values for incoming segments and post values at the keyframe", () => {
    const pack = compileAnimationPack({
      animations: {
        "animation.player.turn": {
          loop: false,
          bones: {
            head: {
              rotation: {
                "0.0": [0, 0, 0],
                "1.0": { pre: [100, 0, 0], post: [50, 0, 0] },
                "2.0": [70, 0, 0],
              },
            },
          },
        },
      },
    });
    const track = pack.turn.bones.head?.rotation;
    expect(track?.[1]?.pre).toEqual([100, 0, 0]);
    expect(track?.[1]?.v).toEqual([50, 0, 0]);
    expect(sampleChannel(track, 0.5)?.[0]).toBeCloseTo(50);
    expect(sampleChannel(track, 1)?.[0]).toBe(50);
    expect(sampleChannel(track, 1.5)?.[0]).toBeCloseTo(60);
    expect(sampleChannel(track, 2)?.[0]).toBe(70);
    expect(sampleChannel(track, 3)?.[0]).toBe(70);
  });

  it("coerces non-finite Bedrock and Emotecraft numbers to finite values", () => {
    const bedrock = compileAnimationPack(
      JSON.parse(`{
        "animations": {
          "animation.player.weird": {
            "animation_length": 1e309,
            "bones": {
              "head": {
                "rotation": {
                  "0.0": [1e309, -1e309, 0],
                  "1.0": { "pre": [1e309, 1, 2], "post": [1, 2, 1e309] }
                },
                "position": [1e309, 0, 0]
              }
            }
          }
        }
      }`),
    );
    const emote = compileAnimationPack(
      JSON.parse(`{
        "name": "Weird Emote",
        "emote": {
          "degrees": true,
          "endTick": 1e309,
          "moves": [{
            "tick": 1e309,
            "head": {
              "pitch": 1e309,
              "yaw": -1e309,
              "roll": 0,
              "x": 1e309,
              "y": 2,
              "z": 1e309
            },
            "leftLeg": { "bend": 1e309 }
          }]
        }
      }`),
    );
    expect(bedrock.weird.bones.head?.rotation?.[0]?.v).toEqual([0, 0, 0]);
    expect(bedrock.weird.bones.head?.position?.[0]?.v).toEqual([0, 0, 0]);
    expect(emote.weird_emote.bones.head?.rotation?.[0]?.v).toEqual([0, 0, 0]);
    expect(emote.weird_emote.bones.head?.position?.[0]?.v).toEqual([0, 2, 0]);

    for (const pack of [bedrock, emote]) {
      const clips = Object.values(pack);
      expect(clips.length).toBeGreaterThan(0);
      for (const clip of clips) {
        expect(Number.isFinite(clip.length)).toBe(true);
        for (const bone of Object.values(clip.bones)) {
          if (!bone) continue;
          for (const track of [bone.rotation, bone.position]) {
            for (const pt of track ?? []) {
              expect(Number.isFinite(pt.t)).toBe(true);
              for (const value of [...pt.v, ...(pt.pre ?? [])]) {
                expect(Number.isFinite(value)).toBe(true);
              }
            }
            for (const time of [0, 0.5, 1, 2]) {
              const sampled = sampleChannel(track, time, clip.loop);
              if (!sampled) continue;
              for (const value of sampled) {
                expect(Number.isFinite(value)).toBe(true);
              }
            }
          }
        }
      }
    }
  });

  it("filters uploaded animations to keys recognized by the default pack", () => {
    const arbitrary = compileAnimationPack({
      name: "Arbitrary Emote",
      emote: {
        isLoop: false,
        endTick: 20,
        moves: [{ tick: 0, head: { pitch: 10 } }],
      },
    });
    expect(Object.keys(arbitrary)).toEqual(["arbitrary_emote"]);
    expect(filterPlayableAnimations(arbitrary)).toEqual({});

    const mixed = compileAnimationPack({
      animations: {
        "animation.player.idle": {
          loop: true,
          bones: { head: { rotation: [0, 0, 0] } },
        },
        "animation.player.some_custom": {
          loop: false,
          bones: { head: { rotation: [0, 0, 0] } },
        },
      },
    });
    const filtered = filterPlayableAnimations(mixed);
    expect(filtered.idle).toBe(mixed.idle);
    expect(filtered["animation.player.idle"]).toBe(mixed["animation.player.idle"]);
    expect(filtered.some_custom).toBeUndefined();
    expect(filtered["animation.player.some_custom"]).toBeUndefined();
  });

  it("caps compiled clips, keyframe tracks, and Emotecraft moves", () => {
    const animations: Record<string, unknown> = {};
    for (let i = 0; i < MAX_ANIMATION_CLIPS + 40; i++) {
      animations[`animation.player.extra_${i}`] = {
        loop: false,
        bones: { head: { rotation: [0, 0, 0] } },
      };
    }
    const clipPack = compileAnimationPack({ animations });
    expect(new Set(Object.values(clipPack)).size).toBe(MAX_ANIMATION_CLIPS);

    const rotation: Record<string, number[]> = {};
    for (let i = 0; i < MAX_KEYFRAMES_PER_TRACK + 100; i++) {
      rotation[String(i)] = [i, 0, 0];
    }
    const track = parseKeyframeChannel(rotation);
    expect(track).toHaveLength(MAX_KEYFRAMES_PER_TRACK);
    const bigPack = compileAnimationPack({
      animations: {
        "animation.player.big": { bones: { head: { rotation } } },
      },
    });
    expect(bigPack.big.bones.head?.rotation).toHaveLength(MAX_KEYFRAMES_PER_TRACK);

    const moves = Array.from({ length: MAX_KEYFRAMES_PER_TRACK + 100 }, (_, i) => ({
      tick: i,
      head: { pitch: i },
    }));
    const emotePack = compileAnimationPack({
      name: "Big Emote",
      emote: { isLoop: false, endTick: 1000, moves },
    });
    expect(emotePack.big_emote.bones.head?.rotation).toHaveLength(MAX_KEYFRAMES_PER_TRACK);
  });
});
