import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CompanionSkinPresetSchema } from "../../../src/domain/userSettings.js";
import { parseUploadedSkinFile } from "../../../src/ui/companion/skin/canvas.js";
import {
  detectSkinArmModelFromRgba,
  fixOpaqueSkinRgba,
  isPngSignature,
  isValidSkinDimensions,
  MAX_SKIN_FILE_BYTES,
  parsePngDimensions,
} from "../../../src/ui/companion/skin/png.js";
import { BUILTIN_SKIN_PRESETS } from "../../../src/ui/companion/skin/presets.js";
import {
  COMPANION_SKIN_STORAGE_KEY,
  clearStoredCompanionSkin,
  MAX_SKIN_DATA_URL_CHARS,
  readStoredCompanionSkin,
  saveStoredCompanionSkin,
} from "../../../src/ui/companion/skin/storage.js";

function makePngHeader(width: number, height: number): Uint8Array {
  const bytes = new Uint8Array(24);
  bytes.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a], 0);
  // IHDR chunk marker
  bytes.set([0x49, 0x48, 0x44, 0x52], 12);
  const view = new DataView(bytes.buffer);
  view.setUint32(16, width, false);
  view.setUint32(20, height, false);
  return bytes;
}

describe("companion skin header validation", () => {
  it("validates PNG signature bytes", () => {
    expect(isPngSignature(makePngHeader(64, 64))).toBe(true);
    expect(isPngSignature(new Uint8Array([0xff, 0xd8, 0xff, 0xe0]))).toBe(false);
    expect(isPngSignature(new Uint8Array([0x89, 0x50]))).toBe(false);
  });

  it("parses PNG IHDR dimensions", () => {
    expect(parsePngDimensions(makePngHeader(64, 64))).toEqual({ width: 64, height: 64 });
    expect(parsePngDimensions(makePngHeader(64, 32))).toEqual({ width: 64, height: 32 });
    expect(parsePngDimensions(makePngHeader(128, 128))).toEqual({ width: 128, height: 128 });
    expect(parsePngDimensions(new Uint8Array(24))).toBeNull();
    expect(parsePngDimensions(makePngHeader(0, 64))).toBeNull();
  });

  it("accepts legacy 64x32 and modern 64x64/128x128 skins only", () => {
    expect(isValidSkinDimensions(64, 64)).toBe(true);
    expect(isValidSkinDimensions(64, 32)).toBe(true);
    expect(isValidSkinDimensions(128, 128)).toBe(true);
    expect(isValidSkinDimensions(32, 32)).toBe(false);
    expect(isValidSkinDimensions(100, 100)).toBe(false);
    expect(isValidSkinDimensions(128, 64)).toBe(false);
    expect(isValidSkinDimensions(192, 192)).toBe(false);
    expect(isValidSkinDimensions(256, 256)).toBe(false);
    expect(isValidSkinDimensions(8192, 8192)).toBe(false);
  });
});

function makeSkinRgba(fill: [number, number, number, number]): Uint8ClampedArray {
  const data = new Uint8ClampedArray(64 * 64 * 4);
  for (let i = 0; i < data.length; i += 4) {
    data[i] = fill[0];
    data[i + 1] = fill[1];
    data[i + 2] = fill[2];
    data[i + 3] = fill[3];
  }
  return data;
}

function fillRegion(
  data: Uint8ClampedArray,
  x: number,
  y: number,
  w: number,
  h: number,
  color: [number, number, number, number],
  width = 64,
): void {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const idx = (py * width + px) * 4;
      data[idx] = color[0];
      data[idx + 1] = color[1];
      data[idx + 2] = color[2];
      data[idx + 3] = color[3];
    }
  }
}

describe("companion skin Steve/Alex arm detection", () => {
  it("detects opaque 64x64 colored arm regions as classic (Steve)", () => {
    const data = makeSkinRgba([80, 120, 200, 255]);
    expect(detectSkinArmModelFromRgba(data, 64, 64)).toBe("classic");
  });

  it("detects transparent unused slim arm pixels as slim (Alex)", () => {
    const data = makeSkinRgba([80, 120, 200, 255]);
    fillRegion(data, 54, 20, 2, 12, [0, 0, 0, 0]);
    expect(detectSkinArmModelFromRgba(data, 64, 64)).toBe("slim");
  });

  it("keeps a classic skin classic with a single transparent pixel in a slim region", () => {
    const data = makeSkinRgba([80, 120, 200, 255]);
    data[(20 * 64 + 54) * 4 + 3] = 0;
    expect(detectSkinArmModelFromRgba(data, 64, 64)).toBe("classic");
  });

  it("detects solid black and solid white matte unused regions as slim (Alex)", () => {
    const unused: Array<[number, number, number, number]> = [
      [50, 16, 2, 4],
      [54, 20, 2, 12],
      [42, 48, 2, 4],
      [46, 52, 2, 12],
      [50, 32, 2, 4],
      [54, 36, 2, 12],
      [58, 48, 2, 4],
      [62, 52, 2, 12],
    ];

    const blackMatte = makeSkinRgba([80, 120, 200, 255]);
    for (const [x, y, w, h] of unused) fillRegion(blackMatte, x, y, w, h, [0, 0, 0, 255]);
    expect(detectSkinArmModelFromRgba(blackMatte, 64, 64)).toBe("slim");

    const whiteMatte = makeSkinRgba([80, 120, 200, 255]);
    for (const [x, y, w, h] of unused) fillRegion(whiteMatte, x, y, w, h, [255, 255, 255, 255]);
    expect(detectSkinArmModelFromRgba(whiteMatte, 64, 64)).toBe("slim");
  });

  it("treats legacy 64x32 skins as classic (Steve)", () => {
    const data = new Uint8ClampedArray(64 * 32 * 4);
    expect(detectSkinArmModelFromRgba(data, 64, 32)).toBe("classic");
  });

  it("detects 128x128 HD classic and slim skins", () => {
    const hdClassic = new Uint8ClampedArray(128 * 128 * 4);
    for (let i = 0; i < hdClassic.length; i += 4) {
      hdClassic[i] = 80;
      hdClassic[i + 1] = 120;
      hdClassic[i + 2] = 200;
      hdClassic[i + 3] = 255;
    }
    expect(detectSkinArmModelFromRgba(hdClassic, 128, 128)).toBe("classic");

    const hdSlim = new Uint8ClampedArray(hdClassic);
    // Fully transparent scaled unused arm region [54*2, 20*2, 2*2, 12*2]
    fillRegion(hdSlim, 54 * 2, 20 * 2, 2 * 2, 12 * 2, [0, 0, 0, 0], 128);
    expect(detectSkinArmModelFromRgba(hdSlim, 128, 128)).toBe("slim");
  });
});

describe("companion opaque skin overlay cleanup", () => {
  it("leaves skins with any transparent pixel untouched", () => {
    const data = makeSkinRgba([20, 40, 60, 255]);
    data[3] = 0; // single transparent pixel
    const changed = fixOpaqueSkinRgba(data, 64, 64);
    expect(changed).toBe(false);
    // Hat overlay pixel (32,0) stays opaque
    expect(data[32 * 4 + 3]).toBe(255);
  });

  it("clears all 6 overlay regions on fully opaque 64x64 skins while keeping base", () => {
    const data = makeSkinRgba([20, 40, 60, 255]);
    const changed = fixOpaqueSkinRgba(data, 64, 64);
    expect(changed).toBe(true);

    // Base head (8,8), torso (20,20), right leg (4,20) remain opaque
    expect(data[(8 * 64 + 8) * 4 + 3]).toBe(255);
    expect(data[(20 * 64 + 20) * 4 + 3]).toBe(255);
    expect(data[(20 * 64 + 4) * 4 + 3]).toBe(255);

    // All 6 overlay regions cleared to alpha=0
    expect(data[(8 * 64 + 40) * 4 + 3]).toBe(0); // head hat
    expect(data[(36 * 64 + 20) * 4 + 3]).toBe(0); // body jacket
    expect(data[(36 * 64 + 44) * 4 + 3]).toBe(0); // right sleeve
    expect(data[(52 * 64 + 52) * 4 + 3]).toBe(0); // left sleeve
    expect(data[(36 * 64 + 4) * 4 + 3]).toBe(0); // right pants
    expect(data[(52 * 64 + 4) * 4 + 3]).toBe(0); // left pants
  });
});

describe("companion skin upload parsing", () => {
  it("rejects files larger than the size limit", async () => {
    const file = new File([new Uint8Array(MAX_SKIN_FILE_BYTES + 1)], "huge.png", {
      type: "image/png",
    });
    await expect(parseUploadedSkinFile(file)).resolves.toEqual({ ok: false, reason: "too-large" });
  });

  it("rejects non-PNG files", async () => {
    const file = new File([new Uint8Array([0xff, 0xd8, 0xff, 0xe0])], "photo.jpg", {
      type: "image/jpeg",
    });
    await expect(parseUploadedSkinFile(file)).resolves.toEqual({ ok: false, reason: "not-png" });
  });

  it("rejects valid PNG headers with unsupported dimensions", async () => {
    const file = new File([new Uint8Array(makePngHeader(32, 32))], "small.png", {
      type: "image/png",
    });
    await expect(parseUploadedSkinFile(file)).resolves.toEqual({
      ok: false,
      reason: "invalid-dimensions",
      width: 32,
      height: 32,
    });
  });

  it("returns decode-failed when the image cannot be decoded", async () => {
    const file = new File([new Uint8Array(makePngHeader(64, 64))], "broken.png", {
      type: "image/png",
    });
    await expect(parseUploadedSkinFile(file)).resolves.toEqual({
      ok: false,
      reason: "decode-failed",
    });
  });
});

function createStubbedStorage(initial?: Record<string, string>) {
  const store = new Map(Object.entries(initial ?? {}));
  const localStorage = {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
    removeItem: (key: string) => {
      store.delete(key);
    },
  };
  vi.stubGlobal("window", { localStorage });
  return { store, localStorage };
}

describe("companion skin localStorage persistence", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("rejects stored non-data-URL values", () => {
    const { store } = createStubbedStorage({
      [COMPANION_SKIN_STORAGE_KEY]: "https://example.com/skin.png",
    });
    expect(readStoredCompanionSkin()).toBeNull();
    store.set(COMPANION_SKIN_STORAGE_KEY, "data:image/jpeg;base64,AAAA");
    expect(readStoredCompanionSkin()).toBeNull();
  });

  it("rejects stored and saved values above the size limit", () => {
    const tooLong = `data:image/png;base64,${"A".repeat(MAX_SKIN_DATA_URL_CHARS)}`;
    expect(tooLong.length).toBeGreaterThan(MAX_SKIN_DATA_URL_CHARS);
    const { store } = createStubbedStorage({ [COMPANION_SKIN_STORAGE_KEY]: tooLong });
    expect(readStoredCompanionSkin()).toBeNull();
    expect(saveStoredCompanionSkin(tooLong)).toBe(false);
    expect(store.get(COMPANION_SKIN_STORAGE_KEY)).toBe(tooLong);
  });

  it("saves, reads, and clears a valid data URL", () => {
    const dataUrl = "data:image/png;base64,AAAA";
    const { store } = createStubbedStorage();
    expect(saveStoredCompanionSkin(dataUrl)).toBe(true);
    expect(store.get(COMPANION_SKIN_STORAGE_KEY)).toBe(dataUrl);
    expect(readStoredCompanionSkin()).toBe(dataUrl);
    clearStoredCompanionSkin();
    expect(store.has(COMPANION_SKIN_STORAGE_KEY)).toBe(false);
    expect(readStoredCompanionSkin()).toBeNull();
  });

  it("returns false when localStorage setItem throws", () => {
    vi.stubGlobal("window", {
      localStorage: {
        getItem: () => null,
        setItem: () => {
          throw new Error("quota exceeded");
        },
        removeItem: () => {},
      },
    });
    expect(saveStoredCompanionSkin("data:image/png;base64,AAAA")).toBe(false);
  });
});

describe("built-in companion skin presets", () => {
  it("registers metadata and arm models for all schema presets", () => {
    expect(Object.keys(BUILTIN_SKIN_PRESETS).sort()).toEqual(
      [...CompanionSkinPresetSchema.options].sort(),
    );
    expect(BUILTIN_SKIN_PRESETS.naifen.armModel).toBe("classic");
    expect(BUILTIN_SKIN_PRESETS.steve.armModel).toBe("classic");
    expect(BUILTIN_SKIN_PRESETS.alex.armModel).toBe("slim");

    for (const preset of CompanionSkinPresetSchema.options) {
      expect(BUILTIN_SKIN_PRESETS[preset].url.length).toBeGreaterThan(0);
    }
  });

  it("ships valid 64x64 PNG files for every built-in skin", () => {
    for (const preset of CompanionSkinPresetSchema.options) {
      const filePath = resolve(process.cwd(), "src/ui/companion/skin/assets", `${preset}.png`);
      const bytes = new Uint8Array(readFileSync(filePath));
      expect(isPngSignature(bytes), `${preset}.png signature`).toBe(true);
      expect(parsePngDimensions(bytes), `${preset}.png dimensions`).toEqual({
        width: 64,
        height: 64,
      });
    }
  });
});
