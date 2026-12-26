import { RIG_PIXEL_UNIT } from "../rig/geometry.js";
import type { PropRenderState } from "../types.js";
import {
  buildBedElement,
  buildChestElement,
  buildDiamondPickaxeElement,
  buildGrassBlockElement,
  buildWorkbenchElement,
} from "./elements.js";
import {
  createParticlePool,
  PARTICLE_COLORS,
  type ParticleSlot,
  STAGE_PARTICLE_VECTORS,
  updateParticlePool,
} from "./particles.js";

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
