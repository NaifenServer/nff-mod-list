import type { CompanionSkinPreset } from "../../domain/schema.js";

export const COMPANION_SKIN_STORAGE_KEY = "nff-companion-skin";
export const MAX_SKIN_FILE_BYTES = 1024 * 1024;
export const MAX_SKIN_DATA_URL_CHARS = 120_000;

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
  const validModern = width === height && width >= 64 && width % 64 === 0;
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
      if (data[idx + 3] === 0) return true;
    }
  }
  return false;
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

function drawFlippedCopy(
  ctx: CanvasRenderingContext2D,
  source: CanvasImageSource,
  sx: number,
  sy: number,
  w: number,
  h: number,
  dx: number,
  dy: number,
): void {
  ctx.save();
  ctx.translate(dx + w, dy);
  ctx.scale(-1, 1);
  ctx.drawImage(source, sx, sy, w, h, 0, 0, w, h);
  ctx.restore();
}

export function normalizeSkinToSquareCanvas(
  source: CanvasImageSource,
  srcWidth: number,
  srcHeight: number,
): { canvas: HTMLCanvasElement; detectedModel: DetectedArmModel } | null {
  if (!isValidSkinDimensions(srcWidth, srcHeight)) return null;

  const isLegacy = srcWidth === 64 && srcHeight === 32;
  if (isLegacy) {
    const canvas = document.createElement("canvas");
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext("2d");
    if (!ctx) return null;
    ctx.imageSmoothingEnabled = false;
    ctx.drawImage(source, 0, 0, 64, 32, 0, 0, 64, 32);

    // Fix opaque legacy head hat region if top half contains no transparent pixels
    const topData = ctx.getImageData(0, 0, 64, 32);
    if (fixOpaqueSkinRgba(topData.data, 64, 32)) {
      ctx.putImageData(topData, 0, 0);
    }

    // Mirror Right Leg (0,16) -> Left Leg (16,48)
    drawFlippedCopy(ctx, canvas, 4, 16, 4, 4, 20, 48); // top
    drawFlippedCopy(ctx, canvas, 8, 16, 4, 4, 24, 48); // bottom
    drawFlippedCopy(ctx, canvas, 0, 20, 4, 12, 24, 52); // right -> left
    drawFlippedCopy(ctx, canvas, 4, 20, 4, 12, 20, 52); // front
    drawFlippedCopy(ctx, canvas, 8, 20, 4, 12, 16, 52); // left -> right
    drawFlippedCopy(ctx, canvas, 12, 20, 4, 12, 28, 52); // back

    // Mirror Right Arm (40,16) -> Left Arm (32,48)
    drawFlippedCopy(ctx, canvas, 44, 16, 4, 4, 36, 48); // top
    drawFlippedCopy(ctx, canvas, 48, 16, 4, 4, 40, 48); // bottom
    drawFlippedCopy(ctx, canvas, 40, 20, 4, 12, 40, 52); // right -> left
    drawFlippedCopy(ctx, canvas, 44, 20, 4, 12, 36, 52); // front
    drawFlippedCopy(ctx, canvas, 48, 20, 4, 12, 32, 52); // left -> right
    drawFlippedCopy(ctx, canvas, 52, 20, 4, 12, 44, 52); // back

    return { canvas, detectedModel: "classic" };
  }

  // Modern square skins: preserve up to 128x128 HD resolution
  const targetSize = Math.min(128, srcWidth);
  const canvas = document.createElement("canvas");
  canvas.width = targetSize;
  canvas.height = targetSize;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(source, 0, 0, srcWidth, srcHeight, 0, 0, targetSize, targetSize);

  const imageData = ctx.getImageData(0, 0, targetSize, targetSize);
  // Detect Steve/Alex BEFORE clearing solid black/white opaque matte overlay regions
  const detectedModel = detectSkinArmModelFromRgba(imageData.data, targetSize, targetSize);
  if (fixOpaqueSkinRgba(imageData.data, targetSize, targetSize)) {
    ctx.putImageData(imageData, 0, 0);
  }

  return { canvas, detectedModel };
}

interface SkinPalette {
  skin: string;
  skinDark: string;
  hair: string;
  eye: string;
  shirt: string;
  shirtTrim: string;
  pants: string;
  boots: string;
  hat: string;
}

const SKIN_PALETTES: Record<CompanionSkinPreset, SkinPalette> = {
  explorer: {
    skin: "#f0c29e",
    skinDark: "#d9a47e",
    hair: "#4a3222",
    eye: "#2563eb",
    shirt: "#16a34a",
    shirtTrim: "#15803d",
    pants: "#334155",
    boots: "#573b26",
    hat: "#0f766e",
  },
  redstone: {
    skin: "#f3c9a6",
    skinDark: "#d8a882",
    hair: "#1f2937",
    eye: "#ef4444",
    shirt: "#dc2626",
    shirtTrim: "#991b1b",
    pants: "#27272a",
    boots: "#18181b",
    hat: "#b91c1c",
  },
  knight: {
    skin: "#c4b5fd",
    skinDark: "#a78bfa",
    hair: "#1e1b4b",
    eye: "#e879f9",
    shirt: "#312e81",
    shirtTrim: "#4f46e5",
    pants: "#1e1b4b",
    boots: "#0f172a",
    hat: "#4338ca",
  },
};

export function buildProceduralSkin(preset: CompanionSkinPreset): HTMLCanvasElement {
  const c = document.createElement("canvas");
  c.width = 64;
  c.height = 64;
  const ctx = c.getContext("2d");
  if (!ctx) return c;

  const p = SKIN_PALETTES[preset];

  const fillBoxUV = (
    ox: number,
    oy: number,
    w: number,
    h: number,
    d: number,
    color: string,
    shade?: string,
  ): void => {
    ctx.fillStyle = color;
    ctx.fillRect(ox + d, oy, w, d); // top
    ctx.fillRect(ox + d + w, oy, w, d); // bottom
    ctx.fillRect(ox, oy + d, d, h); // right
    ctx.fillRect(ox + d, oy + d, w, h); // front
    ctx.fillRect(ox + d + w, oy + d, d, h); // left
    ctx.fillRect(ox + d * 2 + w, oy + d, w, h); // back
    if (shade) {
      ctx.fillStyle = shade;
      ctx.fillRect(ox + d, oy + d + h - 2, w, 2);
      ctx.fillRect(ox + d * 2 + w, oy + d + h - 2, w, 2);
    }
  };

  // Head (8x8x8 at 0,0)
  fillBoxUV(0, 0, 8, 8, 8, p.skin, p.skinDark);
  // Hair cap on head
  ctx.fillStyle = p.hair;
  ctx.fillRect(8, 0, 8, 8); // top
  ctx.fillRect(8, 8, 8, 2); // front bangs
  ctx.fillRect(0, 8, 8, 4); // right side hair
  ctx.fillRect(16, 8, 8, 4); // left side hair
  ctx.fillRect(24, 8, 8, 6); // back hair
  // Eyes & mouth on front face (8,8 -> 16,16)
  ctx.fillStyle = "#ffffff";
  ctx.fillRect(9, 11, 2, 2);
  ctx.fillRect(13, 11, 2, 2);
  ctx.fillStyle = p.eye;
  ctx.fillRect(10, 11, 1, 2);
  ctx.fillRect(13, 11, 1, 2);
  ctx.fillStyle = p.skinDark;
  ctx.fillRect(11, 14, 2, 1);

  // Hat overlay headband (32,0)
  ctx.fillStyle = p.hat;
  ctx.fillRect(40, 8, 8, 2);
  ctx.fillRect(32, 8, 8, 2);
  ctx.fillRect(48, 8, 8, 2);
  ctx.fillRect(56, 8, 8, 2);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(43, 8, 2, 2);

  // Torso (8x12x4 at 16,16)
  fillBoxUV(16, 16, 8, 12, 4, p.shirt, p.shirtTrim);
  ctx.fillStyle = p.shirtTrim;
  ctx.fillRect(22, 20, 4, 3); // chest badge
  ctx.fillStyle = "#facc15";
  ctx.fillRect(23, 21, 2, 1);

  // Right Arm (4x12x4 at 40,16) & Left Arm (4x12x4 at 32,48)
  fillBoxUV(40, 16, 4, 12, 4, p.shirt, p.skin);
  fillBoxUV(32, 48, 4, 12, 4, p.shirt, p.skin);
  // Hands
  ctx.fillStyle = p.skin;
  ctx.fillRect(40, 28, 16, 4);
  ctx.fillRect(32, 60, 16, 4);

  // Right Leg (4x12x4 at 0,16) & Left Leg (4x12x4 at 16,48)
  fillBoxUV(0, 16, 4, 12, 4, p.pants, p.boots);
  fillBoxUV(16, 48, 4, 12, 4, p.pants, p.boots);
  // Boots
  ctx.fillStyle = p.boots;
  ctx.fillRect(0, 29, 16, 3);
  ctx.fillRect(16, 61, 16, 3);

  return c;
}

export function sliceShadedFaceUV(
  srcCanvas: HTMLCanvasElement,
  x: number,
  y: number,
  w: number,
  h: number,
  brightness: number,
  skipIfEmpty = false,
): string | null {
  const uvScale = srcCanvas.width / 64;
  const outW = Math.max(1, Math.round(w * 8));
  const outH = Math.max(1, Math.round(h * 8));

  const tmp = document.createElement("canvas");
  tmp.width = outW;
  tmp.height = outH;
  const tctx = tmp.getContext("2d");
  if (!tctx) return null;
  tctx.imageSmoothingEnabled = false;
  tctx.drawImage(srcCanvas, x * uvScale, y * uvScale, w * uvScale, h * uvScale, 0, 0, outW, outH);

  const img = tctx.getImageData(0, 0, outW, outH);
  const d = img.data;
  let hasVisiblePixel = false;
  const needsShade = brightness !== 1;

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;
    hasVisiblePixel = true;
    if (needsShade) {
      d[i] = Math.min(255, Math.round(d[i] * brightness));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] * brightness));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] * brightness));
    }
  }

  if (skipIfEmpty && !hasVisiblePixel) return null;
  if (needsShade) tctx.putImageData(img, 0, 0);
  return tmp.toDataURL("image/png");
}

export type SkinUploadResult =
  | { ok: true; dataUrl: string; detectedModel: DetectedArmModel }
  | {
      ok: false;
      reason: "not-png" | "too-large" | "invalid-dimensions" | "decode-failed";
      width?: number;
      height?: number;
    };

export async function parseUploadedSkinFile(file: File): Promise<SkinUploadResult> {
  if (file.size > MAX_SKIN_FILE_BYTES) {
    return { ok: false, reason: "too-large" };
  }

  let bytes: Uint8Array;
  try {
    bytes = new Uint8Array(await file.arrayBuffer());
  } catch {
    return { ok: false, reason: "decode-failed" };
  }

  if (!isPngSignature(bytes)) {
    return { ok: false, reason: "not-png" };
  }

  const dims = parsePngDimensions(bytes);
  if (!dims) {
    return { ok: false, reason: "not-png" };
  }

  if (!isValidSkinDimensions(dims.width, dims.height)) {
    return { ok: false, reason: "invalid-dimensions", width: dims.width, height: dims.height };
  }

  const blob = new Blob(
    [bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength) as ArrayBuffer],
    {
      type: "image/png",
    },
  );

  try {
    const bitmap = await createImageBitmap(blob, {
      colorSpaceConversion: "none",
      premultiplyAlpha: "none",
    });
    const normalized = normalizeSkinToSquareCanvas(bitmap, bitmap.width, bitmap.height);
    bitmap.close();
    if (!normalized) {
      return { ok: false, reason: "decode-failed" };
    }
    return {
      ok: true,
      dataUrl: normalized.canvas.toDataURL("image/png"),
      detectedModel: normalized.detectedModel,
    };
  } catch {
    return { ok: false, reason: "decode-failed" };
  }
}

export function loadSkinCanvasFromDataUrl(
  dataUrl: string,
): Promise<{ canvas: HTMLCanvasElement; detectedModel: DetectedArmModel } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const normalized = normalizeSkinToSquareCanvas(img, img.width, img.height);
      resolve(normalized);
    };
    img.onerror = () => resolve(null);
    img.src = dataUrl;
  });
}

export function readStoredCompanionSkin(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.localStorage.getItem(COMPANION_SKIN_STORAGE_KEY);
    if (!value?.startsWith("data:image/png;base64,")) return null;
    if (value.length > MAX_SKIN_DATA_URL_CHARS) return null;
    return value;
  } catch {
    return null;
  }
}

export function saveStoredCompanionSkin(dataUrl: string): boolean {
  if (typeof window === "undefined") return false;
  if (dataUrl.length > MAX_SKIN_DATA_URL_CHARS) return false;
  try {
    window.localStorage.setItem(COMPANION_SKIN_STORAGE_KEY, dataUrl);
    return true;
  } catch {
    return false;
  }
}

export function clearStoredCompanionSkin(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(COMPANION_SKIN_STORAGE_KEY);
  } catch {
    // Ignore storage errors when site data is blocked.
  }
}
