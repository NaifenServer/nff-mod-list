export type ThemeMode = "light" | "dark" | "auto";
export const PAGE_VIEW_IDS = ["list", "table", "minecraft"] as const;
export type PageView = (typeof PAGE_VIEW_IDS)[number];

export function isPageView(value: string): value is PageView {
  return (PAGE_VIEW_IDS as readonly string[]).includes(value);
}

export function isDarkOnlyView(view: PageView): boolean {
  return view === "minecraft";
}

export function resolveEffectiveTheme(mode: ThemeMode, view: PageView): ThemeMode {
  return isDarkOnlyView(view) ? "dark" : mode;
}
