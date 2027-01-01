import type {
  CompanionArmModel,
  CompanionBehavior,
  CompanionSize,
  CompanionSkinPreset,
} from "../../domain/userSettings.js";
import type { AnimationPackMap } from "./assets/animation.js";
import {
  BUILTIN_SKIN_PRESETS,
  type DetectedArmModel,
  loadSkinCanvasFromUrl,
} from "./assets/skin.js";
import {
  applyPropRenderState,
  attachHandheldProp,
  createParticlePool,
  createPropRig,
  PARTICLE_COLORS,
  type ParticleSlot,
  type PropRigHandles,
  updateParticlePool,
} from "./renderer/props.js";
import {
  buildRigDom,
  computeRigTransforms,
  getRigKinematicsSpec,
  RIG_PIXEL_UNIT,
  RIG_TORSO_HEIGHT_MC,
} from "./renderer/rig.js";
import { createCompanionSimulation } from "./simulation/index.js";
import {
  ACTOR_H,
  ACTOR_W,
  type AnchorHandle,
  type BadgeTarget,
  type CompanionFrameResult,
  type CompanionPose,
  type CompanionSimulation,
  type CompanionState,
  type CompanionStepOptions,
  createZeroPose,
  getActorDimensions,
  type LedgeSurface,
  type RectLike,
  type SurfaceSnapshot,
} from "./simulation/types.js";

export {
  ACTOR_H,
  ACTOR_W,
  type AnchorHandle,
  type BadgeTarget,
  type CompanionFrameResult,
  type CompanionPose,
  type CompanionSimulation,
  type CompanionState,
  type CompanionStepOptions,
  computeRigTransforms,
  createCompanionSimulation,
  createZeroPose,
  getActorDimensions,
  getRigKinematicsSpec,
  type LedgeSurface,
  type PropRigHandles,
  type RectLike,
  RIG_PIXEL_UNIT,
  RIG_TORSO_HEIGHT_MC,
  type SurfaceSnapshot,
};

const BADGE_PARTICLE_VECTORS: ReadonlyArray<[number, number, number]> = [
  [-14, -22, 0],
  [12, -26, 0],
  [-6, -30, 0],
  [18, -16, 0],
  [2, -20, 0],
];

const SCROLL_SURFACE_THROTTLE_MS = 120;
const MOVING_SURFACE_THROTTLE_MS = 200;

export interface CompanionElementLike extends AnchorHandle {
  parentElement: CompanionElementLike | null;
  closest(selector: string): CompanionElementLike | null;
  querySelector(selector: string): CompanionElementLike | null;
  querySelectorAll(selector: string): ArrayLike<CompanionElementLike>;
}

type CompanionStageLike = CompanionElementLike;

interface StyleTransformTarget {
  style: { transform: string };
}

interface ActorElementLike extends StyleTransformTarget {
  matches?(selector: string): boolean;
  setPointerCapture?(pointerId: number): void;
  releasePointerCapture?(pointerId: number): void;
}

interface SceneElementLike {
  style: { perspectiveOrigin: string };
}

interface ParticleHostLike extends StyleTransformTarget {
  style: { display: string; transform: string };
  replaceChildren?(): void;
}

interface ShadowElementLike extends StyleTransformTarget {
  style: { opacity: string; transform: string };
}

interface EmoteElementLike extends StyleTransformTarget {
  classList: {
    toggle(token: string, force?: boolean): boolean;
    remove(token: string): void;
  };
}

interface DisplayTextElementLike {
  style: { display: string };
  textContent: string | null;
}

interface DozeBubbleElementLike {
  style: { display: string };
  dataset: Record<string, string | undefined>;
}

interface TetherLineElementLike {
  setAttribute(name: string, value: string): void;
}

export interface RigTransformTarget {
  head: StyleTransformTarget;
  torso: StyleTransformTarget;
  lArm: StyleTransformTarget;
  rArm: StyleTransformTarget;
  lLeg: StyleTransformTarget;
  rLeg: StyleTransformTarget;
  lShin: StyleTransformTarget;
  rShin: StyleTransformTarget;
  rHandMount?: HTMLElement;
}

interface CompanionRuntimeElements {
  stageEl: CompanionStageLike | null;
  actorEl: ActorElementLike | null;
  sceneEl: SceneElementLike | null;
  rigEl: unknown;
  propStageEl: unknown;
  badgeParticleHostEl: ParticleHostLike | null;
  shadowEl: ShadowElementLike | null;
  emoteEl: EmoteElementLike | null;
  emoteBubbleEl: DisplayTextElementLike | null;
  dozeBubbleEl: DozeBubbleElementLike | null;
  tetherLineEl: TetherLineElementLike | null;
}

interface CompanionEmoteLabels {
  greet: string;
  shush: string;
}

export interface CompanionRuntimeConfig {
  size: CompanionSize;
  behavior: CompanionBehavior;
  draggable: boolean;
  lookAtCursor: boolean;
  scrollReact: boolean;
  showShadow: boolean;
  showEmotes: boolean;
  reducedMotion: boolean;
  coarsePointer: boolean;
  skinPreset: CompanionSkinPreset;
  customSkinDataUrl: string | null;
  slimArms: boolean;
  activeClips: AnimationPackMap;
  viewKey: string;
  emoteLabels: CompanionEmoteLabels;
}

interface CompanionPointerEventLike {
  button?: number;
  pointerId: number;
  clientX: number;
  clientY: number;
  preventDefault?: () => void;
}

export interface CompanionRuntimeDomListenerHandlers {
  onWindowPointerMove: (clientX: number, clientY: number) => void;
  onWindowResize: () => void;
  onGlobalScroll: () => void;
  onDocumentClick: () => void;
  onVisibilityChange: () => void;
}

export interface CompanionRuntimeEnv {
  now: () => number;
  requestFrame: (cb: (now: number) => void) => number;
  cancelFrame: (id: number) => void;
  isDocumentHidden: () => boolean;
  observeResize: (target: CompanionStageLike, onResize: () => void) => () => void;
  bindDomListeners: (handlers: CompanionRuntimeDomListenerHandlers) => () => void;
  loadSkin: (url: string) => Promise<{ canvas: HTMLCanvasElement } | null>;
  buildRig: (rigEl: unknown, canvas: HTMLCanvasElement, slimArms: boolean) => RigTransformTarget;
  createProps: (host: unknown) => PropRigHandles;
  createBadgeParticles: (
    host: unknown,
    vectors: ReadonlyArray<[number, number, number]>,
  ) => ParticleSlot[];
}

interface CompanionRuntimeOptions {
  env?: Partial<CompanionRuntimeEnv>;
}

interface CompanionRuntime {
  mount(): void;
  destroy(): void;
  setElements(elements: Partial<CompanionRuntimeElements>): void;
  updateConfig(config: CompanionRuntimeConfig): void;
  invalidateSurfaces(options?: { clamp?: boolean }): void;
  handlePointerDown(event: CompanionPointerEventLike): void;
  handlePointerMove(event: CompanionPointerEventLike): void;
  handlePointerEnd(event: Pick<CompanionPointerEventLike, "pointerId">): void;
}

function isCompanionElementLike(value: AnchorHandle): value is CompanionElementLike {
  return "parentElement" in value && "closest" in value;
}

/**
 * Scans the stage for walkable ledges/rows, sidebar wall, and badge targets,
 * clipping items occluded by sticky scroll headers or outside scroll viewports.
 */
export function scanCompanionSurfaces(
  container: CompanionStageLike,
  actorH: number,
): SurfaceSnapshot {
  const sRect = container.getBoundingClientRect();
  const ledges: LedgeSurface[] = [];
  const scrollClipCache = new Map<CompanionElementLike, { top: number; bottom: number } | null>();

  const getScrollClipForEl = (
    node: CompanionElementLike,
  ): { top: number; bottom: number } | null => {
    const scrollEl = node.parentElement?.closest("[data-companion-scroll]");
    if (!scrollEl) return null;
    if (scrollClipCache.has(scrollEl)) return scrollClipCache.get(scrollEl) ?? null;
    const sr = scrollEl.getBoundingClientRect();
    let top = sr.top + 8;
    for (const header of Array.from(scrollEl.querySelectorAll("thead, [data-companion-sticky]"))) {
      const hr = header.getBoundingClientRect();
      if (hr.height > 0 && hr.top <= sr.top + 6) {
        top = Math.max(top, hr.bottom + 4);
      }
    }
    const result = { top, bottom: sr.bottom - 16 };
    scrollClipCache.set(scrollEl, result);
    return result;
  };

  for (const el of Array.from(container.querySelectorAll('[data-companion-surface="ledge"]'))) {
    const r = el.getBoundingClientRect();
    if (r.width < 60 || r.height < 12) continue;
    const clip = getScrollClipForEl(el);
    if (clip && (r.top < clip.top || r.top > clip.bottom)) continue;
    const left = r.left - sRect.left;
    const right = r.right - sRect.left;
    const top = r.top - sRect.top;

    if (top >= actorH + 6) {
      ledges.push({ el, kind: "ledge", left, right, top });
    }
  }

  for (const el of Array.from(container.querySelectorAll('[data-companion-surface="row"]'))) {
    const r = el.getBoundingClientRect();
    const clip = getScrollClipForEl(el);
    if (!clip) continue;
    if (
      r.top >= clip.top &&
      r.top <= clip.bottom &&
      r.top - sRect.top >= actorH + 6 &&
      r.width > 80
    ) {
      ledges.push({
        el,
        kind: "row",
        left: r.left - sRect.left,
        right: r.right - sRect.left,
        top: r.top - sRect.top,
      });
    }
  }

  let sidebarEdgeX: number | null = null;
  for (const el of Array.from(container.querySelectorAll('[data-companion-surface="wall"]'))) {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && r.height > 200 && r.right < sRect.right - 120) {
      sidebarEdgeX = r.right - sRect.left;
    }
  }

  const badges: BadgeTarget[] = [];
  for (const el of Array.from(
    container.querySelectorAll('[data-slot="badge"], [data-companion-target="badge"]'),
  )) {
    const r = el.getBoundingClientRect();
    if (r.width < 12 || r.height < 10) continue;
    const clip = getScrollClipForEl(el);
    if (clip && (r.bottom < clip.top || r.top > clip.bottom)) continue;
    if (
      r.bottom < sRect.top ||
      r.top > sRect.bottom ||
      r.right < sRect.left ||
      r.left > sRect.right
    ) {
      continue;
    }
    const left = r.left - sRect.left;
    const right = r.right - sRect.left;
    const top = r.top - sRect.top;
    const bottom = r.bottom - sRect.top;
    badges.push({
      left,
      right,
      top,
      bottom,
      centerX: (left + right) / 2,
      centerY: (top + bottom) / 2,
    });
  }

  return {
    sRect,
    ledges,
    badges,
    sidebarEdgeX,
    scrollEl: container.querySelector("[data-companion-scroll]"),
    getScrollClipForElement: (anchor) => {
      if (isCompanionElementLike(anchor)) return getScrollClipForEl(anchor);
      return null;
    },
  };
}

export function resolveCompanionSlimArms(
  armModel: CompanionArmModel,
  skinPreset: CompanionSkinPreset,
  customSkinDataUrl: string | null,
  detectedArmModel: DetectedArmModel | null,
): boolean {
  if (armModel === "slim") return true;
  if (armModel === "classic") return false;
  if (customSkinDataUrl) {
    return detectedArmModel === "slim";
  }
  return BUILTIN_SKIN_PRESETS[skinPreset].armModel === "slim";
}

function createDefaultEnv(): CompanionRuntimeEnv {
  return {
    now: () => performance.now(),
    requestFrame: (cb) => requestAnimationFrame(cb),
    cancelFrame: (id) => cancelAnimationFrame(id),
    isDocumentHidden: () => (typeof document !== "undefined" ? document.hidden : false),
    observeResize: (target, onResize) => {
      if (
        typeof ResizeObserver === "undefined" ||
        typeof Element === "undefined" ||
        !(target instanceof Element)
      ) {
        return () => {};
      }
      const observer = new ResizeObserver(() => onResize());
      observer.observe(target);
      return () => observer.disconnect();
    },
    bindDomListeners: (handlers) => {
      if (typeof window === "undefined" || typeof document === "undefined") {
        return () => {};
      }
      const onPointerMove = (e: PointerEvent) => {
        handlers.onWindowPointerMove(e.clientX, e.clientY);
      };
      window.addEventListener("pointermove", onPointerMove, { passive: true });
      window.addEventListener("resize", handlers.onWindowResize, { passive: true });
      document.addEventListener("scroll", handlers.onGlobalScroll, {
        capture: true,
        passive: true,
      });
      document.addEventListener("click", handlers.onDocumentClick, { capture: true });
      document.addEventListener("visibilitychange", handlers.onVisibilityChange);
      return () => {
        window.removeEventListener("pointermove", onPointerMove);
        window.removeEventListener("resize", handlers.onWindowResize);
        document.removeEventListener("scroll", handlers.onGlobalScroll, { capture: true });
        document.removeEventListener("click", handlers.onDocumentClick, { capture: true });
        document.removeEventListener("visibilitychange", handlers.onVisibilityChange);
      };
    },
    loadSkin: (url) => loadSkinCanvasFromUrl(url),
    buildRig: (rigEl, canvas, slimArms) => buildRigDom(rigEl as HTMLElement, canvas, slimArms),
    createProps: (host) => createPropRig(host as HTMLElement),
    createBadgeParticles: (host, vectors) => createParticlePool(host as HTMLElement, vectors),
  };
}

export function createCompanionRuntime(options: CompanionRuntimeOptions = {}): CompanionRuntime {
  const env: CompanionRuntimeEnv = {
    ...createDefaultEnv(),
    ...options.env,
  };

  const sim = createCompanionSimulation({ x: 310, y: 120 });

  const elements: CompanionRuntimeElements = {
    stageEl: null,
    actorEl: null,
    sceneEl: null,
    rigEl: null,
    propStageEl: null,
    badgeParticleHostEl: null,
    shadowEl: null,
    emoteEl: null,
    emoteBubbleEl: null,
    dozeBubbleEl: null,
    tetherLineEl: null,
  };

  let config: CompanionRuntimeConfig | null = null;
  let mounted = false;
  let rafId = 0;
  let lastTs = 0;
  let unbindListeners: (() => void) | null = null;
  let unobserveResize: (() => void) | null = null;
  let observedStage: CompanionStageLike | null = null;

  let rigParts: RigTransformTarget | null = null;
  let propHandles: PropRigHandles | null = null;
  let badgeParticles: ParticleSlot[] = [];
  let lastPropHost: unknown = null;
  let lastBadgeHost: ParticleHostLike | null = null;
  let lastSkinKey = "";
  let skinRequestSeq = 0;

  let lastViewKey = "";
  let initializedPosition = false;
  let cachedSurfaces: SurfaceSnapshot | null = null;
  let cachedStageRect: RectLike | null = null;
  let surfacesDirty = true;
  let scrollSurfacesDirty = false;
  let lastSurfaceScanMs = 0;
  let lastFrame: CompanionFrameResult | null = null;

  let lastBadgeParticlesVisible = false;
  let lastEmoteVisible = false;
  let lastEmoteKind: "none" | "bubble" | "doze" = "none";
  let lastEmoteText = "";
  let lastDozeCount = "";
  let lastShadowOpacity = "";
  let lastShadowTransform = "";
  let lastScenePerspectiveOrigin = "";
  let lastTetherVisible = false;

  function hideTether(): void {
    if (elements.tetherLineEl) {
      elements.tetherLineEl.setAttribute("opacity", "0");
    }
    lastTetherVisible = false;
  }

  function resetAttachmentCaches(): void {
    lastPropHost = null;
    lastBadgeHost = null;
    lastSkinKey = "";
    propHandles = null;
    badgeParticles = [];
    rigParts = null;
    lastBadgeParticlesVisible = false;
  }

  function clampToStage(): void {
    if (!elements.stageEl || !config) return;
    const { actorW, actorH } = getActorDimensions(config.size);
    sim.syncOnResize({ sRect: elements.stageEl.getBoundingClientRect() }, actorW, actorH);
  }

  function applyFrameDom(frame: CompanionFrameResult): void {
    if (!config) return;
    const dims = getActorDimensions(config.size);
    const rigScale = (2 * dims.scale) / RIG_PIXEL_UNIT;

    if (elements.actorEl) {
      const drawX = sim.x + sim.drag.springX;
      const drawY = sim.y + sim.drag.springY;
      elements.actorEl.style.transform = `translate3d(${drawX.toFixed(1)}px, ${drawY.toFixed(1)}px, 0)`;
    }

    const p = frame.pose;
    if (elements.rigEl) {
      const transforms = computeRigTransforms(p, dims.scale, config.slimArms);
      (elements.rigEl as StyleTransformTarget).style.transform = transforms.rig;
      if (rigParts) {
        rigParts.head.style.transform = transforms.head;
        rigParts.torso.style.transform = transforms.torso;
        rigParts.lArm.style.transform = transforms.lArm;
        rigParts.rArm.style.transform = transforms.rArm;
        rigParts.lLeg.style.transform = transforms.lLeg;
        rigParts.rLeg.style.transform = transforms.rLeg;
        rigParts.lShin.style.transform = transforms.lShin;
        rigParts.rShin.style.transform = transforms.rShin;
      }
    }

    const propState = frame.prop;
    if (elements.sceneEl) {
      const nextOrigin =
        (propState.kind === "grass" ||
          propState.kind === "workbench" ||
          propState.kind === "chest") &&
        propState.appear > 0.01
          ? `50% ${(50 - 110 * propState.appear).toFixed(1)}%`
          : "";
      if (nextOrigin !== lastScenePerspectiveOrigin) {
        elements.sceneEl.style.perspectiveOrigin = nextOrigin;
        lastScenePerspectiveOrigin = nextOrigin;
      }
    }

    if (propHandles) {
      applyPropRenderState(propHandles, propState, rigScale, sim.facing);
    }

    if (elements.badgeParticleHostEl) {
      const showBadgeParticles =
        propState.particleTheme === "badge" && propState.particlePhase > 0.02;
      if (showBadgeParticles !== lastBadgeParticlesVisible) {
        elements.badgeParticleHostEl.style.display = showBadgeParticles ? "block" : "none";
        lastBadgeParticlesVisible = showBadgeParticles;
      }
      if (showBadgeParticles) {
        elements.badgeParticleHostEl.style.transform = `translate3d(${propState.badgeParticleX.toFixed(1)}px, ${propState.badgeParticleY.toFixed(1)}px, 0)`;
        updateParticlePool(badgeParticles, PARTICLE_COLORS.badge, propState.particlePhase, 20);
      }
    }

    const lieFactor = Math.min(1, Math.abs(p.bodyRx) / 84);
    if (elements.emoteEl && elements.emoteBubbleEl && elements.dozeBubbleEl) {
      if (config.showEmotes) {
        const emote = frame.emote;
        const isVisible = emote.kind !== "none";
        if (isVisible !== lastEmoteVisible) {
          elements.emoteEl.classList.toggle("visible", isVisible);
          lastEmoteVisible = isVisible;
        }
        if (isVisible) {
          const emoteOffsetX =
            sim.state === "sleep" ? -22 * sim.facing * dims.scale * lieFactor : 0;
          const emoteOffsetY =
            sim.state === "sleep"
              ? 38 * dims.scale * lieFactor
              : sim.state === "crawl"
                ? 42 * dims.scale
                : Math.max(0, p.bobY * 1.15 * dims.scale);
          elements.emoteEl.style.transform = `translate3d(calc(-50% + ${emoteOffsetX.toFixed(1)}px), ${emoteOffsetY.toFixed(1)}px, 0)`;
        }
        if (emote.kind === "bubble") {
          const text = emote.key === "greet" ? config.emoteLabels.greet : config.emoteLabels.shush;
          if (lastEmoteKind !== "bubble") {
            elements.emoteBubbleEl.style.display = "inline-flex";
            elements.dozeBubbleEl.style.display = "none";
            lastEmoteKind = "bubble";
          }
          if (text !== lastEmoteText) {
            elements.emoteBubbleEl.textContent = text;
            lastEmoteText = text;
          }
        } else if (emote.kind === "doze") {
          const countStr = String(emote.count);
          if (lastEmoteKind !== "doze") {
            elements.emoteBubbleEl.style.display = "none";
            elements.dozeBubbleEl.style.display = "inline-flex";
            lastEmoteKind = "doze";
          }
          if (countStr !== lastDozeCount) {
            elements.dozeBubbleEl.dataset.count = countStr;
            lastDozeCount = countStr;
          }
        } else {
          lastEmoteKind = "none";
        }
      } else if (lastEmoteVisible) {
        elements.emoteEl.classList.remove("visible");
        lastEmoteVisible = false;
        lastEmoteKind = "none";
      }
    }

    if (elements.shadowEl) {
      let shadowOpacity = "0";
      let shadowTransform = "translateX(-50%) scale(1)";
      if (config.showShadow) {
        if (sim.isAirborne) {
          shadowOpacity = "0.14";
          shadowTransform = "translateX(-50%) scale(0.65)";
        } else {
          shadowOpacity = "1";
          const scaleX = 1 + 0.65 * lieFactor;
          shadowTransform =
            lieFactor > 0.01
              ? `translateX(-50%) scaleX(${scaleX.toFixed(2)})`
              : "translateX(-50%) scale(1)";
        }
      }
      if (shadowOpacity !== lastShadowOpacity) {
        elements.shadowEl.style.opacity = shadowOpacity;
        lastShadowOpacity = shadowOpacity;
      }
      if (shadowTransform !== lastShadowTransform) {
        elements.shadowEl.style.transform = shadowTransform;
        lastShadowTransform = shadowTransform;
      }
    }
  }

  function stopLoop(): void {
    if (rafId !== 0) {
      env.cancelFrame(rafId);
      rafId = 0;
    }
  }

  function renderReducedStaticFrame(): void {
    if (!elements.stageEl || !config || config.coarsePointer) return;
    const dims = getActorDimensions(config.size);
    cachedSurfaces = scanCompanionSurfaces(elements.stageEl, dims.actorH);
    cachedStageRect = cachedSurfaces.sRect;
    surfacesDirty = false;
    scrollSurfacesDirty = false;
    lastSurfaceScanMs = env.now();
    const frame = sim.step(0, cachedSurfaces, config.activeClips, {
      reducedMotion: true,
      behavior: config.behavior,
      actorW: dims.actorW,
      actorH: dims.actorH,
      lookAtCursor: false,
      scrollReact: false,
      timeSec: 0,
    });
    lastFrame = frame;
    hideTether();
    applyFrameDom(frame);
  }

  const loop = (now: number) => {
    if (
      !mounted ||
      !config ||
      config.coarsePointer ||
      !elements.stageEl ||
      env.isDocumentHidden() ||
      config.reducedMotion
    ) {
      rafId = 0;
      if (mounted && config?.reducedMotion && !config.coarsePointer && elements.stageEl) {
        renderReducedStaticFrame();
      }
      return;
    }

    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    const dims = getActorDimensions(config.size);

    if (
      !cachedSurfaces ||
      surfacesDirty ||
      (scrollSurfacesDirty && now - lastSurfaceScanMs >= SCROLL_SURFACE_THROTTLE_MS) ||
      (sim.isMoving && now - lastSurfaceScanMs >= MOVING_SURFACE_THROTTLE_MS)
    ) {
      cachedSurfaces = scanCompanionSurfaces(elements.stageEl, dims.actorH);
      cachedStageRect = cachedSurfaces.sRect;
      surfacesDirty = false;
      scrollSurfacesDirty = false;
      lastSurfaceScanMs = now;
    }

    if (!initializedPosition) {
      initializedPosition = true;
      sim.placeOnInitialSurface(
        cachedSurfaces,
        dims.actorW,
        dims.actorH,
        config.reducedMotion || config.behavior === "still",
      );
    }

    const frame = sim.step(dt, cachedSurfaces, config.activeClips, {
      reducedMotion: false,
      behavior: config.behavior,
      actorW: dims.actorW,
      actorH: dims.actorH,
      lookAtCursor: config.lookAtCursor,
      scrollReact: config.scrollReact,
      hovered: Boolean(elements.actorEl?.matches?.(":hover")),
      timeSec: now / 1000,
    });
    lastFrame = frame;

    const { tether } = frame;
    if (tether.visible) {
      if (elements.tetherLineEl) {
        elements.tetherLineEl.setAttribute("x1", String(tether.x1));
        elements.tetherLineEl.setAttribute("y1", String(tether.y1));
        elements.tetherLineEl.setAttribute("x2", String(tether.x2));
        elements.tetherLineEl.setAttribute("y2", String(tether.y2));
        elements.tetherLineEl.setAttribute("stroke", tether.color);
        elements.tetherLineEl.setAttribute("opacity", String(tether.opacity));
      }
      lastTetherVisible = true;
    } else if (lastTetherVisible) {
      hideTether();
    }

    applyFrameDom(frame);
    rafId = env.requestFrame(loop);
  };

  function syncLoop(): void {
    if (
      !mounted ||
      !config ||
      config.coarsePointer ||
      !elements.stageEl ||
      env.isDocumentHidden()
    ) {
      stopLoop();
      return;
    }
    if (config.reducedMotion) {
      stopLoop();
      renderReducedStaticFrame();
      return;
    }
    if (rafId === 0) {
      lastTs = env.now();
      rafId = env.requestFrame(loop);
    }
  }

  function syncResizeObserver(): void {
    if (!mounted) {
      unobserveResize?.();
      unobserveResize = null;
      observedStage = null;
      return;
    }
    if (elements.stageEl === observedStage) return;
    unobserveResize?.();
    unobserveResize = null;
    observedStage = elements.stageEl;
    if (elements.stageEl) {
      unobserveResize = env.observeResize(elements.stageEl, () => {
        if (elements.stageEl) {
          cachedStageRect = elements.stageEl.getBoundingClientRect();
        }
        surfacesDirty = true;
        clampToStage();
        if (config?.reducedMotion && !config.coarsePointer && elements.stageEl) {
          renderReducedStaticFrame();
        }
      });
    }
  }

  function loadActiveSkin(): void {
    if (!config || config.coarsePointer || !elements.rigEl) return;
    const preset = config.skinPreset;
    const slimArms = config.slimArms;
    const customUrl = config.customSkinDataUrl;
    const skinKey = `${preset}:${slimArms}:${customUrl ?? ""}`;
    if (skinKey === lastSkinKey) return;
    lastSkinKey = skinKey;

    const seq = ++skinRequestSeq;
    const targetRigEl = elements.rigEl;
    const presetUrl = BUILTIN_SKIN_PRESETS[preset].url;

    const applySkin = async () => {
      let loaded = customUrl ? await env.loadSkin(customUrl) : null;
      if (!loaded) {
        loaded = await env.loadSkin(presetUrl);
      }
      if (seq !== skinRequestSeq || elements.rigEl !== targetRigEl || !loaded) return;
      rigParts = env.buildRig(targetRigEl, loaded.canvas, slimArms);
      if (propHandles && rigParts.rHandMount) {
        attachHandheldProp(rigParts.rHandMount, propHandles);
      }
      if (lastFrame) {
        applyFrameDom(lastFrame);
      }
    };

    void applySkin();
  }

  function syncElementAttachments(): void {
    if (!config || config.coarsePointer) return;

    if (elements.propStageEl && elements.propStageEl !== lastPropHost) {
      lastPropHost = elements.propStageEl;
      propHandles = env.createProps(elements.propStageEl);
      if (rigParts?.rHandMount) {
        attachHandheldProp(rigParts.rHandMount, propHandles);
      }
    }

    if (elements.badgeParticleHostEl && elements.badgeParticleHostEl !== lastBadgeHost) {
      lastBadgeHost = elements.badgeParticleHostEl;
      elements.badgeParticleHostEl.replaceChildren?.();
      badgeParticles = env.createBadgeParticles(
        elements.badgeParticleHostEl,
        BADGE_PARTICLE_VECTORS,
      );
      lastBadgeParticlesVisible = false;
    }

    loadActiveSkin();
  }

  function mount(): void {
    if (mounted) return;
    mounted = true;
    unbindListeners = env.bindDomListeners({
      onWindowPointerMove: (clientX, clientY) => {
        if (!elements.stageEl || !config || config.reducedMotion || !cachedStageRect) return;
        sim.setPointer(clientX - cachedStageRect.left, clientY - cachedStageRect.top);
      },
      onWindowResize: () => {
        if (!elements.stageEl) return;
        cachedStageRect = elements.stageEl.getBoundingClientRect();
        surfacesDirty = true;
        clampToStage();
      },
      onGlobalScroll: () => {
        scrollSurfacesDirty = true;
      },
      onDocumentClick: () => {
        surfacesDirty = true;
      },
      onVisibilityChange: () => {
        syncLoop();
      },
    });
    syncResizeObserver();
    syncElementAttachments();
    syncLoop();
  }

  function destroy(): void {
    if (!mounted && rafId === 0) {
      skinRequestSeq += 1;
      return;
    }
    mounted = false;
    stopLoop();
    skinRequestSeq += 1;
    unobserveResize?.();
    unobserveResize = null;
    observedStage = null;
    unbindListeners?.();
    unbindListeners = null;
  }

  function setElements(nextElements: Partial<CompanionRuntimeElements>): void {
    const prevStage = elements.stageEl;
    const prevRig = elements.rigEl;
    Object.assign(elements, nextElements);

    if (elements.stageEl !== prevStage) {
      cachedStageRect = null;
      cachedSurfaces = null;
      surfacesDirty = true;
      syncResizeObserver();
    }
    if (elements.rigEl !== prevRig) {
      lastSkinKey = "";
      rigParts = null;
    }

    syncElementAttachments();
    if (mounted) {
      syncLoop();
    }
  }

  function updateConfig(nextConfig: CompanionRuntimeConfig): void {
    const prevConfig = config;
    config = nextConfig;

    if (lastViewKey && nextConfig.viewKey !== lastViewKey) {
      surfacesDirty = true;
      sim.detachOnViewChange();
    }
    lastViewKey = nextConfig.viewKey;

    if (!nextConfig.draggable && sim.cancelDrag()) {
      hideTether();
    }

    if (nextConfig.coarsePointer) {
      if (!prevConfig?.coarsePointer) {
        skinRequestSeq += 1;
        resetAttachmentCaches();
      }
      stopLoop();
      return;
    }

    syncElementAttachments();

    if (prevConfig && prevConfig.size !== nextConfig.size) {
      surfacesDirty = true;
      if (elements.stageEl && initializedPosition) {
        clampToStage();
      }
    }

    if (mounted) {
      syncLoop();
    }
  }

  function invalidateSurfaces(opts?: { clamp?: boolean }): void {
    surfacesDirty = true;
    if (opts?.clamp && elements.stageEl) {
      clampToStage();
    }
    if (
      opts?.clamp &&
      mounted &&
      config?.reducedMotion &&
      !config.coarsePointer &&
      elements.stageEl
    ) {
      renderReducedStaticFrame();
    }
  }

  function handlePointerDown(event: CompanionPointerEventLike): void {
    if (!config || config.reducedMotion || !config.draggable) return;
    if ((event.button ?? 0) !== 0 || !elements.stageEl || !elements.actorEl) return;
    event.preventDefault?.();
    elements.actorEl.setPointerCapture?.(event.pointerId);
    const sRect = elements.stageEl.getBoundingClientRect();
    cachedStageRect = sRect;
    const dims = getActorDimensions(config.size);
    sim.beginDrag(event.clientX - sRect.left, event.clientY - sRect.top, dims.actorW, dims.actorH);
  }

  function handlePointerMove(event: CompanionPointerEventLike): void {
    if (!config || config.reducedMotion || !elements.stageEl) return;
    const sRect = cachedStageRect ?? elements.stageEl.getBoundingClientRect();
    sim.updateDrag(event.clientX - sRect.left, event.clientY - sRect.top);
  }

  function handlePointerEnd(event: Pick<CompanionPointerEventLike, "pointerId">): void {
    if (sim.endDrag()) {
      hideTether();
    }
    try {
      elements.actorEl?.releasePointerCapture?.(event.pointerId);
    } catch {
      // Ignore if pointer capture is already released.
    }
  }

  return {
    mount,
    destroy,
    setElements,
    updateConfig,
    invalidateSurfaces,
    handlePointerDown,
    handlePointerMove,
    handlePointerEnd,
  };
}
