export type InkSlice = readonly [x: number, topFromLine: number, bottomFromLine: number];

export function around(slices: readonly InkSlice[], reach: number): [number, number] {
  let from = Infinity;
  let to = -Infinity;
  for (const [x, top, bottom] of slices) {
    const far = Math.max(0, top, -bottom);
    if (far >= reach) continue;
    const half = Math.sqrt(reach * reach - far * far);
    from = Math.min(from, x - half);
    to = Math.max(to, x + half);
  }
  return [from, to];
}

export function subtractBlockedIntervals(
  lineFrom: number,
  lineTo: number,
  blocked: readonly (readonly [number, number])[],
  minPiece: number,
): Array<[number, number]> {
  if (lineTo <= lineFrom) return [];

  const valid = blocked
    .filter(([from, to]) => Number.isFinite(from) && Number.isFinite(to) && to > from)
    .map(([from, to]): [number, number] => [Math.max(lineFrom, from), Math.min(lineTo, to)])
    .filter(([from, to]) => to > from)
    .sort((a, b) => a[0] - b[0]);

  const merged: Array<[number, number]> = [];
  for (const interval of valid) {
    const last = merged[merged.length - 1];
    if (last && interval[0] <= last[1]) {
      last[1] = Math.max(last[1], interval[1]);
    } else {
      merged.push([interval[0], interval[1]]);
    }
  }

  const pieces: Array<[number, number]> = [];
  let cursor = lineFrom;

  for (const [from, to] of merged) {
    if (from - cursor >= minPiece) {
      pieces.push([cursor, from]);
    }
    cursor = Math.max(cursor, to);
  }

  if (lineTo - cursor >= minPiece) {
    pieces.push([cursor, lineTo]);
  }

  return pieces;
}

export function shouldDropUnder(
  pieces: readonly (readonly [number, number])[],
  totalWidth: number,
): boolean {
  if (totalWidth <= 0) return false;
  let remaining = 0;
  for (const [from, to] of pieces) {
    remaining += Math.max(0, to - from);
  }
  return remaining <= totalWidth * 0.25;
}

function fmt(n: number): string {
  return n.toFixed(2);
}

export function buildSolidUnderlinePath(
  pieces: readonly (readonly [number, number])[],
  y: number,
  thick: number,
): string {
  const r = thick / 2;
  const parts: string[] = [];

  for (const [rawFrom, rawTo] of pieces) {
    const from = rawFrom + r;
    const to = rawTo - r;
    if (to < from) continue;
    parts.push(
      `M${fmt(from)},${fmt(y - r)}`,
      `L${fmt(to)},${fmt(y - r)}`,
      `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(to)},${fmt(y + r)}`,
      `L${fmt(from)},${fmt(y + r)}`,
      `A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(from)},${fmt(y - r)}`,
      "Z",
    );
  }

  return parts.join(" ");
}

export function buildWavyUnderlinePath(
  pieces: readonly (readonly [number, number])[],
  y: number,
  thick: number,
  amp: number,
): string {
  const r = thick / 2;
  const safeAmp = Math.max(amp, r);
  const parts: string[] = [];

  for (const [rawFrom, rawTo] of pieces) {
    const from = rawFrom + r;
    const to = rawTo - r;
    const span = to - from;
    if (span <= r) continue;

    const targetHalfWave = Math.max(safeAmp * 2.2, 3);
    const halfWaves = Math.max(2, Math.round(span / targetHalfWave));
    const step = span / halfWaves;

    const topPts: string[] = [];
    const bottomPts: string[] = [];

    for (let i = 0; i <= halfWaves; i += 1) {
      const x = from + i * step;
      const midX = x - step / 2;
      const dir = i % 2 === 1 ? -1 : 1;
      const cy = y + dir * safeAmp;
      if (i === 0) {
        topPts.push(`M${fmt(from)},${fmt(y - r)}`);
      } else {
        topPts.push(`Q${fmt(midX)},${fmt(cy - r)} ${fmt(x)},${fmt(y - r)}`);
      }
    }

    bottomPts.push(`A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(to)},${fmt(y + r)}`);
    for (let i = halfWaves; i >= 1; i -= 1) {
      const xPrev = from + (i - 1) * step;
      const midX = xPrev + step / 2;
      const dir = i % 2 === 1 ? -1 : 1;
      const cy = y + dir * safeAmp;
      bottomPts.push(`Q${fmt(midX)},${fmt(cy + r)} ${fmt(xPrev)},${fmt(y + r)}`);
    }
    bottomPts.push(`A${fmt(r)},${fmt(r)} 0 0 1 ${fmt(from)},${fmt(y - r)}`, "Z");

    parts.push(...topPts, ...bottomPts);
  }

  return parts.join(" ");
}
