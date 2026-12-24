import { describe, expect, it } from "vitest";
import {
  compileAnimationPack,
  getDefaultAnimationPack,
  normalizeBoneName,
  sampleChannel,
  serializeDefaultAnimationPack,
} from "../../../src/ui/companion/animation.js";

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
});
