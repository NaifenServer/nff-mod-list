import { sliceShadedFaceUV } from "./skin.js";

/**
 * Internal rig resolution: 1 MC pixel = 4 CSS px (64×128 internal box).
 * Every base dimension, half-depth, and overlay inflation (+0.25/+0.5 MC px) lands on
 * an exact integer pixel, avoiding sub-pixel seam rounding when scaled down to display size.
 */
export const RIG_PIXEL_UNIT = 4;

type FaceName = "front" | "back" | "right" | "left" | "top" | "bottom";

const FACE_BRIGHTNESS: Record<FaceName, number> = {
  top: 1.06,
  front: 1.0,
  right: 0.85,
  left: 0.85,
  back: 0.76,
  bottom: 0.66,
};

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

  const faces: Array<{
    face: FaceName;
    fw: number;
    fh: number;
    uv: [number, number, number, number];
    tf: string;
  }> = [
    {
      face: "front",
      fw: boxW,
      fh: boxH,
      uv: [uvX + d, uvY + d, w, h],
      tf: `translateZ(${boxD / 2}px)`,
    },
    {
      face: "back",
      fw: boxW,
      fh: boxH,
      uv: [uvX + d * 2 + w, uvY + d, w, h],
      tf: `rotateY(180deg) translateZ(${boxD / 2}px)`,
    },
    {
      face: "right",
      fw: boxD,
      fh: boxH,
      uv: [uvX, uvY + d, d, h],
      tf: `rotateY(-90deg) translateZ(${boxD / 2}px)`,
    },
    {
      face: "left",
      fw: boxD,
      fh: boxH,
      uv: [uvX + d + w, uvY + d, d, h],
      tf: `rotateY(90deg) translateZ(${boxW - boxD / 2}px)`,
    },
    {
      face: "top",
      fw: boxW,
      fh: boxD,
      uv: [uvX + d, uvY, w, d],
      tf: `rotateX(90deg) translateZ(${boxD / 2}px)`,
    },
    {
      face: "bottom",
      fw: boxW,
      fh: boxD,
      uv: [uvX + d + w, uvY, w, d],
      tf: `rotateX(-90deg) translateZ(${boxH - boxD / 2}px)`,
    },
  ];

  let appended = 0;
  for (const f of faces) {
    if (omitFaces?.has(f.face)) continue;
    const url = sliceShadedFaceUV(
      srcCanvas,
      f.uv[0],
      f.uv[1],
      f.uv[2],
      f.uv[3],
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

function createLegSubFaces(
  srcCanvas: HTMLCanvasElement,
  target: HTMLElement,
  boxW: number,
  boxH: number,
  boxD: number,
  uvX: number,
  uvY: number,
  sideYOffset: number,
  sideH: number,
  topUv: [number, number, number, number],
  bottomUv: [number, number, number, number],
  isOverlay: boolean,
  omitFaces?: ReadonlySet<FaceName>,
): number {
  const faces: Array<{
    face: FaceName;
    fw: number;
    fh: number;
    uv: [number, number, number, number];
    tf: string;
  }> = [
    {
      face: "front",
      fw: boxW,
      fh: boxH,
      uv: [uvX + 4, uvY + sideYOffset, 4, sideH],
      tf: `translateZ(${boxD / 2}px)`,
    },
    {
      face: "back",
      fw: boxW,
      fh: boxH,
      uv: [uvX + 12, uvY + sideYOffset, 4, sideH],
      tf: `rotateY(180deg) translateZ(${boxD / 2}px)`,
    },
    {
      face: "right",
      fw: boxD,
      fh: boxH,
      uv: [uvX, uvY + sideYOffset, 4, sideH],
      tf: `rotateY(-90deg) translateZ(${boxD / 2}px)`,
    },
    {
      face: "left",
      fw: boxD,
      fh: boxH,
      uv: [uvX + 8, uvY + sideYOffset, 4, sideH],
      tf: `rotateY(90deg) translateZ(${boxW - boxD / 2}px)`,
    },
    {
      face: "top",
      fw: boxW,
      fh: boxD,
      uv: topUv,
      tf: `rotateX(90deg) translateZ(${boxD / 2}px)`,
    },
    {
      face: "bottom",
      fw: boxW,
      fh: boxD,
      uv: bottomUv,
      tf: `rotateX(-90deg) translateZ(${boxH - boxD / 2}px)`,
    },
  ];

  let appended = 0;
  for (const f of faces) {
    if (omitFaces?.has(f.face)) continue;
    const url = sliceShadedFaceUV(
      srcCanvas,
      f.uv[0],
      f.uv[1],
      f.uv[2],
      f.uv[3],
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
  createLegSubFaces(
    srcCanvas,
    thigh,
    baseW,
    halfH,
    baseD,
    uvX,
    uvY,
    4,
    6,
    [uvX + 4, uvY, 4, 4],
    [uvX + 8, uvY, 4, 4],
    false,
    NO_FACE_BOTTOM,
  );

  // Thigh pants overlay (18x25x18 at -1,-1, omits bottom so knee pants flow cleanly into shin)
  const thighOv = document.createElement("div");
  thighOv.className = `mc-overlay mc-${name}-thigh-ov`;
  thighOv.style.width = `${baseW + 2}px`;
  thighOv.style.height = `${halfH + 1}px`;
  thighOv.style.left = "-1px";
  thighOv.style.top = "-1px";
  const thighOvCount = createLegSubFaces(
    srcCanvas,
    thighOv,
    baseW + 2,
    halfH + 1,
    baseD + 2,
    ovX,
    ovY,
    4,
    6,
    [ovX + 4, ovY, 4, 4],
    [ovX + 8, ovY, 4, 4],
    true,
    NO_FACE_BOTTOM,
  );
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
  createLegSubFaces(
    srcCanvas,
    shin,
    baseW,
    halfH + 0.3,
    baseD,
    uvX,
    uvY,
    10,
    6,
    [uvX + 4, uvY + 10, 4, 4],
    [uvX + 8, uvY, 4, 4],
    false,
    NO_FACE_TOP,
  );

  // Shin pants overlay (18x25.3x18 at -1,-0.3, omits top so knee pants meet cleanly)
  const shinOv = document.createElement("div");
  shinOv.className = `mc-overlay mc-${name}-shin-ov`;
  shinOv.style.width = `${baseW + 2}px`;
  shinOv.style.height = `${halfH + 1.3}px`;
  shinOv.style.left = "-1px";
  shinOv.style.top = "-0.3px";
  const shinOvCount = createLegSubFaces(
    srcCanvas,
    shinOv,
    baseW + 2,
    halfH + 1.3,
    baseD + 2,
    ovX,
    ovY,
    10,
    6,
    [ovX + 4, ovY + 10, 4, 4],
    [ovX + 8, ovY, 4, 4],
    true,
    NO_FACE_TOP,
  );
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
    origin: "50% 50%",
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
  rHandMount.style.left = `${Math.round((armW * u) / 2 - 4)}px`;
  rHandMount.style.top = "38px";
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
