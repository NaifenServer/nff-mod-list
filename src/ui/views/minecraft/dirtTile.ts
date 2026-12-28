let cachedDirtTile: string | null = null;

export function getDirtTileDataUrl(): string | null {
  if (cachedDirtTile !== null) return cachedDirtTile;
  if (typeof document === "undefined") return null;
  const canvas = document.createElement("canvas");
  canvas.width = 16;
  canvas.height = 16;
  const ctx = canvas.getContext("2d");
  if (!ctx) return null;

  const palette = ["#6e4e35", "#5d402b", "#4d3523", "#7a583c", "#422c1d", "#866244", "#553a26"];
  let seed = 1337;
  const rand = (): number => {
    seed = (seed * 16807) % 2147483647;
    return (seed - 1) / 2147483646;
  };
  for (let y = 0; y < 16; y += 1) {
    for (let x = 0; x < 16; x += 1) {
      ctx.fillStyle = palette[Math.floor(rand() * palette.length)];
      ctx.fillRect(x, y, 1, 1);
    }
  }
  const accents: ReadonlyArray<readonly [number, number, string]> = [
    [2, 3, "#967151"],
    [11, 5, "#382518"],
    [6, 12, "#8d6848"],
    [14, 13, "#382518"],
    [4, 9, "#3a2719"],
    [9, 2, "#967151"],
  ];
  for (const [x, y, color] of accents) {
    ctx.fillStyle = color;
    ctx.fillRect(x, y, 1, 1);
  }
  cachedDirtTile = `url(${canvas.toDataURL("image/png")})`;
  return cachedDirtTile;
}
