import { t, tp, translateSideRequirement } from "../i18n/messages.js";
import type { ModItem, ServerCatalog } from "./catalogSchema.js";
import { DEFAULT_LOCALE, type Locale } from "./locale.js";
import { getModLocalizedDescription } from "./localize/descriptions.js";
import { getModDisplayNames, getServerDisplayName } from "./localize/names.js";
import { isHybridServer } from "./serverConfig.js";

export function formatModTitle(mod: ModItem, locale: Locale): string {
  const names = getModDisplayNames(mod, locale);
  if (!names.secondary) return names.primary;
  return locale === "zh-CN"
    ? `${names.primary}(${names.secondary})`
    : `${names.primary} (${names.secondary})`;
}

export interface ExportOptions {
  includeMachineTranslation?: boolean;
}

export function formatExportDescription(
  mod: ModItem,
  locale: Locale,
  markdown = false,
  options?: ExportOptions,
): string {
  const description = (getModLocalizedDescription(mod, locale, options) ?? "")
    .replace(/\s+/g, " ")
    .trim();
  return markdown ? description.replace(/\\/g, "\\\\").replace(/\|/g, "\\|") : description;
}

export function formatExportText(
  server: ServerCatalog,
  mods: readonly ModItem[],
  locale: Locale = DEFAULT_LOCALE,
  options?: ExportOptions,
): string {
  const hybrid = isHybridServer(server);
  const serverName = getServerDisplayName(server, locale);
  const header = tp(
    locale,
    hybrid ? "export.textHeaderHybrid" : "export.textHeaderMods",
    mods.length,
    {
      serverName,
      loader: server.loader,
      mcVersion: server.mcVersion,
    },
  );
  const lines = mods.map((m, idx) => {
    const kindPrefix = hybrid
      ? `[${t(locale, m.kind === "plugin" ? "export.kindPlugin" : "export.kindMod")}] `
      : "";
    const description = formatExportDescription(m, locale, false, options);
    return `${idx + 1}. ${kindPrefix}${formatModTitle(m, locale)} — v${m.version} [${translateSideRequirement(m.side, locale)}]${description ? ` — ${description}` : ""}`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}

export function formatExportMarkdown(
  server: ServerCatalog,
  mods: readonly ModItem[],
  locale: Locale = DEFAULT_LOCALE,
  options?: ExportOptions,
): string {
  const hybrid = isHybridServer(server);
  const serverName = getServerDisplayName(server, locale);
  const colVersion = t(locale, "export.mdColVersion");
  const colSide = t(locale, "export.mdColSide");
  const colDescription = t(locale, "export.mdColDescription");
  const colLinks = t(locale, "export.mdColLinks");
  const header = hybrid
    ? `# ${serverName}(${server.loader} ${server.mcVersion})\n\n| ${t(locale, "export.mdColKind")} | ${t(locale, "export.mdColName")} | ${colVersion} | ${colSide} | ${colDescription} | ${colLinks} |\n| --- | --- | --- | --- | --- | --- |`
    : `# ${serverName}(${server.loader} ${server.mcVersion})\n\n| ${t(locale, "export.mdColModName")} | ${colVersion} | ${colSide} | ${colDescription} | ${colLinks} |\n| --- | --- | --- | --- | --- |`;
  const mcmodLabel = t(locale, "platform.mcmod");
  const localOnly = t(locale, "export.localOnly");
  const lines = mods.map((m) => {
    const links = [
      m.links.modrinth ? `[Modrinth](${m.links.modrinth})` : null,
      m.links.curseforge ? `[CurseForge](${m.links.curseforge})` : null,
      m.links.mcmod ? `[${mcmodLabel}](${m.links.mcmod})` : null,
    ]
      .filter(Boolean)
      .join(" / ");
    const sideLabel = translateSideRequirement(m.side, locale);
    const description = formatExportDescription(m, locale, true, options);
    if (hybrid) {
      const kindLabel = t(locale, m.kind === "plugin" ? "export.kindPlugin" : "export.kindMod");
      return `| ${kindLabel} | ${formatModTitle(m, locale)} | \`${m.version}\` | ${sideLabel} | ${description} | ${links || localOnly} |`;
    }
    return `| ${formatModTitle(m, locale)} | \`${m.version}\` | ${sideLabel} | ${description} | ${links || localOnly} |`;
  });
  return `${header}\n${lines.join("\n")}\n`;
}
