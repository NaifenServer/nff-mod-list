export interface ParticleSlot {
  el: HTMLDivElement;
  vx: number;
  vy: number;
  vz: number;
}

export const STAGE_PARTICLE_VECTORS: ReadonlyArray<[number, number, number]> = [
  [-18, -28, 8],
  [16, -34, -6],
  [-8, -40, -10],
  [22, -22, 10],
  [4, -30, 14],
];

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

export const PARTICLE_COLORS = {
  grass: ["#6bb03d", "#8b6343", "#4f892c", "#7a5539", "#74bd42"],
  badge: ["#22d3ee", "#facc15", "#e2e8f0", "#38bdf8", "#a5f3fc"],
  wood: ["#c99b68", "#986d42", "#e2e8f0", "#b48454", "#845d36"],
} as const;
