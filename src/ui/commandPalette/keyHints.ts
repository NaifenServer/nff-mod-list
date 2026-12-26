import type { Locale } from "../../domain/locale.js";
import { t } from "../../i18n/messages.js";
import { deleteUnitShortcutLabel, SHORTCUT_KEY_LABELS } from "../shared/shortcutLabels.js";
import type { PaletteItem, PaletteKeyHint, ZeroMatchAction } from "./types.js";

export function getPaletteKeyHints(input: {
  locale: Locale;
  itemCount: number;
  selectedItem: PaletteItem | null;
  isMac: boolean;
  hasActiveVariants?: boolean;
  zeroMatchActionKind?: ZeroMatchAction["kind"] | null;
  hasOperatorTabFill?: boolean;
  canDeleteUnit?: boolean;
  isBlockedApply?: boolean;
}): PaletteKeyHint[] {
  const { locale, zeroMatchActionKind } = input;
  const hints: PaletteKeyHint[] = [];

  if (input.itemCount > 1) {
    hints.push({
      id: "navigate",
      keys: [...SHORTCUT_KEY_LABELS.navigate],
      label: t(locale, "palette.hintNavigate"),
    });
  }

  if (input.hasActiveVariants) {
    hints.push({
      id: "autocomplete",
      keys: [SHORTCUT_KEY_LABELS.tab, SHORTCUT_KEY_LABELS.reverseTab],
      label: t(locale, "palette.hintSwitchVariant"),
    });
  } else if (zeroMatchActionKind === "exit-quotes") {
    hints.push({
      id: "autocomplete",
      keys: [SHORTCUT_KEY_LABELS.tab],
      label: t(locale, "palette.hintExitQuotes"),
    });
  } else if (
    zeroMatchActionKind === "auto-quote" ||
    input.hasOperatorTabFill ||
    (input.selectedItem && !input.selectedItem.disabled && input.selectedItem.fillRule !== "none")
  ) {
    hints.push({
      id: "autocomplete",
      keys: [SHORTCUT_KEY_LABELS.tab],
      label: t(locale, "palette.hintFill"),
    });
  }

  const wouldApply =
    zeroMatchActionKind != null ||
    input.selectedItem?.execute.type === "apply-query" ||
    input.selectedItem?.id === "apply-query";
  if (input.isBlockedApply && (!input.selectedItem || input.selectedItem.disabled || wouldApply)) {
    hints.push({
      id: "execute",
      keys: [SHORTCUT_KEY_LABELS.enter],
      label: t(locale, "palette.hintJumpToError"),
    });
  } else if (zeroMatchActionKind != null) {
    hints.push({
      id: "execute",
      keys: [SHORTCUT_KEY_LABELS.enter],
      label: t(locale, "palette.hintApply"),
    });
  } else if (input.selectedItem && !input.selectedItem.disabled) {
    let label = t(locale, "palette.hintRun");
    switch (input.selectedItem.kind) {
      case "filter-facet":
      case "sort-field":
        label = t(locale, "palette.hintOpen");
        break;
      case "filter-value":
      case "sort-direction":
      case "variant":
      case "filter-fallback":
        label = t(locale, "palette.hintApply");
        break;
      case "mod":
        label = t(locale, "palette.hintOpenLink");
        break;
      case "action":
        label = t(
          locale,
          input.selectedItem.id === "apply-query" ? "palette.hintApply" : "palette.hintRun",
        );
        break;
    }
    hints.push({
      id: "execute",
      keys: [SHORTCUT_KEY_LABELS.enter],
      label,
    });
  }

  if (input.canDeleteUnit) {
    hints.push({
      id: "delete-unit",
      keys: [deleteUnitShortcutLabel(input.isMac)],
      label: t(locale, "palette.hintDeleteUnit"),
    });
  }

  hints.push({
    id: "close",
    keys: [SHORTCUT_KEY_LABELS.escape],
    label: t(locale, "palette.hintExit"),
  });

  return hints;
}

export function serializeKeyHints(hints: readonly PaletteKeyHint[]): string {
  return hints.map((h) => `${h.id}:${h.keys.join("+")}:${h.label}`).join("|");
}
