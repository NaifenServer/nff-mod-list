export interface UserSelectStyleLike {
  userSelect?: string;
  webkitUserSelect?: string;
}

/**
 * Walks up from `el` to determine whether the nearest explicit `user-select`
 * value disables selection (`none`), honoring nested `text`/`all`/`contain` overrides.
 */
export function isNonSelectableElement<T extends { parentElement: T | null }>(
  el: T | null,
  getStyle: (target: T) => UserSelectStyleLike,
): boolean {
  let curr: T | null = el;
  while (curr) {
    const style = getStyle(curr);
    const val = (style.userSelect || style.webkitUserSelect || "").trim().toLowerCase();
    if (val === "none") return true;
    if (val === "text" || val === "all" || val === "contain") return false;
    curr = curr.parentElement;
  }
  return false;
}

export interface LineBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

type RectLike = Pick<DOMRect, "left" | "right" | "top" | "bottom" | "width" | "height">;

/**
 * Merges fragmented per-script client rects on the same visual line into one
 * normalized LineBox so mixed Latin + CJK selections have uniform vertical edges.
 */
export function normalizeSelectionLines(rects: Iterable<RectLike>): LineBox[] {
  const raw = Array.from(rects).filter((r) => r.width > 0.5 && r.height > 0.5);
  const lines: LineBox[] = [];

  for (const r of raw) {
    const midY = (r.top + r.bottom) / 2;
    const match = lines.find((l) => {
      if (midY >= l.top - 2 && midY <= l.bottom + 2) return true;
      const overlap = Math.min(l.bottom, r.bottom) - Math.max(l.top, r.top);
      const minHeight = Math.min(l.bottom - l.top, r.bottom - r.top);
      return minHeight > 0 && overlap > minHeight * 0.5;
    });

    if (match) {
      match.left = Math.min(match.left, r.left);
      match.right = Math.max(match.right, r.right);
      match.top = Math.min(match.top, r.top);
      match.bottom = Math.max(match.bottom, r.bottom);
    } else {
      lines.push({
        left: r.left,
        right: r.right,
        top: r.top,
        bottom: r.bottom,
      });
    }
  }

  return lines.sort((a, b) => a.top - b.top);
}

interface Point {
  x: number;
  y: number;
}

function fmt(n: number): string {
  return n.toFixed(2);
}

function traceRoundedPolygon(points: readonly Point[], radius: number): string {
  const n = points.length;
  if (n < 3) return "";

  const cleaned: Point[] = [];
  for (let i = 0; i < n; i += 1) {
    const p = points[i];
    if (!p) continue;
    const prev = cleaned[cleaned.length - 1];
    if (!prev || Math.abs(p.x - prev.x) > 0.25 || Math.abs(p.y - prev.y) > 0.25) {
      cleaned.push(p);
    }
  }
  while (cleaned.length > 2) {
    const firstPt = cleaned[0];
    const lastPt = cleaned[cleaned.length - 1];
    if (
      !firstPt ||
      !lastPt ||
      Math.abs(firstPt.x - lastPt.x) > 0.25 ||
      Math.abs(firstPt.y - lastPt.y) > 0.25
    ) {
      break;
    }
    cleaned.pop();
  }

  const m = cleaned.length;
  if (m < 3) return "";

  const d: string[] = [];
  for (let i = 0; i < m; i += 1) {
    const prev = cleaned[(i - 1 + m) % m];
    const curr = cleaned[i];
    const next = cleaned[(i + 1) % m];
    if (!prev || !curr || !next) continue;

    const dx1 = curr.x - prev.x;
    const dy1 = curr.y - prev.y;
    const len1 = Math.hypot(dx1, dy1);
    const dx2 = next.x - curr.x;
    const dy2 = next.y - curr.y;
    const len2 = Math.hypot(dx2, dy2);

    if (len1 < 0.1 || len2 < 0.1) continue;

    const r = Math.min(radius, len1 / 2, len2 / 2);
    const startX = curr.x - (dx1 / len1) * r;
    const startY = curr.y - (dy1 / len1) * r;
    const endX = curr.x + (dx2 / len2) * r;
    const endY = curr.y + (dy2 / len2) * r;

    if (d.length === 0) {
      d.push(`M${fmt(startX)},${fmt(startY)}`);
    } else {
      d.push(`L${fmt(startX)},${fmt(startY)}`);
    }
    d.push(`Q${fmt(curr.x)},${fmt(curr.y)} ${fmt(endX)},${fmt(endY)}`);
  }

  if (d.length === 0) return "";
  d.push("Z");
  return d.join(" ");
}

function buildGroupPath(group: readonly LineBox[], radius: number): string {
  const firstRaw = group[0];
  if (!firstRaw) return "";
  if (group.length === 1) {
    return traceRoundedPolygon(
      [
        { x: firstRaw.left, y: firstRaw.top },
        { x: firstRaw.right, y: firstRaw.top },
        { x: firstRaw.right, y: firstRaw.bottom },
        { x: firstRaw.left, y: firstRaw.bottom },
      ],
      radius,
    );
  }

  const snapped: LineBox[] = group.map((line) => ({ ...line }));
  for (let i = 0; i < snapped.length - 1; i += 1) {
    const curr = snapped[i];
    const next = snapped[i + 1];
    if (!curr || !next) continue;
    const midY = (curr.bottom + next.top) / 2;
    curr.bottom = midY;
    next.top = midY;
  }

  const first = snapped[0];
  const last = snapped[snapped.length - 1];
  if (!first || !last) return "";
  const points: Point[] = [
    { x: first.left, y: first.top },
    { x: first.right, y: first.top },
  ];

  for (let i = 0; i < snapped.length - 1; i += 1) {
    const curr = snapped[i];
    const next = snapped[i + 1];
    if (!curr || !next) continue;
    points.push({ x: curr.right, y: curr.bottom });
    if (Math.abs(next.right - curr.right) > 0.5) {
      points.push({ x: next.right, y: next.top });
    }
  }

  points.push({ x: last.right, y: last.bottom }, { x: last.left, y: last.bottom });

  for (let i = snapped.length - 1; i > 0; i -= 1) {
    const curr = snapped[i];
    const prev = snapped[i - 1];
    if (!curr || !prev) continue;
    points.push({ x: curr.left, y: curr.top });
    if (Math.abs(prev.left - curr.left) > 0.5) {
      points.push({ x: prev.left, y: prev.bottom });
    }
  }

  return traceRoundedPolygon(points, radius);
}

/**
 * Builds a single SVG path merging contiguous selection lines with rounded outer
 * corners and smooth concave inner fillets at step boundaries.
 */
export function buildSelectionPolygonPath(lines: readonly LineBox[], radius = 4): string {
  if (lines.length === 0) return "";

  const groups: LineBox[][] = [];
  for (const line of lines) {
    const current = groups[groups.length - 1];
    const prev = current?.[current.length - 1];
    const verticallyClose = prev !== undefined && line.top - prev.bottom <= 6;
    const horizontallyOverlaps =
      prev !== undefined && Math.min(prev.right, line.right) > Math.max(prev.left, line.left);

    if (current && verticallyClose && horizontallyOverlaps) {
      current.push(line);
    } else {
      groups.push([line]);
    }
  }

  return groups
    .map((group) => buildGroupPath(group, radius))
    .filter(Boolean)
    .join(" ");
}
