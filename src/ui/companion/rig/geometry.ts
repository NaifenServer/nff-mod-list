import type { FaceName } from "../box3d.js";

/**
 * Internal rig resolution: 1 MC pixel = 4 CSS px (64×128 internal box).
 * Every base dimension, half-depth, and overlay inflation (+0.25/+0.5 MC px) lands on
 * an exact integer pixel, avoiding sub-pixel seam rounding when scaled down to display size.
 */
export const RIG_PIXEL_UNIT = 4;

export interface BoxPartSpec {
  name: string;
  /** Rendered box dimensions in internal CSS px. */
  boxW: number;
  boxH: number;
  boxD: number;
  /** Source UV region dimensions in MC skin pixels. */
  w: number;
  h: number;
  d: number;
  uvX: number;
  uvY: number;
  /** Position offset in internal CSS px relative to parent. */
  leftPx: number;
  topPx: number;
  origin?: string;
  isOverlay?: boolean;
  omitFaces?: ReadonlySet<FaceName>;
}

export interface RigParts {
  head: HTMLDivElement;
  torso: HTMLDivElement;
  rArm: HTMLDivElement;
  rHandMount: HTMLDivElement;
  lArm: HTMLDivElement;
  rLeg: HTMLDivElement;
  rShin: HTMLDivElement;
  lLeg: HTMLDivElement;
  lShin: HTMLDivElement;
}

export const NO_FACE_BOTTOM: ReadonlySet<FaceName> = new Set(["bottom"]);
export const NO_FACE_TOP: ReadonlySet<FaceName> = new Set(["top"]);

export function createBoxFaceUvs(
  uvX: number,
  uvY: number,
  w: number,
  h: number,
  d: number,
): Record<FaceName, [number, number, number, number]> {
  return {
    front: [uvX + d, uvY + d, w, h],
    back: [uvX + d * 2 + w, uvY + d, w, h],
    right: [uvX, uvY + d, d, h],
    left: [uvX + d + w, uvY + d, d, h],
    top: [uvX + d, uvY, w, d],
    bottom: [uvX + d + w, uvY, w, d],
  };
}

export function createLegFaceUvs(
  uvX: number,
  uvY: number,
  sideYOffset: number,
  sideH: number,
  topUv: [number, number, number, number],
  bottomUv: [number, number, number, number],
): Record<FaceName, [number, number, number, number]> {
  return {
    front: [uvX + 4, uvY + sideYOffset, 4, sideH],
    back: [uvX + 12, uvY + sideYOffset, 4, sideH],
    right: [uvX, uvY + sideYOffset, 4, sideH],
    left: [uvX + 8, uvY + sideYOffset, 4, sideH],
    top: topUv,
    bottom: bottomUv,
  };
}
