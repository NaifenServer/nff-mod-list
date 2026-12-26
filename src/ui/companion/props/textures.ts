import {
  CRACK_STAGES,
  GRASS_BOTTOM_ROWS,
  GRASS_DIRT_PALETTE,
  GRASS_SIDE_OVERHANG,
  GRASS_TOP_PALETTE,
  GRASS_TOP_ROWS,
  WORKBENCH_FRONT_PALETTE,
  WORKBENCH_FRONT_ROWS,
  WORKBENCH_OAK_PALETTE,
  WORKBENCH_PLANK_ROWS,
  WORKBENCH_SIDE_PALETTE,
  WORKBENCH_SIDE_ROWS,
  WORKBENCH_TOP_PALETTE,
  WORKBENCH_TOP_ROWS,
} from "./art.js";
import { makeCanvas, paintGrid } from "./canvas.js";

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
