import type { ModItem, ServerCatalog } from "../../domain/shared/catalogSchema.js";
import {
  type CrossServerModEntry,
  formatCrossServerExportMarkdown,
  formatCrossServerExportText,
} from "../../domain/crossServer.js";
import { formatExportMarkdown, formatExportText } from "../../domain/exportFormat.js";
import type { Locale } from "../../i18n/locale.js";
import type { TranslatedDescMode } from "../../domain/userSettings.js";
import { t, tp } from "../../i18n/messages.js";
import type { CatalogMode } from "../../state/filter.svelte.js";
import type { ToastTone } from "../../state/toast.svelte.js";

function triggerDownload(filename: string, content: string, mimeType: string): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  URL.revokeObjectURL(url);
}

export interface CopyServerPortParams {
  server: ServerCatalog | null;
  locale: Locale;
  showToast: (message: string, tone?: ToastTone) => void;
}

export async function copyServerPort({
  server,
  locale,
  showToast,
}: CopyServerPortParams): Promise<boolean> {
  if (server?.port == null) return false;
  const portText = String(server.port);
  try {
    await navigator.clipboard.writeText(portText);
    showToast(t(locale, "toast.portCopied", { port: portText }));
    return true;
  } catch {
    showToast(t(locale, "toast.clipboardUnavailable"), "error");
    return false;
  }
}

export interface ExportFilteredParams {
  format: "markdown" | "text";
  modsOverride?: readonly ModItem[];
  activeMode: CatalogMode;
  filterViewResults: readonly CrossServerModEntry[];
  paletteQuery: string;
  locale: Locale;
  activeServer: ServerCatalog | null;
  filteredMods: readonly ModItem[];
  isActiveHybrid: boolean;
  translatedDesc: TranslatedDescMode;
  showToast: (message: string, tone?: ToastTone) => void;
}

export function exportFiltered(params: ExportFilteredParams): void {
  const exportOptions = { includeMachineTranslation: params.translatedDesc !== "off" };
  if (params.activeMode === "filter") {
    const rows = params.filterViewResults;
    if (params.format === "markdown") {
      const filename = "filter-view-mods.md";
      triggerDownload(
        filename,
        formatCrossServerExportMarkdown(rows, params.paletteQuery, params.locale, exportOptions),
        "text/markdown;charset=utf-8",
      );
      params.showToast(tp(params.locale, "toast.exported", rows.length, { filename }));
      return;
    }
    const filename = "filter-view-mods.txt";
    triggerDownload(
      filename,
      formatCrossServerExportText(rows, params.paletteQuery, params.locale, exportOptions),
      "text/plain;charset=utf-8",
    );
    params.showToast(tp(params.locale, "toast.exported", rows.length, { filename }));
    return;
  }

  const activeServer = params.activeServer;
  if (!activeServer) return;
  const rows = params.modsOverride ?? params.filteredMods;
  const toastKey = params.isActiveHybrid ? "toast.exported" : "toast.exportedMods";
  if (params.format === "markdown") {
    const filename = `${activeServer.id}-mods.md`;
    triggerDownload(
      filename,
      formatExportMarkdown(activeServer, rows, params.locale, exportOptions),
      "text/markdown;charset=utf-8",
    );
    params.showToast(tp(params.locale, toastKey, rows.length, { filename }));
    return;
  }

  const filename = `${activeServer.id}-mods.txt`;
  triggerDownload(
    filename,
    formatExportText(activeServer, rows, params.locale, exportOptions),
    "text/plain;charset=utf-8",
  );
  params.showToast(tp(params.locale, toastKey, rows.length, { filename }));
}
