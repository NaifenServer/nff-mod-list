export interface NetworkInformationLike {
  readonly saveData?: boolean;
  readonly effectiveType?: string;
}

export interface PrefetchEnvironment {
  readonly requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
  readonly cancelIdleCallback?: (handle: number) => void;
  readonly setTimeout: (callback: () => void, ms: number) => number;
  readonly clearTimeout: (handle: number) => void;
  readonly connection?: NetworkInformationLike;
}

export interface ScheduleIdlePrefetchOptions {
  readonly timeoutMs?: number;
  readonly fallbackDelayMs?: number;
  readonly env?: PrefetchEnvironment;
}

function getDefaultConnection(): NetworkInformationLike | undefined {
  if (typeof globalThis === "undefined") return undefined;
  const nav = (globalThis as { navigator?: { connection?: NetworkInformationLike } }).navigator;
  return nav?.connection;
}

function getDefaultEnv(): PrefetchEnvironment | null {
  if (typeof window === "undefined") return null;
  const win = window as Window & {
    requestIdleCallback?: (callback: () => void, options?: { timeout: number }) => number;
    cancelIdleCallback?: (handle: number) => void;
  };
  const { requestIdleCallback, cancelIdleCallback } = win;
  return {
    requestIdleCallback:
      typeof requestIdleCallback === "function"
        ? (cb, options) => requestIdleCallback.call(win, cb, options)
        : undefined,
    cancelIdleCallback:
      typeof cancelIdleCallback === "function"
        ? (handle) => cancelIdleCallback.call(win, handle)
        : undefined,
    setTimeout: (cb, ms) => window.setTimeout(cb, ms),
    clearTimeout: (handle) => window.clearTimeout(handle),
    connection: getDefaultConnection(),
  };
}

export function memoizeAsync<T>(load: () => Promise<T>): () => Promise<T> {
  let pending: Promise<T> | null = null;
  return () => {
    if (!pending) {
      pending = load().catch((err) => {
        pending = null;
        throw err;
      });
    }
    return pending;
  };
}

export function shouldSkipBackgroundPrefetch(
  connection: NetworkInformationLike | undefined = getDefaultConnection(),
): boolean {
  if (!connection) return false;
  if (connection.saveData === true) return true;
  return connection.effectiveType === "slow-2g" || connection.effectiveType === "2g";
}

export function prefetchQuietly(load: () => Promise<unknown>): void {
  void load().catch(() => undefined);
}

export function scheduleIdlePrefetch(
  tasks: ReadonlyArray<() => Promise<unknown>>,
  options: ScheduleIdlePrefetchOptions = {},
): () => void {
  const noop = () => {};
  if (tasks.length === 0) return noop;
  const env = options.env ?? getDefaultEnv();
  if (!env) return noop;
  if (shouldSkipBackgroundPrefetch(env.connection)) return noop;

  const timeoutMs = options.timeoutMs ?? 2000;
  const fallbackDelayMs = options.fallbackDelayMs ?? 150;

  let index = 0;
  let cancelled = false;
  let idleHandle: number | null = null;
  let timerHandle: number | null = null;

  const clearScheduled = () => {
    if (idleHandle !== null) {
      env.cancelIdleCallback?.(idleHandle);
      idleHandle = null;
    }
    if (timerHandle !== null) {
      env.clearTimeout(timerHandle);
      timerHandle = null;
    }
  };

  const scheduleNext = () => {
    if (cancelled || index >= tasks.length) return;
    if (env.requestIdleCallback) {
      idleHandle = env.requestIdleCallback(runNext, { timeout: timeoutMs });
    } else {
      timerHandle = env.setTimeout(runNext, fallbackDelayMs);
    }
  };

  const runNext = () => {
    idleHandle = null;
    timerHandle = null;
    if (cancelled || index >= tasks.length) return;
    const task = tasks[index++];
    if (!task) return;
    let promise: Promise<unknown>;
    try {
      promise = task();
    } catch {
      promise = Promise.resolve();
    }
    void promise
      .catch(() => undefined)
      .finally(() => {
        scheduleNext();
      });
  };

  scheduleNext();

  return () => {
    cancelled = true;
    clearScheduled();
  };
}
