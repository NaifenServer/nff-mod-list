import { tick } from "svelte";
import type { Locale } from "../../domain/locale.js";
import { getPaletteKeyHints, serializeKeyHints } from "./keyHints.js";
import type { ActiveVariantRing, PaletteItem, PaletteKeyHint } from "./types.js";

interface PaletteHintSyncInput {
  locale: Locale;
  itemCount: number;
  selectedItem: PaletteItem | null;
  isMac: boolean;
  hasActiveVariants?: boolean;
  zeroMatchActionKind?: "exit-quotes" | "auto-quote" | null;
  hasOperatorTabFill?: boolean;
  canDeleteUnit?: boolean;
  isBlockedApply?: boolean;
}

/** Reactive session controller for palette selection, key hints, diagnostics pulse, and hover. */
export function createPaletteController() {
  let selectedId = $state("");
  let compactMeanings = $state(false);
  let diagPulse = $state(false);
  let stableHints = $state<PaletteKeyHint[]>([]);

  let lastHintsSig = "";
  let lastActiveVariantKey = "";
  let lastPointerPos = { x: -1, y: -1 };
  let diagPulseTimer: ReturnType<typeof setTimeout> | undefined;

  function resetOpen(): void {
    selectedId = "";
    compactMeanings = false;
    diagPulse = false;
    lastActiveVariantKey = "";
    lastPointerPos = { x: -1, y: -1 };
  }

  function clearDiagPulseTimer(): void {
    if (diagPulseTimer) {
      clearTimeout(diagPulseTimer);
      diagPulseTimer = undefined;
    }
  }

  function resetClosed(): void {
    selectedId = "";
    diagPulse = false;
    lastActiveVariantKey = "";
    lastHintsSig = "";
    stableHints = [];
    clearDiagPulseTimer();
  }

  /** Keeps selection valid, snapping to the active variant when a ring opens or switches. */
  function reconcileSelection(
    enabledItems: readonly PaletteItem[],
    activeVariantKey: string,
    activeVariants: ActiveVariantRing | null,
  ): void {
    if (activeVariantKey !== lastActiveVariantKey) {
      lastActiveVariantKey = activeVariantKey;
      if (activeVariants) {
        const activeOpt = activeVariants.variants[activeVariants.activeIdx];
        if (activeOpt) {
          selectedId = activeOpt.id;
          return;
        }
      }
    }
    if (enabledItems.length === 0) {
      if (selectedId !== "") selectedId = "";
      return;
    }
    if (!enabledItems.some((item) => item.id === selectedId)) {
      selectedId = enabledItems[0].id;
    }
  }

  /** Updates footer keybind hints only when accepted keys or labels actually change. */
  function syncHints(input: PaletteHintSyncInput): void {
    const nextHints = getPaletteKeyHints(input);
    const nextSig = serializeKeyHints(nextHints);
    if (nextSig !== lastHintsSig) {
      lastHintsSig = nextSig;
      stableHints = nextHints;
    }
  }

  function triggerDiagPulse(): void {
    diagPulse = false;
    clearDiagPulseTimer();
    void tick().then(() => {
      diagPulse = true;
      diagPulseTimer = setTimeout(() => {
        diagPulse = false;
        diagPulseTimer = undefined;
      }, 320);
    });
  }

  function select(id: string): void {
    selectedId = id;
  }

  function setCompactMeanings(value: boolean): void {
    compactMeanings = value;
  }

  function handleRowPointerMove(
    event: Pick<PointerEvent, "clientX" | "clientY">,
    item: PaletteItem,
  ): void {
    if (item.disabled) return;
    if (event.clientX === lastPointerPos.x && event.clientY === lastPointerPos.y) return;
    lastPointerPos = { x: event.clientX, y: event.clientY };
    selectedId = item.id;
  }

  return {
    get selectedId() {
      return selectedId;
    },
    get compactMeanings() {
      return compactMeanings;
    },
    get diagPulse() {
      return diagPulse;
    },
    get stableHints() {
      return stableHints;
    },
    resetOpen,
    resetClosed,
    reconcileSelection,
    syncHints,
    triggerDiagPulse,
    select,
    setCompactMeanings,
    handleRowPointerMove,
  };
}
