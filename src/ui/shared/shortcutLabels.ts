export const SHORTCUT_KEY_LABELS = {
  navigate: ["↑", "↓"],
  tab: "Tab",
  reverseTab: "⇧Tab",
  enter: "Enter",
  escape: "Esc",
} as const;

export function paletteShortcutLabel(isMac: boolean): string {
  return isMac ? "⌘K" : "Ctrl K";
}

export function deleteUnitShortcutLabel(isMac: boolean): string {
  return isMac ? "⌥⌫" : "Ctrl+⌫";
}

export function undoRedoShortcutLabel(isMac: boolean): string {
  return isMac ? "⌘Z / ⌘⇧Z" : "Ctrl+Z / Ctrl+Shift+Z";
}
