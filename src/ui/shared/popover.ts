type PopoverElement = HTMLElement & { showPopover?: () => void; hidePopover?: () => void };

export function showPopoverSafe(el: HTMLElement): void {
  try {
    (el as PopoverElement).showPopover?.();
  } catch {
    // Ignore when already open or before polyfill finishes upgrading.
  }
}

export function hidePopoverSafe(el: HTMLElement): void {
  try {
    (el as PopoverElement).hidePopover?.();
  } catch {
    // Ignore when already closed or before polyfill finishes upgrading.
  }
}
