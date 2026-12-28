import { describe, expect, it, vi } from "vitest";
import {
  memoizeAsync,
  type PrefetchEnvironment,
  prefetchQuietly,
  scheduleIdlePrefetch,
  shouldSkipBackgroundPrefetch,
} from "../../../src/ui/shared/lazyPrefetch.js";

function createFakeIdleEnv(options?: {
  withIdleCallback?: boolean;
  connection?: PrefetchEnvironment["connection"];
}) {
  const idleQueue: Array<{
    id: number;
    cb: () => void;
    options?: { timeout: number };
    cancelled: boolean;
  }> = [];
  const timerQueue: Array<{
    id: number;
    cb: () => void;
    ms: number;
    cancelled: boolean;
  }> = [];
  let nextId = 1;

  const env: PrefetchEnvironment = {
    requestIdleCallback:
      options?.withIdleCallback === false
        ? undefined
        : (cb, opts) => {
            const id = nextId++;
            idleQueue.push({ id, cb, options: opts, cancelled: false });
            return id;
          },
    cancelIdleCallback:
      options?.withIdleCallback === false
        ? undefined
        : (id) => {
            const entry = idleQueue.find((item) => item.id === id);
            if (entry) entry.cancelled = true;
          },
    setTimeout: (cb, ms) => {
      const id = nextId++;
      timerQueue.push({ id, cb, ms, cancelled: false });
      return id;
    },
    clearTimeout: (handle) => {
      const entry = timerQueue.find((item) => item.id === handle);
      if (entry) entry.cancelled = true;
    },
    connection: options?.connection,
  };

  const runNextIdle = () => {
    const next = idleQueue.find((item) => !item.cancelled);
    if (!next) return false;
    next.cancelled = true;
    next.cb();
    return true;
  };

  const runNextTimer = () => {
    const next = timerQueue.find((item) => !item.cancelled);
    if (!next) return false;
    next.cancelled = true;
    next.cb();
    return true;
  };

  return { env, idleQueue, timerQueue, runNextIdle, runNextTimer };
}

async function flushMicrotasks(): Promise<void> {
  await Promise.resolve();
  await Promise.resolve();
  await Promise.resolve();
}

describe("memoizeAsync", () => {
  it("deduplicates concurrent calls and caches resolved value", async () => {
    let calls = 0;
    let resolve!: (value: string) => void;
    const load = memoizeAsync(async () => {
      calls += 1;
      return new Promise<string>((r) => {
        resolve = r;
      });
    });

    const p1 = load();
    const p2 = load();
    expect(calls).toBe(1);
    expect(p1).toBe(p2);

    resolve("ready");
    expect(await p1).toBe("ready");
    expect(await load()).toBe("ready");
    expect(calls).toBe(1);
  });

  it("clears cache after rejection so a later call retries cleanly", async () => {
    let calls = 0;
    const load = memoizeAsync(async () => {
      calls += 1;
      if (calls === 1) throw new Error("network boom");
      return "ok";
    });

    await expect(load()).rejects.toThrow("network boom");
    expect(await load()).toBe("ok");
    expect(calls).toBe(2);
  });
});

describe("shouldSkipBackgroundPrefetch", () => {
  it("skips on saveData or 2g/slow-2g connections", () => {
    expect(shouldSkipBackgroundPrefetch({ saveData: true })).toBe(true);
    expect(shouldSkipBackgroundPrefetch({ saveData: true, effectiveType: "4g" })).toBe(true);
    expect(shouldSkipBackgroundPrefetch({ effectiveType: "slow-2g" })).toBe(true);
    expect(shouldSkipBackgroundPrefetch({ effectiveType: "2g" })).toBe(true);
  });

  it("allows prefetch on faster or unknown connections", () => {
    expect(shouldSkipBackgroundPrefetch(undefined)).toBe(false);
    expect(shouldSkipBackgroundPrefetch({})).toBe(false);
    expect(shouldSkipBackgroundPrefetch({ saveData: false, effectiveType: "3g" })).toBe(false);
    expect(shouldSkipBackgroundPrefetch({ effectiveType: "4g" })).toBe(false);
  });
});

describe("prefetchQuietly", () => {
  it("swallows rejections without triggering unhandled rejections", async () => {
    const load = vi.fn(async () => {
      throw new Error("ignored");
    });
    prefetchQuietly(load);
    await flushMicrotasks();
    expect(load).toHaveBeenCalledTimes(1);
  });
});

describe("scheduleIdlePrefetch", () => {
  it("runs tasks sequentially via requestIdleCallback with timeout option", async () => {
    const fake = createFakeIdleEnv();
    const order: string[] = [];

    const tasks = [
      async () => {
        order.push("first");
      },
      async () => {
        order.push("second");
      },
    ];

    scheduleIdlePrefetch(tasks, { timeoutMs: 1234, env: fake.env });

    expect(fake.idleQueue).toHaveLength(1);
    expect(fake.idleQueue[0]?.options).toEqual({ timeout: 1234 });
    expect(order).toEqual([]);

    expect(fake.runNextIdle()).toBe(true);
    await flushMicrotasks();
    expect(order).toEqual(["first"]);
    expect(fake.idleQueue).toHaveLength(2);

    expect(fake.runNextIdle()).toBe(true);
    await flushMicrotasks();
    expect(order).toEqual(["first", "second"]);
    expect(fake.idleQueue).toHaveLength(2);
  });

  it("falls back to setTimeout when requestIdleCallback is unavailable", async () => {
    const fake = createFakeIdleEnv({ withIdleCallback: false });
    const order: string[] = [];

    scheduleIdlePrefetch(
      [
        async () => {
          order.push("a");
        },
        async () => {
          order.push("b");
        },
      ],
      { fallbackDelayMs: 250, env: fake.env },
    );

    expect(fake.timerQueue).toHaveLength(1);
    expect(fake.timerQueue[0]?.ms).toBe(250);

    expect(fake.runNextTimer()).toBe(true);
    await flushMicrotasks();
    expect(order).toEqual(["a"]);
    expect(fake.timerQueue).toHaveLength(2);

    expect(fake.runNextTimer()).toBe(true);
    await flushMicrotasks();
    expect(order).toEqual(["a", "b"]);
  });

  it("continues after task rejections without throwing", async () => {
    const fake = createFakeIdleEnv();
    const order: string[] = [];

    scheduleIdlePrefetch(
      [
        async () => {
          order.push("fail");
          throw new Error("chunk failed");
        },
        async () => {
          order.push("recover");
        },
      ],
      { env: fake.env },
    );

    fake.runNextIdle();
    await flushMicrotasks();
    expect(order).toEqual(["fail"]);

    fake.runNextIdle();
    await flushMicrotasks();
    expect(order).toEqual(["fail", "recover"]);
  });

  it("cancels pending callback before start and mid-queue", async () => {
    const fakeBefore = createFakeIdleEnv();
    const first = vi.fn(async () => {});
    const cancelBefore = scheduleIdlePrefetch([first], { env: fakeBefore.env });
    cancelBefore();
    expect(fakeBefore.idleQueue[0]?.cancelled).toBe(true);
    expect(fakeBefore.runNextIdle()).toBe(false);
    expect(first).not.toHaveBeenCalled();

    const fakeMid = createFakeIdleEnv();
    const order: string[] = [];
    let resolveFirst!: () => void;
    const cancelMid = scheduleIdlePrefetch(
      [
        () =>
          new Promise<void>((r) => {
            order.push("start-1");
            resolveFirst = r;
          }),
        async () => {
          order.push("start-2");
        },
      ],
      { env: fakeMid.env },
    );

    fakeMid.runNextIdle();
    expect(order).toEqual(["start-1"]);
    cancelMid();
    resolveFirst();
    await flushMicrotasks();
    expect(fakeMid.idleQueue).toHaveLength(1);
    expect(order).toEqual(["start-1"]);
  });

  it("cancels pending fallback timer", () => {
    const fake = createFakeIdleEnv({ withIdleCallback: false });
    const cancel = scheduleIdlePrefetch([async () => {}], { env: fake.env });
    cancel();
    expect(fake.timerQueue[0]?.cancelled).toBe(true);
    expect(fake.runNextTimer()).toBe(false);
  });

  it("skips scheduling when connection requests saveData or is 2g", () => {
    const fakeSaveData = createFakeIdleEnv({ connection: { saveData: true } });
    const task = vi.fn(async () => {});
    scheduleIdlePrefetch([task], { env: fakeSaveData.env });
    expect(fakeSaveData.idleQueue).toHaveLength(0);
    expect(fakeSaveData.timerQueue).toHaveLength(0);

    const fake2g = createFakeIdleEnv({ connection: { effectiveType: "2g" } });
    scheduleIdlePrefetch([task], { env: fake2g.env });
    expect(fake2g.idleQueue).toHaveLength(0);
    expect(fake2g.timerQueue).toHaveLength(0);
  });
});
