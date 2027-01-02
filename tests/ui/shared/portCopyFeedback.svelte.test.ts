import { afterEach, describe, expect, it, vi } from "vitest";
import { createPortCopyFeedback } from "../../../src/ui/shared/portCopyFeedback.svelte.js";

afterEach(() => {
  vi.useRealTimers();
});

describe("port copy feedback", () => {
  it("shows copied state for two seconds after a successful copy", async () => {
    vi.useFakeTimers();
    const feedback = createPortCopyFeedback();

    expect(feedback.copied).toBe(false);
    const ok = await feedback.trigger(() => true);
    expect(ok).toBe(true);
    expect(feedback.copied).toBe(true);

    vi.advanceTimersByTime(1999);
    expect(feedback.copied).toBe(true);
    vi.advanceTimersByTime(1);
    expect(feedback.copied).toBe(false);
  });

  it("does not show copied state when copying fails", async () => {
    vi.useFakeTimers();
    const feedback = createPortCopyFeedback();

    const ok = await feedback.trigger(async () => false);
    expect(ok).toBe(false);
    expect(feedback.copied).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(feedback.copied).toBe(false);
  });

  it("tracks copied state per server key and restarts the timer", async () => {
    vi.useFakeTimers();
    const feedback = createPortCopyFeedback();

    await feedback.trigger(async () => true, "server-a");
    expect(feedback.isCopied("server-a")).toBe(true);
    expect(feedback.isCopied("server-b")).toBe(false);

    vi.advanceTimersByTime(1000);
    await feedback.trigger(async () => true, "server-b");
    expect(feedback.isCopied("server-a")).toBe(false);
    expect(feedback.isCopied("server-b")).toBe(true);

    vi.advanceTimersByTime(1999);
    expect(feedback.isCopied("server-b")).toBe(true);
    vi.advanceTimersByTime(1);
    expect(feedback.isCopied("server-b")).toBe(false);
  });

  it("resets copied state when switching servers but not for the same server", async () => {
    vi.useFakeTimers();
    const feedback = createPortCopyFeedback({ serverId: "server-a" });

    await feedback.trigger(() => true);
    expect(feedback.copied).toBe(true);

    feedback.setServerId("server-a");
    expect(feedback.copied).toBe(true);

    feedback.setServerId("server-b");
    expect(feedback.copied).toBe(false);
    vi.advanceTimersByTime(2000);
    expect(feedback.copied).toBe(false);
  });

  it("clears copied state and timers on reset and cleanup", async () => {
    vi.useFakeTimers();
    const feedback = createPortCopyFeedback();

    await feedback.trigger(() => true);
    feedback.reset();
    expect(feedback.copied).toBe(false);

    await feedback.trigger(() => true);
    feedback.cleanup();
    expect(feedback.copied).toBe(false);
    expect(feedback.copiedKey).toBeNull();
    vi.advanceTimersByTime(2000);
    expect(feedback.copied).toBe(false);
  });
});
