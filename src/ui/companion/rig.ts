import { FACE_BRIGHTNESS, type FaceName, getBoxFaceGeometries } from "./box3d.js";
import { sliceShadedFaceUV } from "./skin.js";

/**
 * Internal rig resolution: 1 MC pixel = 4 CSS px (64×128 internal box).
 * Every base dimension, half-depth, and overlay inflation (+0.25/+0.5 MC px) lands on
 * an exact integer pixel, avoiding sub-pixel seam rounding when scaled down to display size.
 */
export const RIG_PIXEL_UNIT = 4;

interface BoxPartSpec {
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

const NO_FACE_BOTTOM: ReadonlySet<FaceName> = new Set(["bottom"]);
const NO_FACE_TOP: ReadonlySet<FaceName> = new Set(["top"]);

function createBoxPart(srcCanvas: HTMLCanvasElement, spec: BoxPartSpec): HTMLDivElement | null {
  const {
    name,
    boxW,
    boxH,
    boxD,
    w,
    h,
    d,
    uvX,
    uvY,
    leftPx,
    topPx,
    origin,
    isOverlay = false,
    omitFaces,
  } = spec;

  const part = document.createElement("div");
  part.className = isOverlay ? `mc-overlay mc-${name}` : `mc-part mc-${name}`;
  part.style.width = `${boxW}px`;
  part.style.height = `${boxH}px`;
  part.style.left = `${leftPx}px`;
  part.style.top = `${topPx}px`;
  if (!isOverlay) {
    part.style.transformOrigin = origin ?? "50% 0%";
  }

  const uvByFace: Record<FaceName, [number, number, number, number]> = {
    front: [uvX + d, uvY + d, w, h],
    back: [uvX + d * 2 + w, uvY + d, w, h],
    right: [uvX, uvY + d, d, h],
    left: [uvX + d + w, uvY + d, d, h],
    top: [uvX + d, uvY, w, d],
    bottom: [uvX + d + w, uvY, w, d],
  };

  let appended = 0;
  for (const f of getBoxFaceGeometries(boxW, boxH, boxD)) {
    if (omitFaces?.has(f.face)) continue;
    const uv = uvByFace[f.face];
    const url = sliceShadedFaceUV(
      srcCanvas,
      uv[0],
      uv[1],
      uv[2],
      uv[3],
      FACE_BRIGHTNESS[f.face],
      isOverlay,
    );
    if (!url) continue;

    const el = document.createElement("div");
    el.className = "mc-face";
    el.style.width = `${f.fw}px`;
    el.style.height = `${f.fh}px`;
    el.style.transform = f.tf;
    el.style.backgroundImage = `url(${url})`;
    part.appendChild(el);
    appended++;
  }

  if (isOverlay && appended === 0) return null;
  return part;
}

interface LegSubFaceSpec {
  target: HTMLElement;
  boxW: number;
  boxH: number;
  boxD: number;
  uvX: number;
  uvY: number;
  sideYOffset: number;
  sideH: number;
  topUv: [number, number, number, number];
  bottomUv: [number, number, number, number];
  isOverlay: boolean;
  omitFaces?: ReadonlySet<FaceName>;
}

function createLegSubFaces(srcCanvas: HTMLCanvasElement, spec: LegSubFaceSpec): number {
  const {
    target,
    boxW,
    boxH,
    boxD,
    uvX,
    uvY,
    sideYOffset,
    sideH,
    topUv,
    bottomUv,
    isOverlay,
    omitFaces,
  } = spec;

  const uvByFace: Record<FaceName, [number, number, number, number]> = {
    front: [uvX + 4, uvY + sideYOffset, 4, sideH],
    back: [uvX + 12, uvY + sideYOffset, 4, sideH],
    right: [uvX, uvY + sideYOffset, 4, sideH],
    left: [uvX + 8, uvY + sideYOffset, 4, sideH],
    top: topUv,
    bottom: bottomUv,
  };

  let appended = 0;
  for (const f of getBoxFaceGeometries(boxW, boxH, boxD)) {
    if (omitFaces?.has(f.face)) continue;
    const uv = uvByFace[f.face];
    const url = sliceShadedFaceUV(
      srcCanvas,
      uv[0],
      uv[1],
      uv[2],
      uv[3],
      FACE_BRIGHTNESS[f.face],
      isOverlay,
    );
    if (!url) continue;

    const el = document.createElement("div");
    el.className = "mc-face";
    el.style.width = `${f.fw}px`;
    el.style.height = `${f.fh}px`;
    el.style.transform = f.tf;
    el.style.backgroundImage = `url(${url})`;
    target.appendChild(el);
    appended++;
  }
  return appended;
}

function createArticulatedLeg(
  srcCanvas: HTMLCanvasElement,
  name: string,
  uvX: number,
  uvY: number,
  ovX: number,
  ovY: number,
  leftPx: number,
): { thigh: HTMLDivElement; shin: HTMLDivElement } {
  const u = RIG_PIXEL_UNIT;
  const baseW = 4 * u; // 16
  const baseD = 4 * u; // 16
  const halfH = 6 * u; // 24

  // Thigh base (16x24x16); omit bottom face so bent knees never expose shoe-sole UV or z-fight with shin
  const thigh = document.createElement("div");
  thigh.className = `mc-part mc-${name}-thigh`;
  thigh.style.width = `${baseW}px`;
  thigh.style.height = `${halfH}px`;
  thigh.style.left = `${leftPx}px`;
  thigh.style.top = `${20 * u}px`;
  thigh.style.transformOrigin = "50% 0%";
  createLegSubFaces(srcCanvas, {
    target: thigh,
    boxW: baseW,
    boxH: halfH,
    boxD: baseD,
    uvX,
    uvY,
    sideYOffset: 4,
    sideH: 6,
    topUv: [uvX + 4, uvY, 4, 4],
    bottomUv: [uvX + 8, uvY, 4, 4],
    isOverlay: false,
    omitFaces: NO_FACE_BOTTOM,
  });

  // Thigh pants overlay (18x25x18 at -1,-1, omits bottom so knee pants flow cleanly into shin)
  const thighOv = document.createElement("div");
  thighOv.className = `mc-overlay mc-${name}-thigh-ov`;
  thighOv.style.width = `${baseW + 2}px`;
  thighOv.style.height = `${halfH + 1}px`;
  thighOv.style.left = "-1px";
  thighOv.style.top = "-1px";
  const thighOvCount = createLegSubFaces(srcCanvas, {
    target: thighOv,
    boxW: baseW + 2,
    boxH: halfH + 1,
    boxD: baseD + 2,
    uvX: ovX,
    uvY: ovY,
    sideYOffset: 4,
    sideH: 6,
    topUv: [ovX + 4, ovY, 4, 4],
    bottomUv: [ovX + 8, ovY, 4, 4],
    isOverlay: true,
    omitFaces: NO_FACE_BOTTOM,
  });
  if (thighOvCount > 0) thigh.appendChild(thighOv);

  // Shin base (16x24.3x16 at top: 23.7px -> 0.3px overlap seals static hairline crack).
  // Hinge at front kneecap (z = +baseD/2 = +8px) so backward knee bends (0..-90deg)
  // keep shin front-top locked flush to thigh front-bottom with zero gap.
  const shin = document.createElement("div");
  shin.className = `mc-part mc-${name}-shin`;
  shin.style.width = `${baseW}px`;
  shin.style.height = `${halfH + 0.3}px`;
  shin.style.left = "0px";
  shin.style.top = `${halfH - 0.3}px`;
  shin.style.transformOrigin = `50% 0% ${baseD / 2}px`;
  createLegSubFaces(srcCanvas, {
    target: shin,
    boxW: baseW,
    boxH: halfH + 0.3,
    boxD: baseD,
    uvX,
    uvY,
    sideYOffset: 10,
    sideH: 6,
    topUv: [uvX + 4, uvY + 10, 4, 4],
    bottomUv: [uvX + 8, uvY, 4, 4],
    isOverlay: false,
    omitFaces: NO_FACE_TOP,
  });

  // Shin pants overlay (18x25.3x18 at -1,-0.3, omits top so knee pants meet cleanly)
  const shinOv = document.createElement("div");
  shinOv.className = `mc-overlay mc-${name}-shin-ov`;
  shinOv.style.width = `${baseW + 2}px`;
  shinOv.style.height = `${halfH + 1.3}px`;
  shinOv.style.left = "-1px";
  shinOv.style.top = "-0.3px";
  const shinOvCount = createLegSubFaces(srcCanvas, {
    target: shinOv,
    boxW: baseW + 2,
    boxH: halfH + 1.3,
    boxD: baseD + 2,
    uvX: ovX,
    uvY: ovY,
    sideYOffset: 10,
    sideH: 6,
    topUv: [ovX + 4, ovY + 10, 4, 4],
    bottomUv: [ovX + 8, ovY, 4, 4],
    isOverlay: true,
    omitFaces: NO_FACE_TOP,
  });
  if (shinOvCount > 0) shin.appendChild(shinOv);

  thigh.appendChild(shin);
  return { thigh, shin };
}

export function buildRigDom(
  rigEl: HTMLElement,
  skinCanvas: HTMLCanvasElement,
  slimArms: boolean,
): RigParts {
  const u = RIG_PIXEL_UNIT;
  const armW = slimArms ? 3 : 4;
  const rArmLeft = slimArms ? 1 * u : 0;

  rigEl.replaceChildren();

  // Head (32x32x32) + Hat outer layer (36x36x36, +0.5 MC px per side = +2px)
  const head = createBoxPart(skinCanvas, {
    name: "head",
    boxW: 8 * u,
    boxH: 8 * u,
    boxD: 8 * u,
    w: 8,
    h: 8,
    d: 8,
    uvX: 0,
    uvY: 0,
    leftPx: 4 * u,
    topPx: 0,
    origin: "50% 100%",
  });
  const hat = createBoxPart(skinCanvas, {
    name: "hat",
    boxW: 8 * u + 4,
    boxH: 8 * u + 4,
    boxD: 8 * u + 4,
    w: 8,
    h: 8,
    d: 8,
    uvX: 32,
    uvY: 0,
    leftPx: -2,
    topPx: -2,
    isOverlay: true,
  });
  if (head && hat) head.appendChild(hat);

  // Torso (32x48x16) + Jacket outer layer (34x50x18, +0.25 MC px per side = +1px)
  const torso = createBoxPart(skinCanvas, {
    name: "torso",
    boxW: 8 * u,
    boxH: 12 * u,
    boxD: 4 * u,
    w: 8,
    h: 12,
    d: 4,
    uvX: 16,
    uvY: 16,
    leftPx: 4 * u,
    topPx: 8 * u,
    origin: "50% 100%",
  });
  const jacket = createBoxPart(skinCanvas, {
    name: "jacket",
    boxW: 8 * u + 2,
    boxH: 12 * u + 2,
    boxD: 4 * u + 2,
    w: 8,
    h: 12,
    d: 4,
    uvX: 16,
    uvY: 32,
    leftPx: -1,
    topPx: -1,
    isOverlay: true,
  });
  if (torso && jacket) torso.appendChild(jacket);

  // Right Arm (16/12 x 48 x 16) + Sleeve outer layer (+1px each side)
  const rArm = createBoxPart(skinCanvas, {
    name: "rarm",
    boxW: armW * u,
    boxH: 12 * u,
    boxD: 4 * u,
    w: armW,
    h: 12,
    d: 4,
    uvX: 40,
    uvY: 16,
    leftPx: rArmLeft,
    topPx: 8 * u,
    origin: "50% 10%",
  });
  const rSleeve = createBoxPart(skinCanvas, {
    name: "rsleeve",
    boxW: armW * u + 2,
    boxH: 12 * u + 2,
    boxD: 4 * u + 2,
    w: armW,
    h: 12,
    d: 4,
    uvX: 40,
    uvY: 32,
    leftPx: -1,
    topPx: -1,
    isOverlay: true,
  });
  if (rArm && rSleeve) rArm.appendChild(rSleeve);

  const rHandMount = document.createElement("div");
  rHandMount.className = "mc-hand-mount";
  rHandMount.style.position = "absolute";
  rHandMount.style.left = `${Math.round((armW * u) / 2)}px`;
  rHandMount.style.top = "40px";
  rHandMount.style.transformStyle = "preserve-3d";
  rHandMount.style.pointerEvents = "none";
  if (rArm) rArm.appendChild(rHandMount);

  // Left Arm (16/12 x 48 x 16) + Sleeve outer layer (+1px each side)
  const lArm = createBoxPart(skinCanvas, {
    name: "larm",
    boxW: armW * u,
    boxH: 12 * u,
    boxD: 4 * u,
    w: armW,
    h: 12,
    d: 4,
    uvX: 32,
    uvY: 48,
    leftPx: 12 * u,
    topPx: 8 * u,
    origin: "50% 10%",
  });
  const lSleeve = createBoxPart(skinCanvas, {
    name: "lsleeve",
    boxW: armW * u + 2,
    boxH: 12 * u + 2,
    boxD: 4 * u + 2,
    w: armW,
    h: 12,
    d: 4,
    uvX: 48,
    uvY: 48,
    leftPx: -1,
    topPx: -1,
    isOverlay: true,
  });
  if (lArm && lSleeve) lArm.appendChild(lSleeve);

  // Articulated Right & Left Legs with full pants overlay shells
  const rLegObj = createArticulatedLeg(skinCanvas, "rleg", 0, 16, 0, 32, 4 * u);
  const lLegObj = createArticulatedLeg(skinCanvas, "lleg", 16, 48, 0, 48, 8 * u);

  if (head) rigEl.appendChild(head);
  if (torso) rigEl.appendChild(torso);
  if (rArm) rigEl.appendChild(rArm);
  if (lArm) rigEl.appendChild(lArm);
  rigEl.appendChild(rLegObj.thigh);
  rigEl.appendChild(lLegObj.thigh);

  return {
    head: head as HTMLDivElement,
    torso: torso as HTMLDivElement,
    rArm: rArm as HTMLDivElement,
    rHandMount,
    lArm: lArm as HTMLDivElement,
    rLeg: rLegObj.thigh,
    rShin: rLegObj.shin,
    lLeg: lLegObj.thigh,
    lShin: lLegObj.shin,
  };
}
