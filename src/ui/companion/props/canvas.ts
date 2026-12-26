import {
  FACE_BRIGHTNESS,
  type FaceName,
  getBoxFaceGeometries,
  shadeImageDataRgb,
} from "../box3d.js";

export function shadeCanvas(src: HTMLCanvasElement, brightness: number): string {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  if (brightness !== 1) {
    const img = ctx.getImageData(0, 0, out.width, out.height);
    shadeImageDataRgb(img.data, brightness);
    ctx.putImageData(img, 0, 0);
  }
  return out.toDataURL("image/png");
}

export function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

export function paintGrid(
  ctx: CanvasRenderingContext2D,
  rows: readonly string[],
  palette: Record<string, string>,
  ox = 0,
  oy = 0,
): void {
  for (let y = 0; y < rows.length; y++) {
    const row = rows[y];
    for (let x = 0; x < row.length; x++) {
      const color = palette[row[x]];
      if (!color) continue;
      ctx.fillStyle = color;
      ctx.fillRect(ox + x, oy + y, 1, 1);
    }
  }
}

export function addFace(
  parent: HTMLElement,
  fw: number,
  fh: number,
  tf: string,
  tex: HTMLCanvasElement,
  face: FaceName,
  extraClass = "",
): HTMLDivElement {
  const el = document.createElement("div");
  el.className = extraClass ? `mc-prop-face ${extraClass}` : "mc-prop-face";
  el.style.width = `${fw}px`;
  el.style.height = `${fh}px`;
  el.style.transform = tf;
  const url = shadeCanvas(tex, FACE_BRIGHTNESS[face]);
  if (url) el.style.backgroundImage = `url(${url})`;
  parent.appendChild(el);
  return el;
}

export function makeBox(
  className: string,
  boxW: number,
  boxH: number,
  boxD: number,
  textures: Partial<Record<FaceName, HTMLCanvasElement>>,
  options?: { omit?: ReadonlySet<FaceName>; extraFaceClass?: string },
): { root: HTMLDivElement; faces: HTMLDivElement[] } {
  const root = document.createElement("div");
  root.className = `mc-prop ${className}`;
  root.style.width = `${boxW}px`;
  root.style.height = `${boxH}px`;

  const faces: HTMLDivElement[] = [];
  for (const def of getBoxFaceGeometries(boxW, boxH, boxD)) {
    if (options?.omit?.has(def.face)) continue;
    const tex = textures[def.face];
    if (!tex) continue;
    faces.push(addFace(root, def.fw, def.fh, def.tf, tex, def.face, options?.extraFaceClass));
  }
  return { root, faces };
}
