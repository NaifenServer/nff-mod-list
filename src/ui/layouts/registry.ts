import type { PageLayout } from "../../domain/schema.js";

export interface LayoutOption {
  id: PageLayout;
  labelZh: string;
  labelEn: string;
  descZh: string;
  descEn: string;
}

export const PAGE_LAYOUTS: readonly LayoutOption[] = [
  {
    id: "default",
    labelZh: "标准列表",
    labelEn: "Default List",
    descZh: "侧边栏筛选与虚拟滚动模组清单",
    descEn: "Sidebar filters with virtualized mod list",
  },
];
