import type { PageLayout } from "../../domain/schema.js";
import type { MessageKey } from "../../i18n/index.js";

export interface LayoutOption {
  id: PageLayout;
  labelKey: MessageKey;
  descKey: MessageKey;
}

export const PAGE_LAYOUTS: readonly LayoutOption[] = [
  {
    id: "default",
    labelKey: "layout.defaultLabel",
    descKey: "layout.defaultDesc",
  },
  {
    id: "table",
    labelKey: "layout.tableLabel",
    descKey: "layout.tableDesc",
  },
  {
    id: "pixel",
    labelKey: "layout.pixelLabel",
    descKey: "layout.pixelDesc",
  },
];
