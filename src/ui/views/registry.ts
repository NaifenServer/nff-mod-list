import type { PageView } from "../../domain/appearance.js";
import type { MessageKey } from "../../i18n/messages.js";

export interface ViewOption {
  id: PageView;
  labelKey: MessageKey;
  descKey: MessageKey;
}

export const PAGE_VIEWS: readonly ViewOption[] = [
  {
    id: "list",
    labelKey: "view.listLabel",
    descKey: "view.listDesc",
  },
  {
    id: "table",
    labelKey: "view.tableLabel",
    descKey: "view.tableDesc",
  },
  {
    id: "minecraft",
    labelKey: "view.minecraftLabel",
    descKey: "view.minecraftDesc",
  },
];
