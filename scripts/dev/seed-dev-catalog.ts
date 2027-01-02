import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import type { ModItem, PublishedCatalog, ServerCatalog } from "../../src/domain/shared/catalogSchema.js";

const DEFAULT_GENERATED_AT = "2026-01-01T00:00:00.000Z";
const REPO_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const FIXTURE_SEED = 0x5eedc0de;

// Keep a local copy of src/domain CANONICAL_CATEGORY_KEYS so plain Node runs this script.
const CANONICAL_CATEGORY_KEYS = [
  "technology",
  "utility",
  "library",
  "mobs",
  "optimization",
  "storage",
  "magic",
  "adventure",
  "worldgen",
  "decoration",
  "food",
  "equipment",
  "management",
  "social",
  "game-mechanics",
  "cursed",
  "economy",
  "minigame",
  "transportation",
  "addons",
] as const;

const SIDE_VALUES: ModItem["side"][] = [
  "server_only",
  "both_required",
  "client_optional",
  "client_only",
  "unknown",
];

const SIDE_DETAILS: Record<ModItem["side"], string> = {
  server_only: "仅服务端需要安装",
  both_required: "服务端与客户端均需安装",
  client_optional: "客户端可选安装",
  client_only: "仅客户端需要安装",
  unknown: "端侧要求尚未确认",
};

interface EntryTemplate {
  modId: string;
  nameEn: string;
  nameZh: string | null;
  version: string;
  description: string;
}

const MOD_TEMPLATES: EntryTemplate[] = [
  {
    modId: "jei",
    nameEn: "Just Enough Items",
    nameZh: "物品管理器",
    version: "19.21.0.247",
    description: "在物品栏界面查看合成配方与物品用途。",
  },
  {
    modId: "create",
    nameEn: "Create",
    nameZh: "机械动力",
    version: "6.0.6",
    description: "以齿轮、传送带与流体为核心的机械自动化模组。",
  },
  {
    modId: "spark",
    nameEn: "Spark",
    nameZh: null,
    version: "1.10.53",
    description: "服务端性能采样与卡顿诊断工具。",
  },
  {
    modId: "jade",
    nameEn: "Jade",
    nameZh: "玉",
    version: "15.12.0",
    description: "显示准星所指方块与实体的信息浮窗。",
  },
  {
    modId: "mysterycrate",
    nameEn: "Mystery Crate",
    nameZh: null,
    version: "2.3.0",
    description: "添加随机奖励箱的事件模组。",
  },
];

const PLUGIN_TEMPLATES: EntryTemplate[] = [
  {
    modId: "essentialsx",
    nameEn: "EssentialsX",
    nameZh: "基础插件",
    version: "2.21.0",
    description: "传送、家园、经济与权限等基础服务器管理功能。",
  },
  {
    modId: "luckperms",
    nameEn: "LuckPerms",
    nameZh: "权限管理",
    version: "5.4.102",
    description: "细粒度权限组与继承规则管理。",
  },
  {
    modId: "worldedit",
    nameEn: "WorldEdit",
    nameZh: "世界编辑",
    version: "7.3.8",
    description: "大规模地形编辑与建筑辅助工具。",
  },
];

interface ServerSpec {
  id: string;
  name: string;
  loader: string;
  loaders?: ServerCatalog["loaders"];
  mcVersion: string;
  port: number | null;
  modCount: number;
  pluginCount: number;
}

const SERVER_SPECS: ServerSpec[] = [
  {
    id: "dev-stardust-hybrid",
    name: "星尘生存服 / Stardust Survival",
    loader: "NeoForge",
    loaders: [
      { kind: "mod", name: "NeoForge" },
      { kind: "plugin", name: "Paper" },
    ],
    mcVersion: "1.21.1",
    port: 25565,
    modCount: 70,
    pluginCount: 55,
  },
  {
    id: "dev-create-workshop",
    name: "机械工坊 / Create Workshop",
    loader: "Fabric",
    mcVersion: "1.21.1",
    port: null,
    modCount: 112,
    pluginCount: 0,
  },
  {
    id: "dev-plugin-hub",
    name: "插件大厅 / Plugin Hub",
    loader: "Paper",
    mcVersion: "1.21.1",
    port: 25566,
    modCount: 0,
    pluginCount: 118,
  },
  {
    id: "dev-sky-nexus",
    name: "天空枢纽 / Sky Nexus",
    loader: "Fabric",
    loaders: [
      { kind: "mod", name: "Fabric" },
      { kind: "plugin", name: "Paper" },
    ],
    mcVersion: "1.21.1",
    port: 25567,
    modCount: 64,
    pluginCount: 48,
  },
  {
    id: "dev-tech-sandbox",
    name: "科技沙盒 / Tech Sandbox",
    loader: "Forge",
    mcVersion: "1.20.1",
    port: null,
    modCount: 106,
    pluginCount: 0,
  },
  {
    id: "dev-bungee-lobby",
    name: "大厅节点 / Lobby Node",
    loader: "Paper",
    mcVersion: "1.21.1",
    port: 25568,
    modCount: 0,
    pluginCount: 130,
  },
];

function mulberry32(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function searchFallbacks(query: string): ModItem["searchFallbacks"] {
  const q = encodeURIComponent(query);
  return {
    modrinth: `https://www.modrinth.com/mods?q=${q}`,
    curseforge: `https://www.curseforge.com/minecraft/search?class=mc-mods&search=${q}`,
    mcmod: `https://search.mcmod.cn/s?key=${q}`,
  };
}

function mod(entry: {
  id: string;
  modId: string;
  filename: string;
  nameEn: string;
  nameZh?: string | null;
  version: string;
  side: ModItem["side"];
  sideDetail: string;
  description?: string | null;
  categories: string[];
  kind?: ModItem["kind"];
  loader?: string;
}): ModItem {
  return {
    id: entry.id,
    modId: entry.modId,
    filename: entry.filename,
    source: "server",
    kind: entry.kind ?? "mod",
    loader: entry.loader,
    nameZh: entry.nameZh ?? null,
    nameEn: entry.nameEn,
    version: entry.version,
    side: entry.side,
    sideDetail: entry.sideDetail,
    iconUrl: null,
    description: entry.description ?? null,
    categories: entry.categories,
    links: { modrinth: null, curseforge: null, mcmod: null },
    searchFallbacks: searchFallbacks(entry.modId),
  };
}

function pickCategories(next: () => number): string[] {
  const categories: string[] = [];
  const count = 1 + Math.floor(next() * 2);
  while (categories.length < count) {
    const category = CANONICAL_CATEGORY_KEYS[Math.floor(next() * CANONICAL_CATEGORY_KEYS.length)];
    if (!categories.includes(category)) {
      categories.push(category);
    }
  }
  return categories;
}

function buildServer(spec: ServerSpec, now: string, next: () => number): ServerCatalog {
  const slug = spec.id.replace(/^dev-/, "");
  const entries: ModItem[] = [];

  const appendEntries = (
    templates: EntryTemplate[],
    count: number,
    marker: "m" | "p",
    kind: ModItem["kind"],
  ) => {
    for (let i = 0; i < count; i += 1) {
      const template = templates[i % templates.length] ?? templates[0];
      if (!template) {
        return;
      }
      const suffix = `${slug}-${marker}${i + 1}`;
      const side = SIDE_VALUES[Math.floor(next() * SIDE_VALUES.length)] ?? "unknown";
      entries.push(
        mod({
          id: `${template.modId}-${suffix}`,
          modId: `dev-${template.modId}-${suffix}`,
          filename: `${template.modId}-${suffix}-${template.version}.jar`,
          nameEn: `${template.nameEn} ${i + 1}`,
          nameZh: template.nameZh ? `${template.nameZh} ${i + 1}` : null,
          version: template.version,
          side,
          sideDetail: SIDE_DETAILS[side],
          description: template.description,
          categories: pickCategories(next),
          kind,
          loader: kind === "plugin" ? "Paper" : spec.loader,
        }),
      );
    }
  };

  appendEntries(MOD_TEMPLATES, spec.modCount, "m", "mod");
  appendEntries(PLUGIN_TEMPLATES, spec.pluginCount, "p", "plugin");

  return {
    id: spec.id,
    name: spec.name,
    loader: spec.loader,
    ...(spec.loaders ? { loaders: spec.loaders } : {}),
    mcVersion: spec.mcVersion,
    port: spec.port,
    lastSyncedAt: now,
    mods: entries,
  };
}

export function createDevCatalogFixture(now = DEFAULT_GENERATED_AT): PublishedCatalog {
  const next = mulberry32(FIXTURE_SEED);
  const servers = SERVER_SPECS.map((spec) => buildServer(spec, now, next));

  return {
    schemaVersion: 1,
    generatedAt: now,
    servers,
  };
}

async function main(): Promise<void> {
  const verbose = process.argv.includes("-v") || process.argv.includes("--verbose");
  const outPath = path.join(REPO_ROOT, "public", "catalog.example.json");
  await fs.mkdir(path.dirname(outPath), { recursive: true });
  const fixture = createDevCatalogFixture();
  await fs.writeFile(outPath, `${JSON.stringify(fixture, null, 2)}\n`, "utf8");
  const entries = fixture.servers.reduce((total, server) => total + server.mods.length, 0);
  if (verbose) {
    console.log(
      `[seeded] wrote dev catalog fixture (${fixture.servers.length} servers, ${entries} entries) to ${outPath}`,
    );
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
