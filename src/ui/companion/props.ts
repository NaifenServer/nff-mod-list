import type { PropRenderState } from "./physics.js";
import { RIG_PIXEL_UNIT } from "./rig.js";

const FACE_BRIGHTNESS = {
  top: 1.06,
  front: 1.0,
  right: 0.85,
  left: 0.85,
  back: 0.76,
  bottom: 0.66,
} as const;

type FaceName = keyof typeof FACE_BRIGHTNESS;

interface ParticleSlot {
  el: HTMLDivElement;
  vx: number;
  vy: number;
  vz: number;
}

export interface PropRigHandles {
  stageHost: HTMLElement;
  bedEl: HTMLDivElement;
  grassEl: HTMLDivElement;
  crackEls: HTMLDivElement[];
  workbenchEl: HTMLDivElement;
  chestEl: HTMLDivElement;
  chestLidEl: HTMLDivElement;
  pickaxeEl: HTMLDivElement;
  particleHost: HTMLDivElement;
  particles: ParticleSlot[];
}

function shadeCanvas(src: HTMLCanvasElement, brightness: number): string {
  const out = document.createElement("canvas");
  out.width = src.width;
  out.height = src.height;
  const ctx = out.getContext("2d");
  if (!ctx) return "";
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(src, 0, 0);
  if (brightness !== 1) {
    const img = ctx.getImageData(0, 0, out.width, out.height);
    const d = img.data;
    for (let i = 0; i < d.length; i += 4) {
      if (d[i + 3] === 0) continue;
      d[i] = Math.min(255, Math.round(d[i] * brightness));
      d[i + 1] = Math.min(255, Math.round(d[i + 1] * brightness));
      d[i + 2] = Math.min(255, Math.round(d[i + 2] * brightness));
    }
    ctx.putImageData(img, 0, 0);
  }
  return out.toDataURL("image/png");
}

function makeCanvas(w: number, h: number): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  const ctx = c.getContext("2d") as CanvasRenderingContext2D;
  ctx.imageSmoothingEnabled = false;
  return [c, ctx];
}

function paintGrid(
  ctx: CanvasRenderingContext2D,
  rows: string[],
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

function addFace(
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

function makeBox(
  className: string,
  boxW: number,
  boxH: number,
  boxD: number,
  textures: Partial<Record<FaceName, HTMLCanvasElement>>,
  options?: { omit?: ReadonlySet<FaceName>; extraFaceClass?: string },
): HTMLDivElement {
  const box = document.createElement("div");
  box.className = `mc-prop ${className}`;
  box.style.width = `${boxW}px`;
  box.style.height = `${boxH}px`;

  const defs: Array<{ face: FaceName; fw: number; fh: number; tf: string }> = [
    { face: "front", fw: boxW, fh: boxH, tf: `translateZ(${boxD / 2}px)` },
    { face: "back", fw: boxW, fh: boxH, tf: `rotateY(180deg) translateZ(${boxD / 2}px)` },
    { face: "right", fw: boxD, fh: boxH, tf: `rotateY(-90deg) translateZ(${boxD / 2}px)` },
    { face: "left", fw: boxD, fh: boxH, tf: `rotateY(90deg) translateZ(${boxW - boxD / 2}px)` },
    { face: "top", fw: boxW, fh: boxD, tf: `rotateX(90deg) translateZ(${boxD / 2}px)` },
    { face: "bottom", fw: boxW, fh: boxD, tf: `rotateX(-90deg) translateZ(${boxH - boxD / 2}px)` },
  ];

  for (const def of defs) {
    if (options?.omit?.has(def.face)) continue;
    const tex = textures[def.face];
    if (!tex) continue;
    addFace(box, def.fw, def.fh, def.tf, tex, def.face, options?.extraFaceClass);
  }
  return box;
}

function buildGrassTextures(): {
  top: HTMLCanvasElement;
  side: HTMLCanvasElement;
  bottom: HTMLCanvasElement;
} {
  const [top, tctx] = makeCanvas(16, 16);
  const grassShades = ["#5e9e35", "#6bb03d", "#4f892c", "#74bd42"];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      tctx.fillStyle = grassShades[(x * 7 + y * 13 + (x ^ y) * 3) % grassShades.length];
      tctx.fillRect(x, y, 1, 1);
    }
  }

  const [bottom, bctx] = makeCanvas(16, 16);
  const dirtShades = ["#8b6343", "#7a5539", "#976d4b", "#6f4c32"];
  for (let y = 0; y < 16; y++) {
    for (let x = 0; x < 16; x++) {
      bctx.fillStyle = dirtShades[(x * 11 + y * 5 + x * y) % dirtShades.length];
      bctx.fillRect(x, y, 1, 1);
    }
  }

  const [side, sctx] = makeCanvas(16, 16);
  sctx.drawImage(bottom, 0, 0);
  const overhang = [3, 4, 2, 3, 5, 3, 2, 4, 3, 3, 5, 4, 2, 3, 4, 3];
  for (let x = 0; x < 16; x++) {
    for (let y = 0; y < overhang[x]; y++) {
      sctx.fillStyle = y === overhang[x] - 1 ? "#4b822a" : grassShades[(x + y * 3) % 4];
      sctx.fillRect(x, y, 1, 1);
    }
  }

  return { top, side, bottom };
}

function buildCrackTextures(): HTMLCanvasElement[] {
  const patterns: Array<Array<[number, number]>> = [
    [
      [7, 7],
      [8, 7],
      [7, 8],
      [9, 8],
      [6, 6],
    ],
    [
      [5, 5],
      [6, 6],
      [7, 7],
      [8, 7],
      [8, 8],
      [9, 9],
      [10, 6],
      [9, 7],
      [6, 9],
      [5, 10],
    ],
    [
      [3, 4],
      [4, 5],
      [5, 5],
      [6, 6],
      [7, 7],
      [8, 7],
      [8, 8],
      [9, 9],
      [10, 10],
      [11, 11],
      [10, 6],
      [11, 5],
      [9, 7],
      [6, 9],
      [5, 10],
      [4, 11],
      [7, 4],
      [8, 12],
    ],
    [
      [2, 3],
      [3, 4],
      [4, 5],
      [5, 5],
      [6, 6],
      [7, 7],
      [8, 7],
      [8, 8],
      [9, 9],
      [10, 10],
      [11, 11],
      [12, 12],
      [10, 6],
      [11, 5],
      [12, 4],
      [9, 7],
      [6, 9],
      [5, 10],
      [4, 11],
      [3, 12],
      [7, 2],
      [7, 3],
      [7, 4],
      [7, 5],
      [8, 10],
      [8, 11],
      [8, 12],
      [8, 13],
      [3, 8],
      [4, 8],
      [11, 8],
      [12, 8],
    ],
  ];

  return patterns.map((coords) => {
    const [c, ctx] = makeCanvas(16, 16);
    ctx.fillStyle = "rgba(15, 15, 15, 0.72)";
    for (const [x, y] of coords) {
      ctx.fillRect(x, y, 1, 1);
    }
    return c;
  });
}

function buildWorkbenchTextures(): {
  top: HTMLCanvasElement;
  front: HTMLCanvasElement;
  side: HTMLCanvasElement;
  bottom: HTMLCanvasElement;
} {
  const [bottom, bctx] = makeCanvas(16, 16);
  const plank = ["#a97b4c", "#986d42", "#b48454", "#845d36"];
  for (let y = 0; y < 16; y++) {
    const rowDark = y % 4 === 3;
    for (let x = 0; x < 16; x++) {
      bctx.fillStyle = rowDark ? "#75502d" : plank[(x * 3 + y) % 3];
      bctx.fillRect(x, y, 1, 1);
    }
  }

  const [top, tctx] = makeCanvas(16, 16);
  tctx.fillStyle = "#8a5f37";
  tctx.fillRect(0, 0, 16, 16);
  tctx.fillStyle = "#b98956";
  tctx.fillRect(1, 1, 14, 14);
  tctx.fillStyle = "#6e4a28";
  // 3x3 crafting grid lines
  tctx.fillRect(5, 2, 1, 12);
  tctx.fillRect(10, 2, 1, 12);
  tctx.fillRect(2, 5, 12, 1);
  tctx.fillRect(2, 10, 12, 1);
  tctx.fillStyle = "#c99b68";
  for (const gx of [2, 6, 11]) {
    for (const gy of [2, 6, 11]) {
      tctx.fillRect(gx, gy, gx === 6 ? 4 : 3, gy === 6 ? 4 : 3);
    }
  }

  const [front, fctx] = makeCanvas(16, 16);
  fctx.drawImage(bottom, 0, 0);
  fctx.fillStyle = "#5c3d21";
  fctx.fillRect(0, 0, 16, 2);
  fctx.fillRect(0, 14, 16, 2);
  // Saw & hammer silhouettes
  fctx.fillStyle = "#cbd5e1";
  fctx.fillRect(3, 5, 2, 6);
  fctx.fillRect(10, 6, 3, 2);
  fctx.fillStyle = "#573b26";
  fctx.fillRect(3, 4, 3, 2);
  fctx.fillRect(11, 8, 1, 4);

  const [side, sctx] = makeCanvas(16, 16);
  sctx.drawImage(bottom, 0, 0);
  sctx.fillStyle = "#5c3d21";
  sctx.fillRect(0, 0, 16, 2);
  sctx.fillRect(0, 14, 16, 2);
  sctx.fillStyle = "#94a3b8";
  sctx.fillRect(6, 5, 4, 2);
  sctx.fillRect(5, 7, 2, 3);
  sctx.fillRect(9, 7, 2, 3);

  return { top, front, side, bottom };
}

function buildBedElement(): HTMLDivElement {
  const u = RIG_PIXEL_UNIT;
  const bedLen = 32 * u; // 128 internal px
  const bedW = 16 * u; // 64 internal px
  const mattressH = 6 * u; // 24 internal px
  const legH = 3 * u; // 12 internal px

  const root = document.createElement("div");
  root.className = "mc-prop mc-bed";
  root.style.width = `${bedLen}px`;
  root.style.height = `${mattressH + legH}px`;
  root.style.left = `${Math.round(8 * u - bedLen / 2)}px`;
  root.style.bottom = "0px";

  const [topTex, topCtx] = makeCanvas(32, 16);
  // Left (head end): white pillow + sheet; Right: red wool blanket
  topCtx.fillStyle = "#f4f4f5";
  topCtx.fillRect(0, 0, 10, 16);
  topCtx.fillStyle = "#e4e4e7";
  topCtx.fillRect(1, 2, 7, 12);
  topCtx.fillStyle = "#dc2626";
  topCtx.fillRect(10, 0, 22, 16);
  topCtx.fillStyle = "#b91c1c";
  topCtx.fillRect(10, 0, 2, 16);
  topCtx.fillRect(10, 14, 22, 2);
  topCtx.fillStyle = "#ef4444";
  topCtx.fillRect(12, 2, 18, 4);

  const [sideTex, sideCtx] = makeCanvas(32, 6);
  sideCtx.fillStyle = "#f4f4f5";
  sideCtx.fillRect(0, 0, 10, 4);
  sideCtx.fillStyle = "#dc2626";
  sideCtx.fillRect(10, 0, 22, 4);
  sideCtx.fillStyle = "#9c6b3b";
  sideCtx.fillRect(0, 4, 32, 2);

  const [headEndTex, headEndCtx] = makeCanvas(16, 6);
  headEndCtx.fillStyle = "#f4f4f5";
  headEndCtx.fillRect(0, 0, 16, 4);
  headEndCtx.fillStyle = "#8a5c32";
  headEndCtx.fillRect(0, 4, 16, 2);

  const [footEndTex, footEndCtx] = makeCanvas(16, 6);
  footEndCtx.fillStyle = "#dc2626";
  footEndCtx.fillRect(0, 0, 16, 4);
  footEndCtx.fillStyle = "#8a5c32";
  footEndCtx.fillRect(0, 4, 16, 2);

  const [woodTex, woodCtx] = makeCanvas(4, 4);
  woodCtx.fillStyle = "#8a5c32";
  woodCtx.fillRect(0, 0, 4, 4);
  woodCtx.fillStyle = "#704926";
  woodCtx.fillRect(0, 3, 4, 1);

  const mattress = makeBox("mc-bed-mattress", bedLen, mattressH, bedW, {
    top: topTex,
    front: sideTex,
    back: sideTex,
    right: headEndTex,
    left: footEndTex,
    bottom: woodTex,
  });
  mattress.style.left = "0px";
  mattress.style.top = "0px";
  root.appendChild(mattress);

  const legPositions: Array<[number, number]> = [
    [0, bedW / 2 - 6],
    [bedLen - 12, bedW / 2 - 6],
    [0, -bedW / 2 + 6],
    [bedLen - 12, -bedW / 2 + 6],
  ];
  for (const [lx, lz] of legPositions) {
    const leg = makeBox("mc-bed-leg", 12, legH, 12, {
      front: woodTex,
      back: woodTex,
      right: woodTex,
      left: woodTex,
      bottom: woodTex,
    });
    leg.style.left = `${lx}px`;
    leg.style.top = `${mattressH}px`;
    leg.style.transform = `translateZ(${lz}px)`;
    root.appendChild(leg);
  }

  return root;
}

function buildChestElement(): { root: HTMLDivElement; lid: HTMLDivElement } {
  const u = RIG_PIXEL_UNIT;
  const w = 12 * u; // 48
  const baseH = 8 * u; // 32
  const lidH = 4 * u; // 16
  const d = 12 * u; // 48

  const [oakTex, oakCtx] = makeCanvas(16, 16);
  oakCtx.fillStyle = "#b07b33";
  oakCtx.fillRect(0, 0, 16, 16);
  oakCtx.fillStyle = "#986729";
  oakCtx.fillRect(0, 4, 16, 1);
  oakCtx.fillRect(0, 8, 16, 1);
  oakCtx.fillRect(0, 12, 16, 1);
  // Dark iron chest trim border
  oakCtx.fillStyle = "#2b241d";
  oakCtx.fillRect(0, 0, 16, 1);
  oakCtx.fillRect(0, 15, 16, 1);
  oakCtx.fillRect(0, 0, 1, 16);
  oakCtx.fillRect(15, 0, 1, 16);

  const [interiorTex, interiorCtx] = makeCanvas(16, 16);
  interiorCtx.fillStyle = "#271b0e";
  interiorCtx.fillRect(0, 0, 16, 16);
  interiorCtx.fillStyle = "#5c3e1c";
  interiorCtx.fillRect(0, 0, 16, 2);
  interiorCtx.fillRect(0, 14, 16, 2);
  interiorCtx.fillRect(0, 0, 2, 16);
  interiorCtx.fillRect(14, 0, 2, 16);

  const [latchTex, latchCtx] = makeCanvas(4, 6);
  latchCtx.fillStyle = "#d4d4d8";
  latchCtx.fillRect(0, 0, 4, 6);
  latchCtx.fillStyle = "#facc15";
  latchCtx.fillRect(1, 1, 2, 4);

  const root = document.createElement("div");
  root.className = "mc-prop mc-chest";
  root.style.width = `${w}px`;
  root.style.height = `${baseH + lidH}px`;
  root.style.bottom = "0px";

  const baseBox = makeBox("mc-chest-base", w, baseH, d, {
    top: interiorTex,
    front: oakTex,
    back: oakTex,
    right: oakTex,
    left: oakTex,
    bottom: oakTex,
  });
  baseBox.style.left = "0px";
  baseBox.style.top = `${lidH}px`;
  root.appendChild(baseBox);

  const lid = makeBox("mc-chest-lid", w, lidH, d, {
    top: oakTex,
    front: oakTex,
    back: oakTex,
    right: oakTex,
    left: oakTex,
    bottom: interiorTex,
  });
  lid.style.left = "0px";
  lid.style.top = "0px";
  lid.style.transformOrigin = `50% 100% -${d / 2}px`;

  const latch = makeBox("mc-chest-latch", 8, 12, 4, {
    front: latchTex,
    back: latchTex,
    right: latchTex,
    left: latchTex,
    top: latchTex,
    bottom: latchTex,
  });
  latch.style.left = `${w / 2 - 4}px`;
  latch.style.top = `${lidH - 4}px`;
  latch.style.transform = `translateZ(${d / 2 + 2}px)`;
  lid.appendChild(latch);

  root.appendChild(lid);
  return { root, lid };
}

function buildDiamondPickaxeElement(): HTMLDivElement {
  const [canvas, ctx] = makeCanvas(16, 16);
  const rows = [
    ".....DDDDDD.....",
    "....DDAAAAAD....",
    "...DAA....AAD...",
    ".........WWAAD..",
    "........WW..AD..",
    ".......WW...AD..",
    "......WW....AD..",
    ".....WW......D..",
    "....WW..........",
    "...WW...........",
    "..WW............",
    ".WW.............",
    ".W..............",
    "................",
    "................",
    "................",
  ];
  paintGrid(ctx, rows, {
    D: "#0891b2",
    A: "#22d3ee",
    W: "#7c4a21",
  });
  // Slight highlight gleam on diamond blade
  ctx.fillStyle = "#a5f3fc";
  ctx.fillRect(6, 1, 2, 1);
  ctx.fillRect(10, 2, 1, 2);

  const el = document.createElement("div");
  el.className = "mc-pickaxe";
  el.style.width = "48px";
  el.style.height = "48px";
  el.style.backgroundImage = `url(${canvas.toDataURL("image/png")})`;
  el.style.display = "none";
  return el;
}

function buildGrassBlockElement(): { root: HTMLDivElement; crackEls: HTMLDivElement[] } {
  const size = 12 * RIG_PIXEL_UNIT; // 48
  const tex = buildGrassTextures();
  const root = makeBox("mc-grass-block", size, size, size, {
    top: tex.top,
    front: tex.side,
    back: tex.side,
    right: tex.side,
    left: tex.side,
    bottom: tex.bottom,
  });
  root.style.bottom = "0px";

  const crackTexes = buildCrackTextures();
  const crackEls = crackTexes.map((crackTex) => {
    const overlay = makeBox(
      "mc-crack-overlay",
      size + 1,
      size + 1,
      size + 1,
      {
        top: crackTex,
        front: crackTex,
        back: crackTex,
        right: crackTex,
        left: crackTex,
        bottom: crackTex,
      },
      { extraFaceClass: "mc-crack-face" },
    );
    overlay.style.left = "-0.5px";
    overlay.style.top = "-0.5px";
    overlay.style.display = "none";
    root.appendChild(overlay);
    return overlay;
  });

  return { root, crackEls };
}

function buildWorkbenchElement(): HTMLDivElement {
  const size = 12 * RIG_PIXEL_UNIT; // 48
  const tex = buildWorkbenchTextures();
  const root = makeBox("mc-workbench", size, size, size, {
    top: tex.top,
    front: tex.front,
    back: tex.side,
    right: tex.side,
    left: tex.side,
    bottom: tex.bottom,
  });
  root.style.bottom = "0px";
  return root;
}

function createParticlePool(parent: HTMLElement): ParticleSlot[] {
  const vectors: Array<[number, number, number]> = [
    [-18, -28, 8],
    [16, -34, -6],
    [-8, -40, -10],
    [22, -22, 10],
    [4, -30, 14],
  ];
  return vectors.map(([vx, vy, vz]) => {
    const el = document.createElement("div");
    el.className = "companion-particle";
    el.style.opacity = "0";
    parent.appendChild(el);
    return { el, vx, vy, vz };
  });
}

const PARTICLE_COLORS = {
  grass: ["#6bb03d", "#8b6343", "#4f892c", "#7a5539", "#74bd42"],
  badge: ["#22d3ee", "#facc15", "#e2e8f0", "#38bdf8", "#a5f3fc"],
  wood: ["#c99b68", "#986d42", "#e2e8f0", "#b48454", "#845d36"],
} as const;

export function createPropRig(stageHost: HTMLElement): PropRigHandles {
  stageHost.replaceChildren();

  const bedEl = buildBedElement();
  const { root: grassEl, crackEls } = buildGrassBlockElement();
  const workbenchEl = buildWorkbenchElement();
  const { root: chestEl, lid: chestLidEl } = buildChestElement();
  const pickaxeEl = buildDiamondPickaxeElement();

  const particleHost = document.createElement("div");
  particleHost.className = "mc-particle-host";
  const particles = createParticlePool(particleHost);

  bedEl.style.display = "none";
  grassEl.style.display = "none";
  workbenchEl.style.display = "none";
  chestEl.style.display = "none";

  stageHost.appendChild(bedEl);
  stageHost.appendChild(grassEl);
  stageHost.appendChild(workbenchEl);
  stageHost.appendChild(chestEl);
  stageHost.appendChild(particleHost);

  return {
    stageHost,
    bedEl,
    grassEl,
    crackEls,
    workbenchEl,
    chestEl,
    chestLidEl,
    pickaxeEl,
    particleHost,
    particles,
  };
}

export function attachHandheldProp(rHandMount: HTMLElement, handles: PropRigHandles): void {
  if (handles.pickaxeEl.parentElement !== rHandMount) {
    rHandMount.appendChild(handles.pickaxeEl);
  }
}

export function applyPropRenderState(
  handles: PropRigHandles,
  state: PropRenderState,
  rigScale: number,
  facing: 1 | -1,
): void {
  handles.stageHost.style.transform = `scale3d(${rigScale}, ${rigScale}, ${rigScale})`;

  handles.pickaxeEl.style.display = state.handheld === "diamond_pickaxe" ? "block" : "none";

  const showBed = state.kind === "bed" && state.appear > 0.01;
  handles.bedEl.style.display = showBed ? "block" : "none";
  if (showBed) {
    const slideX = (1 - state.appear) * -54 * facing;
    handles.bedEl.style.opacity = state.appear.toFixed(3);
    handles.bedEl.style.transform = `translate3d(${slideX.toFixed(1)}px, 0, -4px) rotateY(${facing === 1 ? 14 : 166}deg)`;
  }

  const sideOffset = (state.side || facing) * 58;
  const showGrass = state.kind === "grass" && state.appear > 0.01;
  handles.grassEl.style.display = showGrass ? "block" : "none";
  if (showGrass) {
    const dropY = (1 - state.appear) * 18;
    const s = (0.75 + state.appear * 0.25).toFixed(3);
    handles.grassEl.style.left = `${8 * RIG_PIXEL_UNIT - 24 + sideOffset}px`;
    handles.grassEl.style.opacity = state.appear.toFixed(3);
    handles.grassEl.style.transform = `translate3d(0, ${dropY.toFixed(1)}px, 6px) rotateY(${facing === 1 ? -18 : 18}deg) scale3d(${s}, ${s}, ${s})`;
    handles.crackEls.forEach((el, idx) => {
      el.style.display = idx === state.crackStage ? "block" : "none";
    });
  }

  const showBench = state.kind === "workbench" && state.appear > 0.01;
  handles.workbenchEl.style.display = showBench ? "block" : "none";
  if (showBench) {
    const dropY = (1 - state.appear) * 16;
    const s = (0.78 + state.appear * 0.22).toFixed(3);
    handles.workbenchEl.style.left = `${8 * RIG_PIXEL_UNIT - 24 + sideOffset}px`;
    handles.workbenchEl.style.opacity = state.appear.toFixed(3);
    handles.workbenchEl.style.transform = `translate3d(0, ${dropY.toFixed(1)}px, 6px) rotateY(${facing === 1 ? -16 : 16}deg) scale3d(${s}, ${s}, ${s})`;
  }

  const showChest = state.kind === "chest" && state.appear > 0.01;
  handles.chestEl.style.display = showChest ? "block" : "none";
  if (showChest) {
    const slideX = (1 - state.appear) * 28 * (state.side || facing);
    handles.chestEl.style.left = `${8 * RIG_PIXEL_UNIT - 24 + sideOffset}px`;
    handles.chestEl.style.opacity = state.appear.toFixed(3);
    handles.chestEl.style.transform = `translate3d(${slideX.toFixed(1)}px, 0, 8px) rotateY(${facing === 1 ? -22 : 22}deg)`;
    handles.chestLidEl.style.transform = `rotateX(${state.chestLidDeg.toFixed(1)}deg)`;
  }

  const showStageParticles =
    (state.kind === "grass" || state.kind === "workbench") &&
    state.appear > 0.5 &&
    state.particlePhase > 0.02;
  if (showStageParticles) {
    const palette = PARTICLE_COLORS[state.particleTheme];
    handles.particleHost.style.display = "block";
    handles.particleHost.style.left = `${8 * RIG_PIXEL_UNIT + sideOffset}px`;
    handles.particleHost.style.bottom = "32px";
    const p = state.particlePhase;
    handles.particles.forEach((slot, i) => {
      const x = slot.vx * p;
      const y = slot.vy * p + 26 * p * p;
      const z = slot.vz * p;
      slot.el.style.backgroundColor = palette[i % palette.length];
      slot.el.style.opacity = Math.max(0, 1 - p * 1.15).toFixed(2);
      slot.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px)`;
    });
  } else {
    handles.particleHost.style.display = "none";
  }
}
