import {
  type DetectedArmModel,
  detectSkinArmModelFromRgba,
  fixOpaqueSkinRgba,
  isPngSignature,
  isValidSkinDimensions,
  MAX_SKIN_FILE_BYTES,
  parsePngDimensions,
} from "./png.js";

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

export function loadSkinCanvasFromUrl(
  url: string,
): Promise<{ canvas: HTMLCanvasElement; detectedModel: DetectedArmModel } | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      const normalized = normalizeSkinToSquareCanvas(img, img.width, img.height);
      resolve(normalized);
    };
    img.onerror = () => resolve(null);
    img.src = url;
  });
}
