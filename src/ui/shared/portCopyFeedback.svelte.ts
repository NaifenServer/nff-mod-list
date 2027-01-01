export interface PortCopyFeedbackOptions {
  serverId?: string | null;
  durationMs?: number;
}

export interface PortCopyFeedback {
  readonly copied: boolean;
  readonly copiedKey: string | null;
  isCopied(key?: string): boolean;
  trigger(copy: () => Promise<boolean> | boolean, key?: string): Promise<boolean>;
  setServerId(serverId: string | null | undefined): void;
  reset(): void;
  cleanup(): void;
}

const DEFAULT_DURATION_MS = 2000;

export function createPortCopyFeedback(options: PortCopyFeedbackOptions = {}): PortCopyFeedback {
  const durationMs = options.durationMs ?? DEFAULT_DURATION_MS;
  let copiedKey = $state<string | null>(null);
  let timer: ReturnType<typeof setTimeout> | null = null;
  let serverId = options.serverId ?? "";

  function clearTimer(): void {
    if (timer !== null) {
      clearTimeout(timer);
      timer = null;
    }
  }

  function reset(): void {
    clearTimer();
    copiedKey = null;
  }

  async function trigger(copy: () => Promise<boolean> | boolean, key = ""): Promise<boolean> {
    const ok = await copy();
    if (!ok) return false;
    clearTimer();
    copiedKey = key;
    timer = setTimeout(() => {
      timer = null;
      copiedKey = null;
    }, durationMs);
    return true;
  }

  function setServerId(nextServerId: string | null | undefined): void {
    const normalized = nextServerId ?? "";
    if (normalized === serverId) return;
    serverId = normalized;
    reset();
  }

  function cleanup(): void {
    clearTimer();
    copiedKey = null;
  }

  return {
    get copied() {
      return copiedKey !== null;
    },
    get copiedKey() {
      return copiedKey;
    },
    isCopied(key = "") {
      return copiedKey === key;
    },
    trigger,
    setServerId,
    reset,
    cleanup,
  };
}
