type PopoverElement = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

export function showPopoverSafe(el: HTMLElement): void {
  try {
    (el as PopoverElement).showPopover?.();
  } catch {
    // Ignore when already open or before polyfill finishes upgrading.
  }
}

export function promotePopoverSafe(el: HTMLElement): void {
  try {
    const pop = el as PopoverElement;
    if (typeof pop.showPopover === "function") {
      if (el.matches(":popover-open")) {
        pop.hidePopover?.();
      }
      pop.showPopover();
    }
  } catch {
    // Fallback to fixed z-index positioning when Popover API is unavailable.
  }
}

export function hidePopoverSafe(el: HTMLElement): void {
  try {
    const pop = el as PopoverElement;
    if (typeof pop.hidePopover === "function" && el.matches(":popover-open")) {
      pop.hidePopover();
    }
  } catch {
    // Ignore when already closed or before polyfill finishes upgrading.
  }
}
