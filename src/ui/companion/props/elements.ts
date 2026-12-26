import { RIG_PIXEL_UNIT } from "../rig/geometry.js";
import {
  CHEST_GRAIN_ROWS,
  CHEST_INTERIOR_PALETTE,
  CHEST_INTERIOR_ROWS,
  CHEST_LATCH_PALETTE,
  CHEST_LATCH_ROWS,
  CHEST_PALETTE,
  PICKAXE_PALETTE,
  PICKAXE_ROWS,
} from "./art.js";
import { makeBox, makeCanvas, paintGrid, shadeCanvas } from "./canvas.js";
import { buildCrackTextures, buildGrassTextures, buildWorkbenchTextures } from "./textures.js";

export function buildBedElement(): { root: HTMLDivElement; faces: HTMLDivElement[] } {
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

  // Horizontally mirrored side texture for the back face (under rotateY(180deg), left/right flip).
  const [backSideTex, backSideCtx] = makeCanvas(32, 6);
  backSideCtx.fillStyle = "#dc2626";
  backSideCtx.fillRect(0, 0, 22, 4);
  backSideCtx.fillStyle = "#f4f4f5";
  backSideCtx.fillRect(22, 0, 10, 4);
  backSideCtx.fillStyle = "#9c6b3b";
  backSideCtx.fillRect(0, 4, 32, 2);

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
    back: backSideTex,
    right: headEndTex,
    left: footEndTex,
    bottom: woodTex,
  });
  mattress.root.style.left = "0px";
  mattress.root.style.top = "0px";
  root.appendChild(mattress.root);

  const faces: HTMLDivElement[] = [...mattress.faces];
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
    leg.root.style.left = `${lx}px`;
    leg.root.style.top = `${mattressH}px`;
    leg.root.style.transform = `translateZ(${lz}px)`;
    root.appendChild(leg.root);
    faces.push(...leg.faces);
  }

  return { root, faces };
}

function buildChestPanelTex(h: number): HTMLCanvasElement {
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

export function buildChestElement(): {
  root: HTMLDivElement;
  lid: HTMLDivElement;
  faces: HTMLDivElement[];
} {
  const u = RIG_PIXEL_UNIT;
  // Vanilla 14x14x14 silhouette with 2:1 base-to-lid split and exact integer half-depth (24px)
  const w = 12 * u; // 48
  const d = 12 * u; // 48
  const baseH = 8 * u; // 32
  const lidH = 4 * u; // 16

  const topOakTex = buildChestPanelTex(14);
  const baseOakTex = buildChestPanelTex(9);
  const lidOakTex = buildChestPanelTex(5);

  const [interiorTex, interiorCtx] = makeCanvas(14, 14);
  paintGrid(interiorCtx, CHEST_INTERIOR_ROWS, CHEST_INTERIOR_PALETTE);

  const [latchTex, latchCtx] = makeCanvas(4, 7);
  paintGrid(latchCtx, CHEST_LATCH_ROWS, CHEST_LATCH_PALETTE);

  const root = document.createElement("div");
  root.className = "mc-prop mc-chest";
  root.style.width = `${w}px`;
  root.style.height = `${baseH + lidH}px`;
  root.style.left = "0px";
  root.style.bottom = "0px";
  root.style.transformOrigin = "50% 100% 0";

  const baseBox = makeBox("mc-chest-base", w, baseH, d, {
    top: interiorTex,
    front: baseOakTex,
    back: baseOakTex,
    right: baseOakTex,
    left: baseOakTex,
    bottom: topOakTex,
  });
  baseBox.root.style.left = "0px";
  baseBox.root.style.top = `${lidH}px`;
  root.appendChild(baseBox.root);

  const lid = makeBox("mc-chest-lid", w, lidH, d, {
    top: topOakTex,
    front: lidOakTex,
    back: lidOakTex,
    right: lidOakTex,
    left: lidOakTex,
    bottom: interiorTex,
  });
  lid.root.style.left = "0px";
  lid.root.style.top = "0px";
  lid.root.style.transformOrigin = `50% 100% -${d / 2}px`;

  const latch = makeBox("mc-chest-latch", 8, 14, 4, {
    front: latchTex,
    back: latchTex,
    right: latchTex,
    left: latchTex,
    top: latchTex,
    bottom: latchTex,
  });
  latch.root.style.left = `${w / 2 - 4}px`;
  latch.root.style.top = `${lidH - 6}px`;
  latch.root.style.transform = `translateZ(${d / 2 + 2}px)`;
  lid.root.appendChild(latch.root);

  root.appendChild(lid.root);
  return { root, lid: lid.root, faces: [...baseBox.faces, ...lid.faces, ...latch.faces] };
}

export function buildDiamondPickaxeElement(): { root: HTMLDivElement; layers: HTMLDivElement[] } {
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

  const el = document.createElement("div");
  el.className = "mc-pickaxe";
  el.style.width = "48px";
  el.style.height = "48px";
  el.style.display = "none";

  const layerDefs: ReadonlyArray<{ z: number; brightness: number }> = [
    { z: 1.5, brightness: 1.0 },
    { z: 0, brightness: 0.85 },
    { z: -1.5, brightness: 0.76 },
  ];
  const layers: HTMLDivElement[] = [];
  for (const layer of layerDefs) {
    const face = document.createElement("div");
    face.className = "mc-pickaxe-layer";
    const url = shadeCanvas(canvas, layer.brightness);
    if (url) face.style.backgroundImage = `url(${url})`;
    face.style.transform = `translateZ(${layer.z}px)`;
    el.appendChild(face);
    layers.push(face);
  }
  return { root: el, layers };
}

export function buildGrassBlockElement(): {
  root: HTMLDivElement;
  crackEls: HTMLDivElement[];
  faces: HTMLDivElement[];
} {
  const size = 13 * RIG_PIXEL_UNIT; // 52 (matches full-block crafting table scale)
  const tex = buildGrassTextures();
  const block = makeBox("mc-grass-block", size, size, size, {
    top: tex.top,
    front: tex.side,
    back: tex.side,
    right: tex.side,
    left: tex.side,
    bottom: tex.bottom,
  });
  block.root.style.left = "0px";
  block.root.style.bottom = "0px";
  block.root.style.transformOrigin = "50% 100% 0";

  const faces: HTMLDivElement[] = [...block.faces];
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
    overlay.root.style.left = "-0.5px";
    overlay.root.style.top = "-0.5px";
    overlay.root.style.display = "none";
    block.root.appendChild(overlay.root);
    faces.push(...overlay.faces);
    return overlay.root;
  });

  return { root: block.root, crackEls, faces };
}

export function buildWorkbenchElement(): { root: HTMLDivElement; faces: HTMLDivElement[] } {
  const size = 13 * RIG_PIXEL_UNIT; // 52 (counter/waist height)
  const tex = buildWorkbenchTextures();
  const box = makeBox("mc-workbench", size, size, size, {
    top: tex.top,
    front: tex.front,
    back: tex.front,
    right: tex.side,
    left: tex.side,
    bottom: tex.bottom,
  });
  box.root.style.left = "0px";
  box.root.style.bottom = "0px";
  box.root.style.transformOrigin = "50% 100% 0";
  return box;
}
