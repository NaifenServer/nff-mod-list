export interface ModalDialogOptions {
  dialog: HTMLDialogElement;
  open: boolean;
  onOpen?: () => void;
  onClose: () => void;
}

/**
 * Light-dismiss fallback for browsers lacking native `<dialog closedby="any">`.
 * Checks both pointerdown and pointerup outside the dialog box so text-selection
 * drags ending on the backdrop do not dismiss the dialog.
 */
function attachDialogLightDismiss(dialog: HTMLDialogElement): () => void {
  if (typeof HTMLDialogElement === "undefined" || "closedBy" in HTMLDialogElement.prototype) {
    return () => {};
  }

  const isOutside = (event: PointerEvent): boolean => {
    const rect = dialog.getBoundingClientRect();
    return (
      event.clientX < rect.left ||
      event.clientX > rect.right ||
      event.clientY < rect.top ||
      event.clientY > rect.bottom
    );
  };

  let pressedOutside = false;
  const onPointerDown = (event: PointerEvent) => {
    pressedOutside = isOutside(event);
  };
  const onPointerUp = (event: PointerEvent) => {
    if (pressedOutside && isOutside(event) && dialog.open) {
      dialog.close();
    }
    pressedOutside = false;
  };

  dialog.addEventListener("pointerdown", onPointerDown);
  dialog.addEventListener("pointerup", onPointerUp);
  return () => {
    dialog.removeEventListener("pointerdown", onPointerDown);
    dialog.removeEventListener("pointerup", onPointerUp);
  };
}

/**
 * Synchronizes a native modal `<dialog>` element's open state, `"close"` event,
 * and backdrop light-dismiss fallback with reactive caller state.
 */
export function syncModalDialog(options: ModalDialogOptions): () => void {
  const { dialog, open, onOpen, onClose } = options;
  if (!open) {
    if (dialog.open) {
      dialog.close();
    }
    return () => {};
  }

  onOpen?.();

  const handleClose = () => {
    onClose();
  };
  dialog.addEventListener("close", handleClose);
  const detachLightDismiss = attachDialogLightDismiss(dialog);

  if (!dialog.open) {
    dialog.showModal();
  }

  return () => {
    dialog.removeEventListener("close", handleClose);
    detachLightDismiss();
    if (dialog.open) {
      dialog.close();
    }
  };
}
