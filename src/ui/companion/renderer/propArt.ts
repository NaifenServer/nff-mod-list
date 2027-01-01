import { FACE_BRIGHTNESS, type FaceName, getBoxFaceGeometries, shadeImageDataRgb } from "./rig.js";

const GRASS_TOP_PALETTE: Record<string, string> = {
  a: "#6ab23a",
  b: "#5ea332",
  c: "#78bf44",
  d: "#53912b",
  h: "#82c94c",
};

const GRASS_TOP_ROWS: ReadonlyArray<string> = [
  "abchabdcabchabdc",
  "bcdaabchbcdaabch",
  "hbcadbcahbcadbca",
  "dabchabdcabchabd",
  "abchbcdaabchbcda",
  "cabahbcadbcahbca",
  "bcdadabchabdcabd",
  "hbcabchabdcabcha",
  "abdcabchbcdaabch",
  "bcahbcadbcaahbca",
  "dabchabdcabchabd",
  "chabdcabchbcdaab",
  "bcdaabchbcahbcad",
  "hbcadbcadabchabd",
  "abchabdcabchbcda",
  "cabahbcahbcadbca",
];

const GRASS_DIRT_PALETTE: Record<string, string> = {
  a: "#8c623d",
  b: "#7b5434",
  c: "#9b6e46",
  d: "#6b482b",
  p: "#9e958a",
};

const GRASS_BOTTOM_ROWS: ReadonlyArray<string> = [
  "abcaabdcabcaabdc",
  "bdacbcabbdacbcab",
  "cabaabpdcabaabdc",
  "abdcabcaabdcabca",
  "bcabbdacbcabbdac",
  "abpdcabaabdccaba",
  "cababdacbdacbdac",
  "abcaabdcabcaabpd",
  "bdacbcabbdacbcab",
  "cabaabdccabaabdc",
  "abdcabcaabdcabca",
  "bcabbdacbcabbdac",
  "abpdcabaabdcabca",
  "cabaabdcabpdcaba",
  "bdacbcabbdacbcab",
  "abcaabdcabcaabdc",
];

const GRASS_SIDE_OVERHANG: ReadonlyArray<number> = [3, 4, 3, 2, 4, 5, 3, 2, 3, 4, 5, 3, 2, 3, 4, 3];

const CRACK_STAGES: Array<{
  dark: Array<[number, number]>;
  light: Array<[number, number]>;
}> = [
  {
    dark: [
      [7, 7],
      [8, 7],
      [7, 8],
      [8, 8],
      [6, 6],
      [9, 8],
    ],
    light: [
      [8, 6],
      [6, 8],
    ],
  },
  {
    dark: [
      [5, 5],
      [6, 6],
      [7, 7],
      [8, 7],
      [8, 8],
      [9, 9],
      [10, 10],
      [9, 7],
      [10, 6],
      [6, 9],
      [5, 10],
      [7, 5],
    ],
    light: [
      [6, 5],
      [9, 8],
      [7, 9],
      [10, 7],
    ],
  },
  {
    dark: [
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
      [9, 7],
      [10, 6],
      [11, 5],
      [6, 9],
      [5, 10],
      [4, 11],
      [7, 4],
      [7, 3],
      [8, 11],
      [8, 12],
      [4, 8],
      [11, 8],
    ],
    light: [
      [4, 4],
      [6, 5],
      [9, 8],
      [10, 7],
      [7, 9],
      [5, 9],
      [8, 4],
      [7, 11],
    ],
  },
  {
    dark: [
      [1, 2],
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
      [13, 13],
      [9, 7],
      [10, 6],
      [11, 5],
      [12, 4],
      [13, 3],
      [6, 9],
      [5, 10],
      [4, 11],
      [3, 12],
      [2, 13],
      [7, 1],
      [7, 2],
      [7, 3],
      [7, 4],
      [7, 5],
      [8, 10],
      [8, 11],
      [8, 12],
      [8, 13],
      [8, 14],
      [2, 8],
      [3, 8],
      [4, 8],
      [10, 8],
      [11, 8],
      [12, 8],
      [13, 8],
    ],
    light: [
      [2, 2],
      [4, 4],
      [6, 5],
      [9, 8],
      [10, 7],
      [12, 5],
      [7, 9],
      [5, 9],
      [3, 11],
      [8, 3],
      [7, 12],
      [3, 7],
      [11, 7],
    ],
  },
];

const WORKBENCH_PLANK_ROWS: ReadonlyArray<string> = [
  "abacabadabacabac",
  "badabacabadabaca",
  "cabacabadabacaba",
  "ssssssssssssssss",
  "badabacabadabaca",
  "abacabadabacabac",
  "dacabadabacabada",
  "ssssssssssssssss",
  "abacabadabacabac",
  "cabacabadabacaba",
  "badabacabadabaca",
  "ssssssssssssssss",
  "dacabadabacabada",
  "abacabadabacabac",
  "badabacabadabaca",
  "ssssssssssssssss",
];

const WORKBENCH_OAK_PALETTE: Record<string, string> = {
  a: "#c7a66b",
  b: "#ba995e",
  c: "#d1b278",
  d: "#ae8c52",
  s: "#967742",
};

const WORKBENCH_TOP_ROWS: ReadonlyArray<string> = [
  "EEDTTTTTTTTTTDEE",
  "EKOooooooooooOKE",
  "DOooooooooooooOD",
  "TooGGGGGGGGGGooT",
  "TooGhgGhgGhgGooT",
  "TooGggGggGggGooT",
  "TooGGGGGGGGGGooT",
  "TooGhgGhgGhgGooT",
  "TooGggGggGggGooT",
  "TooGGGGGGGGGGooT",
  "TooGhgGhgGhgGooT",
  "TooGggGggGggGooT",
  "TooGGGGGGGGGGooT",
  "DOooooooooooooOD",
  "EKOooooooooooOKE",
  "EEDTTTTTTTTTTDEE",
];

const WORKBENCH_TOP_PALETTE: Record<string, string> = {
  E: "#3e220f",
  D: "#4b2c15",
  K: "#c19d62",
  O: "#d0ad72",
  T: "#b86420",
  o: "#c8722a",
  G: "#4e2c14",
  g: "#c47635",
  h: "#d28440",
};

const WORKBENCH_FRONT_ROWS: ReadonlyArray<string> = [
  "..DDDDDDDDDDDD..",
  "...DDDDDDDDDD...",
  "....dPPd........",
  ".....PP.........",
  ".....PP..HHHH...",
  "..w..PP..H..H...",
  "..w..PP..H..H...",
  "..w..PP..HHHH...",
  "..w..PP..BBBB...",
  ".iIi.PP..BBBB...",
  ".III.PP..BBB....",
  ".III.PP..BBB....",
  ".....PP...BB....",
  ".....PP...bb....",
  ".....PP...bb....",
  ".....PP.........",
];

const WORKBENCH_FRONT_PALETTE: Record<string, string> = {
  D: "#4b2c15",
  d: "#3e220f",
  P: "#4e2c14",
  w: "#6b4322",
  I: "#94a3b8",
  i: "#cbd5e1",
  H: "#4d2b13",
  B: "#b8c4d0",
  b: "#dce4ec",
};

const WORKBENCH_SIDE_ROWS: ReadonlyArray<string> = [
  "..DDDDDDDDDDDD..",
  "...DDDDDDDDDD...",
  "........dPPd....",
  ".........PP.....",
  ".........PP.....",
  "....w.w..PP.....",
  "....w.w..PP.....",
  "....w.w..PP.....",
  "....w.w..PP.....",
  "....MiM..PP.....",
  ".....M...PP.....",
  "....iMi..PP.....",
  "....i.i..PP.....",
  ".........PP.....",
  ".........PP.....",
  ".........PP.....",
];

const WORKBENCH_SIDE_PALETTE: Record<string, string> = {
  D: "#4b2c15",
  d: "#3e220f",
  P: "#4e2c14",
  w: "#6b4322",
  M: "#8e9cab",
  i: "#cbd5e1",
};

const CHEST_PALETTE: Record<string, string> = {
  E: "#2a1c0b",
  R: "#7b4d15",
  r: "#6c4110",
  a: "#b67822",
  b: "#c6862a",
  c: "#a3681b",
  d: "#915b15",
  h: "#d09134",
};

const CHEST_GRAIN_ROWS: ReadonlyArray<string> = [
  "abchbabcadbcab",
  "cadabchbcabacd",
  "bcabacdbabcahb",
  "dabcbachbdabca",
  "abchbabcadbcab",
  "bcabacdbabcahb",
  "cadabchbcabacd",
  "dabcbachbdabca",
  "abchbabcadbcab",
  "bcabacdbabcahb",
  "cadabchbcabacd",
  "dabcbachbdabca",
];

const CHEST_INTERIOR_ROWS: ReadonlyArray<string> = [
  "RRRRRRRRRRRRRR",
  "RrrrrrrrrrrrrR",
  "RrDDDDDDDDDDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDddddddddDrR",
  "RrDDDDDDDDDDrR",
  "RrrrrrrrrrrrrR",
  "RRRRRRRRRRRRRR",
];

const CHEST_INTERIOR_PALETTE: Record<string, string> = {
  R: "#543616",
  r: "#3e260e",
  D: "#211408",
  d: "#180e05",
};

const CHEST_LATCH_ROWS: ReadonlyArray<string> = [
  "LLmm",
  "LmmS",
  "mmSS",
  "mKSS",
  "mKSS",
  "mSSD",
  "SDDD",
];

const CHEST_LATCH_PALETTE: Record<string, string> = {
  L: "#d8dde3",
  m: "#c2c8cf",
  S: "#9ba2aa",
  D: "#6f767e",
  K: "#3c4047",
};

const PICKAXE_ROWS: ReadonlyArray<string> = [
  "................",
  "....OOOOOO......",
  "...OCCGGCCO.....",
  "...OAAOOAAwO....",
  "....OO..OwwAO...",
  ".......OwW.ACO..",
  "......OwW..AGO..",
  ".....OwW...AGO..",
  "....OwW....ACO..",
  "...OwW.....OAO..",
  "..OwW.......O...",
  ".OwW............",
  ".OWO............",
  ".O..............",
  "................",
  "................",
];

const PICKAXE_PALETTE: Record<string, string> = {
  O: "#134e63",
  A: "#06b6d4",
  C: "#22d3ee",
  G: "#67e8f9",
  W: "#4a2c11",
  w: "#7c4a21",
  s: "#a16634",
};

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

function paintGrid(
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

export function buildGrassTextures(): {
  top: HTMLCanvasElement;
  side: HTMLCanvasElement;
  bottom: HTMLCanvasElement;
} {
  const [top, tctx] = makeCanvas(16, 16);
  paintGrid(tctx, GRASS_TOP_ROWS, GRASS_TOP_PALETTE);

  const [bottom, bctx] = makeCanvas(16, 16);
  paintGrid(bctx, GRASS_BOTTOM_ROWS, GRASS_DIRT_PALETTE);

  const [side, sctx] = makeCanvas(16, 16);
  sctx.drawImage(bottom, 0, 0);
  for (let x = 0; x < 16; x++) {
    const h = GRASS_SIDE_OVERHANG[x];
    for (let y = 0; y < h; y++) {
      if (y === 0) {
        sctx.fillStyle = (x + 1) % 3 === 0 ? "#78bf44" : "#6ab23a";
      } else if (y === h - 1) {
        sctx.fillStyle = "#497f26";
      } else {
        sctx.fillStyle = (x * 3 + y) % 2 === 0 ? "#6ab23a" : "#5ea332";
      }
      sctx.fillRect(x, y, 1, 1);
    }
    if (h < 16) {
      sctx.fillStyle = "#634126";
      sctx.fillRect(x, h, 1, 1);
    }
  }

  return { top, side, bottom };
}

export function buildCrackTextures(): HTMLCanvasElement[] {
  return CRACK_STAGES.map(({ dark, light }) => {
    const [c, ctx] = makeCanvas(16, 16);
    ctx.fillStyle = "rgba(16, 16, 16, 0.78)";
    for (const [x, y] of dark) {
      ctx.fillRect(x, y, 1, 1);
    }
    ctx.fillStyle = "rgba(255, 255, 255, 0.14)";
    for (const [x, y] of light) {
      ctx.fillRect(x, y, 1, 1);
    }
    return c;
  });
}

export function buildWorkbenchTextures(): {
  top: HTMLCanvasElement;
  front: HTMLCanvasElement;
  side: HTMLCanvasElement;
  bottom: HTMLCanvasElement;
} {
  const [bottom, bctx] = makeCanvas(16, 16);
  paintGrid(bctx, WORKBENCH_PLANK_ROWS, WORKBENCH_OAK_PALETTE);

  const [top, tctx] = makeCanvas(16, 16);
  paintGrid(tctx, WORKBENCH_TOP_ROWS, WORKBENCH_TOP_PALETTE);

  // Saw + hammer face with light oak planks, dark overhang, vertical support pillar, no dark bottom bar
  const [front, fctx] = makeCanvas(16, 16);
  fctx.drawImage(bottom, 0, 0);
  paintGrid(fctx, WORKBENCH_FRONT_ROWS, WORKBENCH_FRONT_PALETTE);

  // Shears/pliers side face matching planks, dark top overhang, and vertical pillar
  const [side, sctx] = makeCanvas(16, 16);
  sctx.drawImage(bottom, 0, 0);
  paintGrid(sctx, WORKBENCH_SIDE_ROWS, WORKBENCH_SIDE_PALETTE);

  return { top, front, side, bottom };
}

export function buildChestPanelTexture(h: number): HTMLCanvasElement {
  const [tex, ctx] = makeCanvas(14, h);
  const rows: string[] = [];
  for (let y = 0; y < h; y++) {
    if (y === 0 || y === h - 1) {
      rows.push("EEEEEEEEEEEEEE");
    } else if (h > 5 && (y === 1 || y === h - 2)) {
      rows.push("ERrrrrrrrrrrRE");
    } else {
      const inner = CHEST_GRAIN_ROWS[
        (y + CHEST_GRAIN_ROWS.length - 2) % CHEST_GRAIN_ROWS.length
      ].slice(0, 10);
      rows.push(`ER${inner}RE`);
    }
  }
  paintGrid(ctx, rows, CHEST_PALETTE);
  return tex;
}

export function buildChestInteriorTexture(): HTMLCanvasElement {
  const [tex, ctx] = makeCanvas(14, 14);
  paintGrid(ctx, CHEST_INTERIOR_ROWS, CHEST_INTERIOR_PALETTE);
  return tex;
}

export function buildChestLatchTexture(): HTMLCanvasElement {
  const [tex, ctx] = makeCanvas(4, 7);
  paintGrid(ctx, CHEST_LATCH_ROWS, CHEST_LATCH_PALETTE);
  return tex;
}

export function buildPickaxeTexture(): HTMLCanvasElement {
  const [canvas, ctx] = makeCanvas(16, 16);
  paintGrid(ctx, PICKAXE_ROWS, PICKAXE_PALETTE);
  // Bright gleam and handle highlights along diagonal shaft (1,14) -> (12,3)
  ctx.fillStyle = "#cffafe";
  ctx.fillRect(6, 2, 2, 1);
  ctx.fillRect(11, 5, 1, 2);
  ctx.fillStyle = "#a16634";
  ctx.fillRect(10, 4, 1, 1);
  ctx.fillRect(8, 6, 1, 1);
  ctx.fillRect(6, 8, 1, 1);
  ctx.fillRect(4, 10, 1, 1);
  ctx.fillRect(2, 12, 1, 1);
  ctx.fillStyle = "#4a2c11";
  ctx.fillRect(1, 14, 1, 1);
  ctx.fillRect(12, 3, 1, 1);
  return canvas;
}
