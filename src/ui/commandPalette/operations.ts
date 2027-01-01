import { getBestModLink } from "../shared/catalogPresentation.js";
import type { PaletteExecuteOp, PaletteItem, PaletteOpHost, PaletteOpOutcome } from "./types.js";

export function applyTabCompletion(item: PaletteItem): string | null {
  if (item.disabled || item.fillRule === "none") return null;
  return item.fillValue ?? null;
}

export function runPaletteOp(op: PaletteExecuteOp, host: PaletteOpHost): PaletteOpOutcome {
  switch (op.type) {
    case "fill":
      return { type: "fill", nextInput: op.nextInput, caret: op.caret };
    case "action":
      switch (op.action) {
        case "reset-filters":
          host.resetFilters();
          break;
        case "copy-port":
          void host.copyServerPort();
          break;
        case "export-txt":
          host.exportFiltered("text");
          break;
        case "export-markdown":
          host.exportFiltered("markdown");
          break;
        case "open-settings":
          host.openSettings();
          break;
        case "cycle-theme":
          host.cycleTheme();
          break;
      }
      return { type: "done", close: true };
    case "apply-query":
      host.applyQuery(op.query);
      return { type: "done", close: true };
    case "open-mod":
      host.openExternal(getBestModLink(op.mod).url);
      return { type: "done", close: true };
  }
}
