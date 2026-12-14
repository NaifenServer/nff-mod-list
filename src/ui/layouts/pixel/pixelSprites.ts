import type { EntryKind, ModItem, SideRequirement, UiLanguage } from "../../../domain/schema.js";

export interface PixelRect {
  x: number;
  y: number;
  w: number;
  fill: string;
}

export interface SpritePalette {
  outline: string;
  dark: string;
  base: string;
  light: string;
  accent: string;
}

export const SIDE_RARITY_META: Record<
  SideRequirement,
  { color: string; pipBg: string; labelZh: string; labelEn: string }
> = {
  both_required: {
    color: "#55FFFF",
    pipBg: "#55FFFF",
    labelZh: "服务端/客户端",
    labelEn: "Server & Client",
  },
  server_only: {
    color: "#55FF55",
    pipBg: "#55FF55",
    labelZh: "仅服务端",
    labelEn: "Server Only",
  },
  client_optional: {
    color: "#FF55FF",
    pipBg: "#FF55FF",
    labelZh: "客户端可选",
    labelEn: "Client Optional",
  },
  client_only: {
    color: "#FFAA00",
    pipBg: "#FFAA00",
    labelZh: "仅客户端",
    labelEn: "Client Only",
  },
  unknown: {
    color: "#AAAAAA",
    pipBg: "#AAAAAA",
    labelZh: "未知端侧",
    labelEn: "Unknown",
  },
};

export function getSideRarityLabel(side: SideRequirement, language: UiLanguage): string {
  return language === "en" ? SIDE_RARITY_META[side].labelEn : SIDE_RARITY_META[side].labelZh;
}

const MINERAL_PALETTES: readonly SpritePalette[] = [
  { outline: "#111A22", dark: "#1E7F8C", base: "#35CBD9", light: "#9EF7FF", accent: "#FFFFFF" },
  { outline: "#0E1D12", dark: "#146B2E", base: "#2EC455", light: "#8BFF9E", accent: "#E4FFE9" },
  { outline: "#24190A", dark: "#9A6814", base: "#DDA32B", light: "#FFE26A", accent: "#FFF7C2" },
  { outline: "#220A0A", dark: "#8C1A1A", base: "#D93636", light: "#FF7878", accent: "#FFD1D1" },
  { outline: "#1C0F24", dark: "#6B3091", base: "#A95AE0", light: "#DF9EFF", accent: "#F7E3FF" },
  { outline: "#0E1529", dark: "#1D449B", base: "#3B74E3", light: "#87B5FF", accent: "#DCEBFF" },
  { outline: "#24120B", dark: "#8E4322", base: "#D47342", light: "#FFA97A", accent: "#FFE1CC" },
  { outline: "#181A1F", dark: "#5E646F", base: "#9DA4B2", light: "#DCE2ED", accent: "#FFFFFF" },
];

type SpriteTemplateKey =
  | "gear"
  | "potion"
  | "chest"
  | "bolt"
  | "wrench"
  | "book"
  | "sword"
  | "block"
  | "scroll"
  | "gem";

const SPRITE_TEMPLATES: Record<SpriteTemplateKey, readonly string[]> = {
  gear: [
    "......OOOO......",
    "......O32O......",
    "..OO..O21O..OO..",
    ".O32O.O21O.O21O.",
    ".O232OOOOOO212O.",
    "..O2332222112O..",
    "OOO232OOOO211OOO",
    "O3322O....O1121O",
    "O2211O....O1111O",
    "OOO212OOOO111OOO",
    "..O2111111111O..",
    ".O212OOOOOO112O.",
    ".O11O.O21O.O11O.",
    "..OO..O11O..OO..",
    "......O11O......",
    "......OOOO......",
  ],
  potion: [
    "......OOOO......",
    ".....O4444O.....",
    ".....O1111O.....",
    "......O32O......",
    "......O21O......",
    ".....O3221O.....",
    "....O342211O....",
    "...O34222211O...",
    "...O32243211O...",
    "...O22334211O...",
    "...O22222211O...",
    "...O12222111O...",
    "....O111111O....",
    ".....OOOOOO.....",
    "................",
    "................",
  ],
  chest: [
    "................",
    "..OOOOOOOOOOOO..",
    ".O333333333321O.",
    ".O322222222211O.",
    ".O322222222211O.",
    ".OOOOOOOOOOOOOO.",
    ".O2222O44O1111O.",
    ".O2222O41O1111O.",
    ".O2222OOOO1111O.",
    ".O221111111111O.",
    ".O211111111111O.",
    ".O111111111111O.",
    ".O111111111111O.",
    "..OOOOOOOOOOOO..",
    "................",
    "................",
  ],
  bolt: [
    "........OOOOO...",
    ".......O3443O...",
    "......O34332O...",
    ".....O34322O....",
    "....O34322O.....",
    "...O34322OOOO...",
    "..O332224432O...",
    "..O222113421O...",
    "...OOOO2321O....",
    "......O321O.....",
    ".....O321O......",
    "....O321O.......",
    "...O211O........",
    "...O11O.........",
    "...OOO..........",
    "................",
  ],
  wrench: [
    ".........OOOO...",
    "........O332O...",
    ".......O32O.....",
    ".......O22O.OO..",
    ".......O22OO32O.",
    "........O23321O.",
    ".......O33221O..",
    "......O3321OO...",
    ".....O3221O.....",
    "....O3221O......",
    "...O3221O.......",
    "..O3221O........",
    ".O3421O.........",
    ".O221O..........",
    "..OOO...........",
    "................",
  ],
  book: [
    "....OOOOOOOOO...",
    "...O333333321O..",
    "..O3444444321O..",
    "..O3222422211O..",
    "..O3224442211O..",
    "..O3222422211O..",
    "..O3222222211O..",
    "..O3222222211O..",
    "..O3222222211O..",
    "..O2222222111O..",
    "..O2111111111O..",
    "..O1OOOOOOOOOO..",
    "..O1444444441O..",
    "...OOOOOOOOOO...",
    "................",
    "................",
  ],
  sword: [
    "...........OOOO.",
    "..........O343O.",
    ".........O3432O.",
    "........O3432O..",
    ".......O3432O...",
    "......O3432O....",
    "..OO.O3432O.....",
    "..O3OO432O......",
    "...O3232O.......",
    "...O2132O.......",
    "..O21O21O.......",
    ".O32O.OO........",
    ".O11O...........",
    "O42O............",
    "OOO.............",
    "................",
  ],
  block: [
    "......OOOO......",
    "....OO3443OO....",
    "..OO33344333OO..",
    ".O333333333322O.",
    ".O322233332221O.",
    ".O22O222222O11O.",
    ".O2222O22O2111O.",
    ".O22222OO11111O.",
    ".O22122OO11211O.",
    ".O11112OO11111O.",
    ".O111122211111O.",
    "..OO11222111OO..",
    "....OO1111OO....",
    "......OOOO......",
    "................",
    "................",
  ],
  scroll: [
    "....OOOOOOOOO...",
    "...O443333344O..",
    "...O322222223O..",
    "....OO34443OO...",
    ".....O32221O....",
    ".....O34321O....",
    ".....O32421O....",
    ".....O32241O....",
    ".....O32221O....",
    ".....O24441O....",
    ".....O22211O....",
    "....OO22211OO...",
    "...O432222234O..",
    "...O111111111O..",
    "....OOOOOOOOO...",
    "................",
  ],
  gem: [
    ".....OOOOOO.....",
    "...OO334433OO...",
    "..O3443333221O..",
    ".O343334432211O.",
    ".O333344442211O.",
    ".O233334432111O.",
    ".O223333322111O.",
    "..O2222222111O..",
    "...O22222111O...",
    "....O122111O....",
    ".....O1111O.....",
    "......O11O......",
    ".......OO.......",
    "................",
    "................",
    "................",
  ],
};

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i += 1) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

function chooseTemplate(
  kind: EntryKind,
  categories: readonly string[],
  hash: number,
): SpriteTemplateKey {
  if (kind === "plugin") return hash % 3 === 0 ? "chest" : "scroll";
  for (const cat of categories) {
    if (cat === "科技" || cat === "红石") return "gear";
    if (cat === "魔法") return "potion";
    if (cat === "仓储") return "chest";
    if (cat === "性能优化") return "bolt";
    if (cat === "实用工具" || cat === "管理") return "wrench";
    if (cat === "前置库") return "book";
    if (cat === "冒险" || cat === "装备" || cat === "生物") return "sword";
    if (cat === "世界生成" || cat === "装饰") return "block";
  }
  const fallbackPool: readonly SpriteTemplateKey[] = [
    "gem",
    "block",
    "book",
    "gear",
    "potion",
    "wrench",
    "bolt",
    "chest",
  ];
  return fallbackPool[hash % fallbackPool.length];
}

function compileGrid(grid: readonly string[], palette: SpritePalette): PixelRect[] {
  const colorByChar: Record<string, string> = {
    O: palette.outline,
    "1": palette.dark,
    "2": palette.base,
    "3": palette.light,
    "4": palette.accent,
  };
  const rects: PixelRect[] = [];
  for (let y = 0; y < grid.length; y += 1) {
    const row = grid[y];
    let x = 0;
    while (x < row.length) {
      const ch = row[x];
      const fill = colorByChar[ch];
      if (!fill) {
        x += 1;
        continue;
      }
      let w = 1;
      while (x + w < row.length && row[x + w] === ch) {
        w += 1;
      }
      rects.push({ x, y, w, fill });
      x += w;
    }
  }
  return rects;
}

const spriteCache = new Map<string, PixelRect[]>();

export function getModPixelSprite(
  mod: Pick<ModItem, "modId" | "kind" | "categories" | "nameEn">,
): PixelRect[] {
  const key = `${mod.kind}:${mod.modId}:${mod.categories[0] ?? ""}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const hash = fnv1aHash(mod.modId || mod.nameEn);
  const templateKey = chooseTemplate(mod.kind, mod.categories, hash);
  const paletteIndex = mod.kind === "plugin" ? 4 + (hash % 2) : hash % MINERAL_PALETTES.length;
  const rects = compileGrid(SPRITE_TEMPLATES[templateKey], MINERAL_PALETTES[paletteIndex]);
  spriteCache.set(key, rects);
  return rects;
}

export function getCategoryPixelSprite(category: string): PixelRect[] {
  const key = `cat:${category}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;

  const map: Record<string, { tpl: SpriteTemplateKey; pal: number }> = {
    全部: { tpl: "gem", pal: 0 },
    科技: { tpl: "gear", pal: 2 },
    实用工具: { tpl: "wrench", pal: 7 },
    前置库: { tpl: "book", pal: 6 },
    性能优化: { tpl: "bolt", pal: 1 },
    仓储: { tpl: "chest", pal: 2 },
    魔法: { tpl: "potion", pal: 4 },
    冒险: { tpl: "sword", pal: 0 },
    装备: { tpl: "sword", pal: 7 },
    生物: { tpl: "potion", pal: 1 },
    世界生成: { tpl: "block", pal: 1 },
    装饰: { tpl: "block", pal: 6 },
    管理: { tpl: "scroll", pal: 4 },
    游戏机制: { tpl: "gear", pal: 3 },
    交通: { tpl: "bolt", pal: 2 },
    食物: { tpl: "potion", pal: 3 },
    经济: { tpl: "gem", pal: 2 },
    社交: { tpl: "scroll", pal: 5 },
    整活: { tpl: "gem", pal: 3 },
    小游戏: { tpl: "sword", pal: 2 },
    附属模组: { tpl: "book", pal: 0 },
  };
  const cfg = map[category] ?? {
    tpl: "block" as SpriteTemplateKey,
    pal: fnv1aHash(category) % MINERAL_PALETTES.length,
  };
  const rects = compileGrid(SPRITE_TEMPLATES[cfg.tpl], MINERAL_PALETTES[cfg.pal]);
  spriteCache.set(key, rects);
  return rects;
}

export function getServerPixelSprite(serverId: string, isHybrid: boolean): PixelRect[] {
  const key = `srv:${serverId}:${isHybrid ? 1 : 0}`;
  const cached = spriteCache.get(key);
  if (cached) return cached;
  const hash = fnv1aHash(serverId);
  const tpl: SpriteTemplateKey = isHybrid ? "chest" : "block";
  const pal = isHybrid ? 4 : hash % 4;
  const rects = compileGrid(SPRITE_TEMPLATES[tpl], MINERAL_PALETTES[pal]);
  spriteCache.set(key, rects);
  return rects;
}
