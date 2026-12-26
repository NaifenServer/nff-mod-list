import { shadeImageDataRgb } from "../box3d.js";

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
  const needsShade = brightness !== 1;
  const hasVisiblePixel = shadeImageDataRgb(img.data, brightness);

  if (skipIfEmpty && !hasVisiblePixel) return null;
  if (needsShade) tctx.putImageData(img, 0, 0);
  return tmp.toDataURL("image/png");
}
