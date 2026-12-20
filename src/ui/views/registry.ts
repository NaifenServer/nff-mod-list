import type { PageView } from "../../domain/schema.js";
import type { MessageKey } from "../../i18n/index.js";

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
    id: "pixel",
    labelKey: "view.pixelLabel",
    descKey: "view.pixelDesc",
  },
];
