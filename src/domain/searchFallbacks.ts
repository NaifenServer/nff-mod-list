import type { EntryKind, ModItem, SearchFallbacks } from "./catalogSchema.js";
import { getModLocalizedName } from "./localize/names.js";

export function buildSearchFallbacks(
  nameEn: string,
  nameZh: string | null,
  kind: EntryKind = "mod",
): SearchFallbacks {
  const qEn = encodeURIComponent(nameEn);
  const qZh = encodeURIComponent(nameZh ?? nameEn);
  return {
    modrinth:
      kind === "plugin"
        ? `https://modrinth.com/plugins?q=${qEn}`
        : `https://modrinth.com/mods?q=${qEn}`,
    curseforge: `https://www.curseforge.com/minecraft/search?search=${qEn}`,
    mcmod: `https://search.mcmod.cn/s?key=${qZh}`,
  };
}

export function getModSearchFallbacks(
  mod: Pick<ModItem, "modId" | "nameEn" | "nameZh" | "kind">,
): SearchFallbacks {
  return buildSearchFallbacks(
    getModLocalizedName(mod, "en"),
    getModLocalizedName(mod, "zh-CN"),
    mod.kind,
  );
}
