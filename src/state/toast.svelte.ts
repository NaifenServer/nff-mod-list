export type ToastTone = "success" | "error";

export function createToastController() {
  let toastMessage = $state<string | null>(null);
  let toastTone = $state<ToastTone>("success");

  let toastTimer: ReturnType<typeof setTimeout> | undefined;

  function clearToastTimer(): void {
    if (toastTimer) {
      clearTimeout(toastTimer);
      toastTimer = undefined;
    }
  }

  function scheduleToastDismiss(): void {
    clearToastTimer();
    if (!toastMessage) return;
    toastTimer = setTimeout(() => {
      toastMessage = null;
      toastTimer = undefined;
    }, 2400);
  }

  function showToast(message: string, tone: ToastTone = "success"): void {
    toastMessage = message;
    toastTone = tone;
    scheduleToastDismiss();
  }

  function dismissToast(): void {
    clearToastTimer();
    toastMessage = null;
  }

  function pauseToast(): void {
    clearToastTimer();
  }

  function resumeToast(): void {
    if (toastMessage) {
      scheduleToastDismiss();
    }
  }

  return {
    get toastMessage() {
      return toastMessage;
    },
    get toastTone() {
      return toastTone;
    },
    showToast,
    dismissToast,
    pauseToast,
    resumeToast,
  };
}
