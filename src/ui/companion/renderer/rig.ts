import type { CompanionPose } from "../simulation/types.js";

export type FaceName = "front" | "back" | "right" | "left" | "top" | "bottom";

export const FACE_BRIGHTNESS: Record<FaceName, number> = {
  top: 1.06,
  front: 1.0,
  right: 0.85,
  left: 0.85,
  back: 0.76,
  bottom: 0.66,
};

interface BoxFaceGeometry {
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

function sliceShadedFaceUV(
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

/**
 * Internal rig resolution: 1 MC pixel = 4 CSS px (64×128 internal box).
 * Every base dimension, half-depth, and overlay inflation (+0.25/+0.5 MC px) lands on
 * an exact integer pixel, avoiding sub-pixel seam rounding when scaled down to display size.
 */
export const RIG_PIXEL_UNIT = 4;

/** Canonical Minecraft player bone dimensions in MC skin pixels. */
const RIG_HEAD_SIZE_MC = 8;
const RIG_TORSO_WIDTH_MC = 8;
export const RIG_TORSO_HEIGHT_MC = 12;
const RIG_TORSO_DEPTH_MC = 4;
const RIG_CLASSIC_ARM_WIDTH_MC = 4;
const RIG_SLIM_ARM_WIDTH_MC = 3;
const RIG_LEG_WIDTH_MC = 4;
const RIG_LEG_HALF_HEIGHT_MC = 6;
const RIG_LEG_DEPTH_MC = 4;

/** Converts animation translation units into internal rig CSS pixels. */
const RIG_POS_SCALE = RIG_PIXEL_UNIT / 1.75;

export interface RigKinematicsSpec {
  pixelUnit: number;
  posScale: number;
  shoulderHeightPx: number;
  armTwistRadiusPx: number;
}

export interface RigTransforms {
  rig: string;
  head: string;
  torso: string;
  lArm: string;
  rArm: string;
  lLeg: string;
  rLeg: string;
  lShin: string;
  rShin: string;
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

export function getRigKinematicsSpec(slimArms: boolean): RigKinematicsSpec {
  const armWidthMc = slimArms ? RIG_SLIM_ARM_WIDTH_MC : RIG_CLASSIC_ARM_WIDTH_MC;
  return {
    pixelUnit: RIG_PIXEL_UNIT,
    posScale: RIG_POS_SCALE,
    shoulderHeightPx: RIG_TORSO_HEIGHT_MC * RIG_PIXEL_UNIT,
    armTwistRadiusPx: ((RIG_TORSO_WIDTH_MC + armWidthMc) / 2) * RIG_PIXEL_UNIT,
  };
}

export function computeRigTransforms(
  pose: CompanionPose,
  scale: number,
  slimArms: boolean,
): RigTransforms {
  const spec = getRigKinematicsSpec(slimArms);
  const { posScale, shoulderHeightPx, armTwistRadiusPx } = spec;
  // Display size is 2 CSS px per MC pixel at scale=1 (medium applies COMPANION_BASE_SCALE=1.3).
  const rigScale = (2 * scale) / spec.pixelUnit;

  const torsoRxRad = (pose.torsoRx * Math.PI) / 180;
  const torsoRyRad = (pose.torsoRy * Math.PI) / 180;
  const torsoRzRad = (pose.torsoRz * Math.PI) / 180;
  const shoulderDx = shoulderHeightPx * Math.sin(torsoRzRad);
  const shoulderDy =
    pose.torsoY * posScale + shoulderHeightPx * (1 - Math.cos(torsoRxRad) * Math.cos(torsoRzRad));
  const shoulderDz = -shoulderHeightPx * Math.sin(torsoRxRad);
  const armTwistDz = armTwistRadiusPx * Math.sin(torsoRyRad);
  const armTwistDx = armTwistRadiusPx * (1 - Math.cos(torsoRyRad));

  return {
    rig: `scale3d(${rigScale}, ${rigScale}, ${rigScale}) translate3d(${(pose.bodyX * posScale).toFixed(1)}px, ${(pose.bobY * posScale).toFixed(1)}px, ${(pose.bodyZ * posScale).toFixed(1)}px) scaleY(${pose.scaleY.toFixed(3)}) rotateZ(${pose.bodyRz.toFixed(1)}deg) rotateY(${pose.bodyRy.toFixed(1)}deg) rotateX(${pose.bodyRx.toFixed(1)}deg)`,
    head: `translate3d(${shoulderDx.toFixed(1)}px, ${(pose.headY * posScale + shoulderDy).toFixed(1)}px, ${(pose.headZ * posScale + shoulderDz).toFixed(1)}px) rotateX(${pose.headRx.toFixed(1)}deg) rotateY(${pose.headRy.toFixed(1)}deg) rotateZ(${pose.headRz.toFixed(1)}deg)`,
    torso: `translateY(${(pose.torsoY * posScale).toFixed(1)}px) rotateX(${pose.torsoRx.toFixed(1)}deg) rotateY(${pose.torsoRy.toFixed(1)}deg) rotateZ(${pose.torsoRz.toFixed(1)}deg)`,
    lArm: `translate3d(${(shoulderDx - armTwistDx).toFixed(1)}px, ${(pose.armY * posScale + shoulderDy).toFixed(1)}px, ${(shoulderDz - armTwistDz).toFixed(1)}px) rotateX(${pose.lArmRx.toFixed(1)}deg) rotateY(${pose.lArmRy.toFixed(1)}deg) rotateZ(${pose.lArmRz.toFixed(1)}deg)`,
    rArm: `translate3d(${(shoulderDx + armTwistDx).toFixed(1)}px, ${(pose.armY * posScale + shoulderDy).toFixed(1)}px, ${(shoulderDz + armTwistDz).toFixed(1)}px) rotateX(${pose.rArmRx.toFixed(1)}deg) rotateY(${pose.rArmRy.toFixed(1)}deg) rotateZ(${pose.rArmRz.toFixed(1)}deg)`,
    lLeg: `translateZ(0.15px) rotateX(${pose.lLegRx.toFixed(1)}deg) rotateY(${pose.lLegRy.toFixed(1)}deg) rotateZ(${pose.lLegRz.toFixed(1)}deg)`,
    rLeg: `translateZ(-0.15px) rotateX(${pose.rLegRx.toFixed(1)}deg) rotateY(${pose.rLegRy.toFixed(1)}deg) rotateZ(${pose.rLegRz.toFixed(1)}deg)`,
    lShin: `rotateX(${pose.lShinRx.toFixed(1)}deg)`,
    rShin: `rotateX(${pose.rShinRx.toFixed(1)}deg)`,
  };
}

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

const NO_FACE_BOTTOM: ReadonlySet<FaceName> = new Set(["bottom"]);
const NO_FACE_TOP: ReadonlySet<FaceName> = new Set(["top"]);

function createBoxFaceUvs(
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

function createLegFaceUvs(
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

function appendShadedBoxFaces(
  target: HTMLElement,
  srcCanvas: HTMLCanvasElement,
  boxW: number,
  boxH: number,
  boxD: number,
  uvByFace: Record<FaceName, [number, number, number, number]>,
  isOverlay: boolean,
  omitFaces?: ReadonlySet<FaceName>,
): number {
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

  const uvByFace = createBoxFaceUvs(uvX, uvY, w, h, d);
  const appended = appendShadedBoxFaces(
    part,
    srcCanvas,
    boxW,
    boxH,
    boxD,
    uvByFace,
    isOverlay,
    omitFaces,
  );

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
  const uvByFace = createLegFaceUvs(
    spec.uvX,
    spec.uvY,
    spec.sideYOffset,
    spec.sideH,
    spec.topUv,
    spec.bottomUv,
  );
  return appendShadedBoxFaces(
    spec.target,
    srcCanvas,
    spec.boxW,
    spec.boxH,
    spec.boxD,
    uvByFace,
    spec.isOverlay,
    spec.omitFaces,
  );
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
  const baseW = RIG_LEG_WIDTH_MC * u; // 16
  const baseD = RIG_LEG_DEPTH_MC * u; // 16
  const halfH = RIG_LEG_HALF_HEIGHT_MC * u; // 24

  // Thigh base (16x24x16); omit bottom face so bent knees never expose shoe-sole UV or z-fight with shin
  const thigh = document.createElement("div");
  thigh.className = `mc-part mc-${name}-thigh`;
  thigh.style.width = `${baseW}px`;
  thigh.style.height = `${halfH}px`;
  thigh.style.left = `${leftPx}px`;
  thigh.style.top = `${(RIG_HEAD_SIZE_MC + RIG_TORSO_HEIGHT_MC) * u}px`;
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
  const armW = slimArms ? RIG_SLIM_ARM_WIDTH_MC : RIG_CLASSIC_ARM_WIDTH_MC;
  const rArmLeft = (RIG_CLASSIC_ARM_WIDTH_MC - armW) * u;
  const bodyCenterLeft = (RIG_TORSO_WIDTH_MC / 2) * u;
  const armTop = RIG_HEAD_SIZE_MC * u;
  const lArmLeft = (RIG_CLASSIC_ARM_WIDTH_MC + RIG_TORSO_WIDTH_MC) * u;

  rigEl.replaceChildren();

  // Head (32x32x32) + Hat outer layer (36x36x36, +0.5 MC px per side = +2px)
  const head = createBoxPart(skinCanvas, {
    name: "head",
    boxW: RIG_HEAD_SIZE_MC * u,
    boxH: RIG_HEAD_SIZE_MC * u,
    boxD: RIG_HEAD_SIZE_MC * u,
    w: RIG_HEAD_SIZE_MC,
    h: RIG_HEAD_SIZE_MC,
    d: RIG_HEAD_SIZE_MC,
    uvX: 0,
    uvY: 0,
    leftPx: bodyCenterLeft,
    topPx: 0,
    origin: "50% 100%",
  });
  const hat = createBoxPart(skinCanvas, {
    name: "hat",
    boxW: RIG_HEAD_SIZE_MC * u + 4,
    boxH: RIG_HEAD_SIZE_MC * u + 4,
    boxD: RIG_HEAD_SIZE_MC * u + 4,
    w: RIG_HEAD_SIZE_MC,
    h: RIG_HEAD_SIZE_MC,
    d: RIG_HEAD_SIZE_MC,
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
    boxW: RIG_TORSO_WIDTH_MC * u,
    boxH: RIG_TORSO_HEIGHT_MC * u,
    boxD: RIG_TORSO_DEPTH_MC * u,
    w: RIG_TORSO_WIDTH_MC,
    h: RIG_TORSO_HEIGHT_MC,
    d: RIG_TORSO_DEPTH_MC,
    uvX: 16,
    uvY: 16,
    leftPx: bodyCenterLeft,
    topPx: armTop,
    origin: "50% 100%",
  });
  const jacket = createBoxPart(skinCanvas, {
    name: "jacket",
    boxW: RIG_TORSO_WIDTH_MC * u + 2,
    boxH: RIG_TORSO_HEIGHT_MC * u + 2,
    boxD: RIG_TORSO_DEPTH_MC * u + 2,
    w: RIG_TORSO_WIDTH_MC,
    h: RIG_TORSO_HEIGHT_MC,
    d: RIG_TORSO_DEPTH_MC,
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
    boxH: RIG_TORSO_HEIGHT_MC * u,
    boxD: RIG_TORSO_DEPTH_MC * u,
    w: armW,
    h: RIG_TORSO_HEIGHT_MC,
    d: RIG_TORSO_DEPTH_MC,
    uvX: 40,
    uvY: 16,
    leftPx: rArmLeft,
    topPx: armTop,
    origin: "50% 10%",
  });
  const rSleeve = createBoxPart(skinCanvas, {
    name: "rsleeve",
    boxW: armW * u + 2,
    boxH: RIG_TORSO_HEIGHT_MC * u + 2,
    boxD: RIG_TORSO_DEPTH_MC * u + 2,
    w: armW,
    h: RIG_TORSO_HEIGHT_MC,
    d: RIG_TORSO_DEPTH_MC,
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
    boxH: RIG_TORSO_HEIGHT_MC * u,
    boxD: RIG_TORSO_DEPTH_MC * u,
    w: armW,
    h: RIG_TORSO_HEIGHT_MC,
    d: RIG_TORSO_DEPTH_MC,
    uvX: 32,
    uvY: 48,
    leftPx: lArmLeft,
    topPx: armTop,
    origin: "50% 10%",
  });
  const lSleeve = createBoxPart(skinCanvas, {
    name: "lsleeve",
    boxW: armW * u + 2,
    boxH: RIG_TORSO_HEIGHT_MC * u + 2,
    boxD: RIG_TORSO_DEPTH_MC * u + 2,
    w: armW,
    h: RIG_TORSO_HEIGHT_MC,
    d: RIG_TORSO_DEPTH_MC,
    uvX: 48,
    uvY: 48,
    leftPx: -1,
    topPx: -1,
    isOverlay: true,
  });
  if (lArm && lSleeve) lArm.appendChild(lSleeve);

  // Articulated Right & Left Legs with full pants overlay shells
  const rLegObj = createArticulatedLeg(skinCanvas, "rleg", 0, 16, 0, 32, RIG_LEG_WIDTH_MC * u);
  const lLegObj = createArticulatedLeg(
    skinCanvas,
    "lleg",
    16,
    48,
    0,
    48,
    (RIG_LEG_WIDTH_MC + RIG_LEG_WIDTH_MC) * u,
  );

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
