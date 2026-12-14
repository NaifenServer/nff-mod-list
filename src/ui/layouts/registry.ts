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
  {
    id: "table",
    labelZh: "数据表格",
    labelEn: "Data Table",
    descZh: "高密度电子表格视图，支持列显隐、表头筛选与行内展开",
    descEn: "Dense spreadsheet view with column toggles, header filters, and expandable rows",
  },
  {
    id: "pixel",
    labelZh: "像素背包",
    labelEn: "Pixel Inventory",
    descZh: "Minecraft 物品栏像素风界面，支持分类标签与书本详情",
    descEn: "Minecraft-style pixel inventory UI with category tabs and book details",
  },
];
