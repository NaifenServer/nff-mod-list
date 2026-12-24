export type FaceName = "front" | "back" | "right" | "left" | "top" | "bottom";

export const FACE_BRIGHTNESS: Record<FaceName, number> = {
  top: 1.06,
  front: 1.0,
  right: 0.85,
  left: 0.85,
  back: 0.76,
  bottom: 0.66,
};

export interface BoxFaceGeometry {
  face: FaceName;
  fw: number;
  fh: number;
  tf: string;
}

export function getBoxFaceGeometries(boxW: number, boxH: number, boxD: number): BoxFaceGeometry[] {
  return [
    { face: "front", fw: boxW, fh: boxH, tf: `translateZ(${boxD / 2}px)` },
    { face: "back", fw: boxW, fh: boxH, tf: `rotateY(180deg) translateZ(${boxD / 2}px)` },
    { face: "right", fw: boxD, fh: boxH, tf: `rotateY(-90deg) translateZ(${boxD / 2}px)` },
    { face: "left", fw: boxD, fh: boxH, tf: `rotateY(90deg) translateZ(${boxW - boxD / 2}px)` },
    { face: "top", fw: boxW, fh: boxD, tf: `rotateX(90deg) translateZ(${boxD / 2}px)` },
    { face: "bottom", fw: boxW, fh: boxD, tf: `rotateX(-90deg) translateZ(${boxH - boxD / 2}px)` },
  ];
}

export function shadeImageDataRgb(data: Uint8ClampedArray, brightness: number): boolean {
  let hasVisiblePixel = false;
  const needsShade = brightness !== 1;
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue;
    hasVisiblePixel = true;
    if (needsShade) {
      data[i] = Math.min(255, Math.round(data[i] * brightness));
      data[i + 1] = Math.min(255, Math.round(data[i + 1] * brightness));
      data[i + 2] = Math.min(255, Math.round(data[i + 2] * brightness));
    }
  }
  return hasVisiblePixel;
}
