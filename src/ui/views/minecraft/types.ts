import type { ModItem, ServerCatalog } from "../../../domain/catalogSchema.js";

export type McDetailTab = "overview" | "files" | "servers";

export type McOptionsSectionId = "general" | "appearance" | "display" | "companion" | "shortcuts";

export type McPopoverKind = "filter" | "sort" | null;

export type McBlockIconKind = "grass" | "copper" | "obsidian" | "moss" | "amethyst";

export type McPixelIconKind =
  | McBlockIconKind
  | "funnel"
  | "sort"
  | "gear"
  | "terminal"
  | "search"
  | "x";

export type McRailEntry =
  | {
      kind: "header";
      key: string;
      group: "mod" | "plugin";
      loader: string;
      count: number;
      collapsed: boolean;
    }
  | {
      kind: "mod";
      key: string;
      mod: ModItem;
      isPlugin: boolean;
    };

export interface McServerPresenceEntry {
  server: ServerCatalog;
  installed: boolean;
  isCurrent: boolean;
  installedMod: ModItem | null;
}
