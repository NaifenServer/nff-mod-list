import { isReducedMotion } from "../shared/motionPolicy.js";

export interface Spring {
  value: number;
  target: number;
  velocity: number;
  response: number;
  damping: number;
}

export function createSpring(initial: number, response = 0.25, damping = 0.85): Spring {
  return { value: initial, target: initial, velocity: 0, response, damping };
}

export function snapSpring(s: Spring, target: number = s.target): void {
  s.target = target;
  s.value = target;
  s.velocity = 0;
}

export function stepSpring(s: Spring, dt: number): boolean {
  const clampedDt = Math.min(Math.max(dt, 0), 0.05);
  const omega = (2 * Math.PI) / Math.max(s.response, 0.01);
  const zeta = s.damping;

  const steps = Math.max(1, Math.ceil((clampedDt * omega) / 0.25));
  const stepDt = clampedDt / steps;
  for (let i = 0; i < steps; i += 1) {
    const x = s.value - s.target;
    const accel = -omega * omega * x - 2 * zeta * omega * s.velocity;
    s.velocity += accel * stepDt;
    s.value += s.velocity * stepDt;
  }

  const settled = Math.abs(s.value - s.target) < 0.05 && Math.abs(s.velocity) < 0.05;
  if (settled) {
    s.value = s.target;
    s.velocity = 0;
  }
  return !settled;
}

export type SpringTicker = (dt: number) => boolean;

export interface SpringScheduler {
  add(ticker: SpringTicker): void;
  remove(ticker: SpringTicker): void;
  wake(): void;
  destroy(): void;
}

export function createSpringScheduler(doc?: Document | null, win?: Window | null): SpringScheduler {
  const tickers = new Set<SpringTicker>();
  let rafId: number | null = null;
  let lastTime = 0;
  let destroyed = false;

  const stopLoop = () => {
    if (rafId !== null && typeof cancelAnimationFrame === "function") {
      cancelAnimationFrame(rafId);
    }
    rafId = null;
    lastTime = 0;
  };

  const frame = (now: number) => {
    rafId = null;
    if (destroyed) return;

    const dt = lastTime === 0 ? 1 / 60 : (now - lastTime) / 1000;
    lastTime = now;

    const reduced = isReducedMotion({ doc, win });
    let keepRunning = false;

    for (const ticker of Array.from(tickers)) {
      const active = ticker(reduced ? 1 : dt);
      if (active && !reduced) {
        keepRunning = true;
      } else {
        tickers.delete(ticker);
      }
    }

    if (keepRunning && tickers.size > 0 && typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(frame);
    } else {
      lastTime = 0;
    }
  };

  const wake = () => {
    if (destroyed || tickers.size === 0) return;
    if (rafId !== null) return;
    if (isReducedMotion({ doc, win })) {
      for (const ticker of Array.from(tickers)) {
        ticker(1);
        tickers.delete(ticker);
      }
      return;
    }
    if (typeof requestAnimationFrame === "function") {
      rafId = requestAnimationFrame(frame);
    }
  };

  return {
    add(ticker: SpringTicker) {
      if (destroyed) return;
      tickers.add(ticker);
      wake();
    },
    remove(ticker: SpringTicker) {
      tickers.delete(ticker);
      if (tickers.size === 0) {
        stopLoop();
      }
    },
    wake,
    destroy() {
      destroyed = true;
      tickers.clear();
      stopLoop();
    },
  };
}
