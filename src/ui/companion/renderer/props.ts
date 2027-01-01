import type { PropRenderState } from "../simulation/types.js";
import {
  buildChestInteriorTexture,
  buildChestLatchTexture,
  buildChestPanelTexture,
  buildCrackTextures,
  buildGrassTextures,
  buildPickaxeTexture,
  buildWorkbenchTextures,
  makeBox,
  makeCanvas,
  shadeCanvas,
} from "./propArt.js";
import { RIG_PIXEL_UNIT } from "./rig.js";

export interface ParticleSlot {
  el: HTMLDivElement;
  vx: number;
  vy: number;
  vz: number;
}

const STAGE_PARTICLE_VECTORS: ReadonlyArray<[number, number, number]> = [
  [-18, -28, 8],
  [16, -34, -6],
  [-8, -40, -10],
  [22, -22, 10],
  [4, -30, 14],
];

export const PARTICLE_COLORS = {
  grass: ["#6bb03d", "#8b6343", "#4f892c", "#7a5539", "#74bd42"],
  badge: ["#22d3ee", "#facc15", "#e2e8f0", "#38bdf8", "#a5f3fc"],
  wood: ["#c99b68", "#986d42", "#e2e8f0", "#b48454", "#845d36"],
} as const;

export function createParticlePool(
  parent: HTMLElement,
  vectors: ReadonlyArray<[number, number, number]>,
): ParticleSlot[] {
  return vectors.map(([vx, vy, vz]) => {
    const el = document.createElement("div");
    el.className = "companion-particle";
    el.style.opacity = "0";
    parent.appendChild(el);
    return { el, vx, vy, vz };
  });
}

export function updateParticlePool(
  pool: ParticleSlot[],
  palette: readonly string[],
  phase: number,
  gravity: number,
): void {
  const opacity = Math.max(0, 1 - phase * 1.15).toFixed(2);
  for (let i = 0; i < pool.length; i++) {
    const slot = pool[i];
    const x = slot.vx * phase;
    const y = slot.vy * phase + gravity * phase * phase;
    const z = slot.vz * phase;
    slot.el.style.backgroundColor = palette[i % palette.length];
    slot.el.style.opacity = opacity;
    slot.el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, ${z.toFixed(1)}px)`;
  }
}

function buildBedElement(): { root: HTMLDivElement; faces: HTMLDivElement[] } {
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

function buildChestElement(): {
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

  const topOakTex = buildChestPanelTexture(14);
  const baseOakTex = buildChestPanelTexture(9);
  const lidOakTex = buildChestPanelTexture(5);
  const interiorTex = buildChestInteriorTexture();
  const latchTex = buildChestLatchTexture();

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

function buildDiamondPickaxeElement(): { root: HTMLDivElement; layers: HTMLDivElement[] } {
  const canvas = buildPickaxeTexture();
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

function buildGrassBlockElement(): {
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

function buildWorkbenchElement(): { root: HTMLDivElement; faces: HTMLDivElement[] } {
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

export interface PropRigHandles {
  stageHost: HTMLElement;
  bedEl: HTMLDivElement;
  bedFaces: HTMLDivElement[];
  grassEl: HTMLDivElement;
  grassFaces: HTMLDivElement[];
  crackEls: HTMLDivElement[];
  workbenchEl: HTMLDivElement;
  workbenchFaces: HTMLDivElement[];
  chestEl: HTMLDivElement;
  chestFaces: HTMLDivElement[];
  chestLidEl: HTMLDivElement;
  pickaxeEl: HTMLDivElement;
  pickaxeLayers: HTMLDivElement[];
  particleHost: HTMLDivElement;
  particles: ParticleSlot[];
  lastPickaxeVisible: boolean;
  lastPickaxeOpacity: string;
  lastBedVisible: boolean;
  lastBedOpacity: string;
  lastGrassVisible: boolean;
  lastGrassOpacity: string;
  lastCrackStage: number;
  lastBenchVisible: boolean;
  lastBenchOpacity: string;
  lastChestVisible: boolean;
  lastChestOpacity: string;
  lastParticlesVisible: boolean;
}

function applyLeafFaceOpacity(faces: HTMLDivElement[], value: string): void {
  for (const face of faces) {
    face.style.opacity = value;
  }
}

export function createPropRig(stageHost: HTMLElement): PropRigHandles {
  stageHost.replaceChildren();

  const bed = buildBedElement();
  const grass = buildGrassBlockElement();
  const workbench = buildWorkbenchElement();
  const chest = buildChestElement();
  const pickaxe = buildDiamondPickaxeElement();

  const particleHost = document.createElement("div");
  particleHost.className = "mc-particle-host";
  particleHost.style.left = "0px";
  particleHost.style.bottom = "32px";
  particleHost.style.display = "none";
  const particles = createParticlePool(particleHost, STAGE_PARTICLE_VECTORS);

  bed.root.style.display = "none";
  grass.root.style.display = "none";
  workbench.root.style.display = "none";
  chest.root.style.display = "none";

  stageHost.appendChild(bed.root);
  stageHost.appendChild(grass.root);
  stageHost.appendChild(workbench.root);
  stageHost.appendChild(chest.root);
  stageHost.appendChild(particleHost);

  return {
    stageHost,
    bedEl: bed.root,
    bedFaces: bed.faces,
    grassEl: grass.root,
    grassFaces: grass.faces,
    crackEls: grass.crackEls,
    workbenchEl: workbench.root,
    workbenchFaces: workbench.faces,
    chestEl: chest.root,
    chestFaces: chest.faces,
    chestLidEl: chest.lid,
    pickaxeEl: pickaxe.root,
    pickaxeLayers: pickaxe.layers,
    particleHost,
    particles,
    lastPickaxeVisible: false,
    lastPickaxeOpacity: "",
    lastBedVisible: false,
    lastBedOpacity: "",
    lastGrassVisible: false,
    lastGrassOpacity: "",
    lastCrackStage: -1,
    lastBenchVisible: false,
    lastBenchOpacity: "",
    lastChestVisible: false,
    lastChestOpacity: "",
    lastParticlesVisible: false,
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

  // Apply fade opacity only on leaf faces (never on preserve-3d roots) to avoid 2D flattening.
  const fadeOpacity = state.appear >= 0.995 ? "" : state.appear.toFixed(3);

  const showPickaxe = state.handheld === "diamond_pickaxe" && state.appear > 0.01;
  if (showPickaxe !== handles.lastPickaxeVisible) {
    handles.pickaxeEl.style.display = showPickaxe ? "block" : "none";
    handles.lastPickaxeVisible = showPickaxe;
  }
  if (showPickaxe && fadeOpacity !== handles.lastPickaxeOpacity) {
    applyLeafFaceOpacity(handles.pickaxeLayers, fadeOpacity);
    handles.lastPickaxeOpacity = fadeOpacity;
  }

  const showBed = state.kind === "bed" && state.appear > 0.01;
  if (showBed !== handles.lastBedVisible) {
    handles.bedEl.style.display = showBed ? "block" : "none";
    handles.lastBedVisible = showBed;
  }
  if (showBed) {
    const slideX = (1 - state.appear) * -54 * facing;
    if (fadeOpacity !== handles.lastBedOpacity) {
      applyLeafFaceOpacity(handles.bedFaces, fadeOpacity);
      handles.lastBedOpacity = fadeOpacity;
    }
    handles.bedEl.style.transform = `translate3d(${slideX.toFixed(1)}px, 0, -4px) rotateY(${facing === 1 ? 14 : 166}deg)`;
  }

  const baseCenter = 8 * RIG_PIXEL_UNIT;
  const sideDir = state.side || facing;

  const showGrass = state.kind === "grass" && state.appear > 0.01;
  if (showGrass !== handles.lastGrassVisible) {
    handles.grassEl.style.display = showGrass ? "block" : "none";
    handles.lastGrassVisible = showGrass;
  }
  if (showGrass) {
    const grassX = baseCenter - 26 + sideDir * 44;
    const dropY = (1 - state.appear) * 14;
    const sNum = 0.8 + state.appear * 0.2;
    let sx = sNum.toFixed(3);
    let sy = sNum.toFixed(3);
    let jitter = 0;
    if (state.particlePhase > 0.01 && state.particlePhase < 0.35) {
      const hitPulse = Math.sin((state.particlePhase / 0.35) * Math.PI);
      sx = (sNum * (1 + 0.05 * hitPulse)).toFixed(3);
      sy = (sNum * (1 - 0.07 * hitPulse)).toFixed(3);
      jitter = Math.sin(state.particlePhase * 90) * 1.8 * hitPulse;
    }
    if (fadeOpacity !== handles.lastGrassOpacity) {
      applyLeafFaceOpacity(handles.grassFaces, fadeOpacity);
      handles.lastGrassOpacity = fadeOpacity;
    }
    handles.grassEl.style.transform = `translate3d(${(grassX + jitter).toFixed(1)}px, ${dropY.toFixed(1)}px, 28px) rotateY(${sideDir === 1 ? -38 : 38}deg) scale3d(${sx}, ${sy}, ${sx})`;
    if (state.crackStage !== handles.lastCrackStage) {
      handles.crackEls.forEach((el, idx) => {
        el.style.display = idx === state.crackStage ? "block" : "none";
      });
      handles.lastCrackStage = state.crackStage;
    }
  }

  const showBench = state.kind === "workbench" && state.appear > 0.01;
  if (showBench !== handles.lastBenchVisible) {
    handles.workbenchEl.style.display = showBench ? "block" : "none";
    handles.lastBenchVisible = showBench;
  }
  if (showBench) {
    const benchX = baseCenter - 26 + sideDir * 40;
    const dropY = (1 - state.appear) * 14;
    const s = (0.8 + state.appear * 0.2).toFixed(3);
    if (fadeOpacity !== handles.lastBenchOpacity) {
      applyLeafFaceOpacity(handles.workbenchFaces, fadeOpacity);
      handles.lastBenchOpacity = fadeOpacity;
    }
    handles.workbenchEl.style.transform = `translate3d(${benchX.toFixed(1)}px, ${dropY.toFixed(1)}px, 26px) rotateY(${sideDir === 1 ? -38 : 38}deg) scale3d(${s}, ${s}, ${s})`;
  }

  const showChest = state.kind === "chest" && state.appear > 0.01;
  if (showChest !== handles.lastChestVisible) {
    handles.chestEl.style.display = showChest ? "block" : "none";
    handles.lastChestVisible = showChest;
  }
  if (showChest) {
    const chestX = baseCenter - 24 + sideDir * 46;
    const dropY = (1 - state.appear) * 14;
    const s = (0.8 + state.appear * 0.2).toFixed(3);
    if (fadeOpacity !== handles.lastChestOpacity) {
      applyLeafFaceOpacity(handles.chestFaces, fadeOpacity);
      handles.lastChestOpacity = fadeOpacity;
    }
    handles.chestEl.style.transform = `translate3d(${chestX.toFixed(1)}px, ${dropY.toFixed(1)}px, 12px) rotateY(${sideDir === 1 ? -48 : 48}deg) scale3d(${s}, ${s}, ${s})`;
    handles.chestLidEl.style.transform = `rotateX(${state.chestLidDeg.toFixed(1)}deg)`;
  }

  const showStageParticles =
    (state.kind === "grass" || state.kind === "workbench") &&
    state.appear > 0.5 &&
    state.particlePhase > 0.02;
  if (showStageParticles !== handles.lastParticlesVisible) {
    handles.particleHost.style.display = showStageParticles ? "block" : "none";
    handles.lastParticlesVisible = showStageParticles;
  }
  if (showStageParticles) {
    if (state.kind === "workbench") {
      handles.particleHost.style.transform = `translate3d(${baseCenter + sideDir * 40}px, -22px, 26px)`;
    } else {
      handles.particleHost.style.transform = `translate3d(${baseCenter + sideDir * 44}px, -18px, 28px)`;
    }
    updateParticlePool(
      handles.particles,
      PARTICLE_COLORS[state.particleTheme],
      state.particlePhase,
      26,
    );
  }
}
