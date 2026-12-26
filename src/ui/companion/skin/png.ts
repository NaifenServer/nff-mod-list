export const MAX_SKIN_FILE_BYTES = 1024 * 1024;

const PNG_SIGNATURE = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a] as const;

export function isPngSignature(bytes: Uint8Array): boolean {
  if (bytes.length < PNG_SIGNATURE.length) return false;
  for (let i = 0; i < PNG_SIGNATURE.length; i++) {
    if (bytes[i] !== PNG_SIGNATURE[i]) return false;
  }
  return true;
}

export function parsePngDimensions(bytes: Uint8Array): { width: number; height: number } | null {
  if (!isPngSignature(bytes) || bytes.length < 24) return null;
  // IHDR chunk type bytes at 12..15 must be "IHDR" (0x49 0x48 0x44 0x52)
  if (bytes[12] !== 0x49 || bytes[13] !== 0x48 || bytes[14] !== 0x44 || bytes[15] !== 0x52) {
    return null;
  }
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const width = view.getUint32(16, false);
  const height = view.getUint32(20, false);
  if (width === 0 || height === 0) return null;
  return { width, height };
}

export function isValidSkinDimensions(width: number, height: number): boolean {
  const validLegacy = width === 64 && height === 32;
  const validModern = (width === 64 || width === 128) && width === height;
  return validLegacy || validModern;
}

export type DetectedArmModel = "classic" | "slim";

type RectTuple = [x: number, y: number, w: number, h: number];

const SLIM_UNUSED_BASE_REGIONS: ReadonlyArray<RectTuple> = [
  [50, 16, 2, 4],
  [54, 20, 2, 12],
  [42, 48, 2, 4],
  [46, 52, 2, 12],
];

const SLIM_UNUSED_OVERLAY_REGIONS: ReadonlyArray<RectTuple> = [
  [50, 32, 2, 4],
  [54, 36, 2, 12],
  [58, 48, 2, 4],
  [62, 52, 2, 12],
];

const MODERN_OVERLAY_REGIONS: ReadonlyArray<RectTuple> = [
  [32, 0, 32, 16], // head hat
  [16, 32, 24, 16], // body jacket
  [40, 32, 16, 16], // right sleeve
  [48, 48, 16, 16], // left sleeve
  [0, 32, 16, 16], // right pants
  [0, 48, 16, 16], // left pants
];

const LEGACY_OVERLAY_REGIONS: ReadonlyArray<RectTuple> = [[32, 0, 32, 16]];

function isRegionTransparent(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  w: number,
  h: number,
): boolean {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const idx = (py * width + px) * 4;
      if (data[idx + 3] !== 0) return false;
    }
  }
  return true;
}

function isRegionSolidColor(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  g: number,
  b: number,
  a: number,
): boolean {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const idx = (py * width + px) * 4;
      if (data[idx] !== r || data[idx + 1] !== g || data[idx + 2] !== b || data[idx + 3] !== a) {
        return false;
      }
    }
  }
  return true;
}

function clearRegionRgba(
  data: Uint8ClampedArray,
  width: number,
  x: number,
  y: number,
  w: number,
  h: number,
): void {
  for (let py = y; py < y + h; py++) {
    for (let px = x; px < x + w; px++) {
      const idx = (py * width + px) * 4;
      data[idx] = 0;
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 0;
    }
  }
}

export function fixOpaqueSkinRgba(data: Uint8ClampedArray, width: number, height: number): boolean {
  const isLegacy = width === 64 && height === 32;
  const isModernSquare = width === height && width >= 64 && width % 64 === 0;
  if (!isLegacy && !isModernSquare) return false;
  if (data.length < width * height * 4) return false;

  const pixelCount = width * height;
  for (let i = 0; i < pixelCount; i++) {
    if (data[i * 4 + 3] !== 255) {
      return false;
    }
  }

  const s = width / 64;
  const regions = isLegacy ? LEGACY_OVERLAY_REGIONS : MODERN_OVERLAY_REGIONS;
  for (const [x, y, w, h] of regions) {
    clearRegionRgba(data, width, x * s, y * s, w * s, h * s);
  }
  return true;
}

export function detectSkinArmModelFromRgba(
  data: Uint8ClampedArray,
  width: number,
  height: number,
): DetectedArmModel {
  if (width !== height || width < 64 || width % 64 !== 0) return "classic";
  if (data.length < width * height * 4) return "classic";

  const s = width / 64;

  for (const [x, y, w, h] of SLIM_UNUSED_BASE_REGIONS) {
    if (isRegionTransparent(data, width, x * s, y * s, w * s, h * s)) {
      return "slim";
    }
  }

  const allRegions = [...SLIM_UNUSED_BASE_REGIONS, ...SLIM_UNUSED_OVERLAY_REGIONS];
  const allBlack = allRegions.every(([x, y, w, h]) =>
    isRegionSolidColor(data, width, x * s, y * s, w * s, h * s, 0, 0, 0, 255),
  );
  if (allBlack) return "slim";

  const allWhite = allRegions.every(([x, y, w, h]) =>
    isRegionSolidColor(data, width, x * s, y * s, w * s, h * s, 255, 255, 255, 255),
  );
  if (allWhite) return "slim";

  return "classic";
}
