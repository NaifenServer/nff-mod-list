<script lang="ts">
  import { Settings, X } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { getActorDimensions, isAirborneState, isMovingState } from "../../companion/constants.js";
  import {
    beginPointerDrag,
    cancelPointerDrag,
    endPointerDrag,
    updatePointerDrag,
  } from "../../companion/physics/drag.js";
  import {
    detachCompanionOnViewChange,
    placeCompanionOnInitialSurface,
    syncCompanionOnResize,
  } from "../../companion/physics/positioning.js";
  import { createInitialCompanion } from "../../companion/physics/state.js";
  import { stepCompanionPhysics } from "../../companion/physics/step.js";
  import { blendPose, resetPoseTransition } from "../../companion/pose/blend.js";
  import { getEmoteDescriptor } from "../../companion/pose/emote.js";
  import { computePropRenderState } from "../../companion/pose/prop.js";
  import { computeTargetPose } from "../../companion/pose/target.js";
  import {
    PARTICLE_COLORS,
    type ParticleSlot,
    createParticlePool,
    updateParticlePool,
  } from "../../companion/props/particles.js";
  import {
    type PropRigHandles,
    applyPropRenderState,
    attachHandheldProp,
    createPropRig,
  } from "../../companion/props/rig.js";
  import { buildRigDom } from "../../companion/rig/dom.js";
  import { RIG_PIXEL_UNIT, type RigParts } from "../../companion/rig/geometry.js";
  import { loadSkinCanvasFromUrl } from "../../companion/skin/canvas.js";
  import { BUILTIN_SKIN_PRESETS } from "../../companion/skin/presets.js";
  import { companionState } from "../../companion/state.svelte.js";
  import type { BadgeTarget, LedgeSurface, SurfaceSnapshot } from "../../companion/types.js";

  let {
    stageEl,
    store,
    previewDockOpen = false,
    onOpenSettings,
    onPrefetchSettings,
  }: {
    stageEl: HTMLDivElement | null;
    store: CatalogStore;
    previewDockOpen?: boolean;
    onOpenSettings?: () => void;
    onPrefetchSettings?: () => void;
  } = $props();

  let isCoarsePointer = $state(false);
  let osPrefersReducedMotion = $state(false);
  let actorEl = $state<HTMLDivElement | null>(null);
  let sceneEl = $state<HTMLDivElement | null>(null);
  let rigEl = $state<HTMLDivElement | null>(null);
  let propStageEl = $state<HTMLDivElement | null>(null);
  let badgeParticleHostEl = $state<HTMLDivElement | null>(null);
  let shadowEl = $state<HTMLDivElement | null>(null);
  let emoteEl = $state<HTMLDivElement | null>(null);
  let emoteBubbleEl = $state<HTMLSpanElement | null>(null);
  let dozeBubbleEl = $state<HTMLSpanElement | null>(null);
  let tetherLineEl = $state<SVGLineElement | null>(null);

  let rigParts: RigParts | null = null;
  let propHandles: PropRigHandles | null = null;
  let badgeParticles: ParticleSlot[] = [];
  const BADGE_PARTICLE_VECTORS: ReadonlyArray<[number, number, number]> = [
    [-14, -22, 0],
    [12, -26, 0],
    [-6, -30, 0],
    [18, -16, 0],
    [2, -20, 0],
  ];
  let skinRequestSeq = 0;
  let lastViewKey = "";
  let initializedPosition = false;
  let cachedSurfaces: SurfaceSnapshot | null = null;
  let cachedStageRect: DOMRect | null = null;
  let surfacesDirty = true;
  let scrollSurfacesDirty = false;
  let lastSurfaceScanMs = 0;
  let lastBadgeParticlesVisible = false;
  let lastEmoteVisible = false;
  let lastEmoteKind: "none" | "bubble" | "doze" = "none";
  let lastEmoteText = "";
  let lastDozeCount = "";
  let lastShadowOpacity = "";
  let lastShadowTransform = "";
  let lastScenePerspectiveOrigin = "";
  let lastTetherVisible = false;
  let syncLoopFn: (() => void) | null = null;
  const companion = createInitialCompanion(310, 120);

  const POS_SCALE = RIG_PIXEL_UNIT / 1.75;

  const reducedMotion = $derived.by(() => {
    if (store.settings.motionMode === "reduce") return true;
    if (store.settings.motionMode === "standard") return false;
    return osPrefersReducedMotion;
  });

  const dims = $derived(getActorDimensions(store.settings.companionSize));

  const resolvedSlimArms = $derived.by(() => {
    if (store.settings.companionArmModel === "slim") return true;
    if (store.settings.companionArmModel === "classic") return false;
    if (companionState.customSkinDataUrl) {
      return companionState.detectedArmModel === "slim";
    }
    return BUILTIN_SKIN_PRESETS[store.settings.companionSkinPreset].armModel === "slim";
  });

  function scanSurfaces(container: HTMLElement): SurfaceSnapshot {
    const sRect = container.getBoundingClientRect();
    cachedStageRect = sRect;
    const ledges: LedgeSurface[] = [];
    const scrollClipCache = new Map<Element, { top: number; bottom: number } | null>();

    const getScrollClipForEl = (node: Element): { top: number; bottom: number } | null => {
      const scrollEl = node.parentElement?.closest("[data-companion-scroll]");
      if (!scrollEl) return null;
      if (scrollClipCache.has(scrollEl)) return scrollClipCache.get(scrollEl) ?? null;
      const sr = scrollEl.getBoundingClientRect();
      let top = sr.top + 8;
      for (const header of scrollEl.querySelectorAll<HTMLElement>(
        "thead, [data-companion-sticky]",
      )) {
        const hr = header.getBoundingClientRect();
        if (hr.height > 0 && hr.top <= sr.top + 6) {
          top = Math.max(top, hr.bottom + 4);
        }
      }
      const result = { top, bottom: sr.bottom - 16 };
      scrollClipCache.set(scrollEl, result);
      return result;
    };

    const { actorH } = dims;

    for (const el of container.querySelectorAll<HTMLElement>('[data-companion-surface="ledge"]')) {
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

    for (const el of container.querySelectorAll<HTMLElement>('[data-companion-surface="row"]')) {
      const r = el.getBoundingClientRect();
      const clip = getScrollClipForEl(el);
      if (!clip) continue;
      if (r.top >= clip.top && r.top <= clip.bottom && r.top - sRect.top >= actorH + 6 && r.width > 80) {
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
    for (const el of container.querySelectorAll<HTMLElement>('[data-companion-surface="wall"]')) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 200 && r.right < sRect.right - 120) {
        sidebarEdgeX = r.right - sRect.left;
      }
    }

    const badges: BadgeTarget[] = [];
    for (const el of container.querySelectorAll<HTMLElement>(
      '[data-slot="badge"], [data-companion-target="badge"]',
    )) {
      const r = el.getBoundingClientRect();
      if (r.width < 12 || r.height < 10) continue;
      const clip = getScrollClipForEl(el);
      if (clip && (r.bottom < clip.top || r.top > clip.bottom)) continue;
      if (r.bottom < sRect.top || r.top > sRect.bottom || r.right < sRect.left || r.left > sRect.right) {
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
      getScrollClipForElement: (anchor) => {
        if (anchor instanceof Element) return getScrollClipForEl(anchor);
        return null;
      },
    };
  }

  function hideTether(): void {
    if (tetherLineEl && lastTetherVisible) {
      tetherLineEl.setAttribute("opacity", "0");
      lastTetherVisible = false;
    } else if (tetherLineEl) {
      tetherLineEl.setAttribute("opacity", "0");
    }
  }

  function clampToStage(): void {
    if (!stageEl) return;
    const { actorW, actorH } = dims;
    syncCompanionOnResize(companion, stageEl.getBoundingClientRect(), actorW, actorH);
  }

  function placeOnInitialSurface(): void {
    if (!stageEl || initializedPosition) return;
    initializedPosition = true;
    const { actorW, actorH } = dims;
    const sRect = stageEl.getBoundingClientRect();
    const scrollEl = stageEl.querySelector<HTMLElement>("[data-companion-scroll]");
    placeCompanionOnInitialSurface(
      companion,
      sRect,
      scrollEl,
      scrollEl?.getBoundingClientRect() ?? null,
      actorW,
      actorH,
      reducedMotion || store.settings.companionBehavior === "still",
    );
  }

  function handlePointerDown(event: PointerEvent): void {
    if (reducedMotion) return;
    if (!store.settings.companionDraggable) return;
    if (event.button !== 0 || !stageEl || !actorEl) return;
    event.preventDefault();
    actorEl.setPointerCapture(event.pointerId);
    const sRect = stageEl.getBoundingClientRect();
    cachedStageRect = sRect;
    beginPointerDrag(
      companion,
      event.clientX - sRect.left,
      event.clientY - sRect.top,
      dims.actorW,
      dims.actorH,
    );
  }

  function handlePointerMove(event: PointerEvent): void {
    if (reducedMotion || !stageEl) return;
    const sRect = cachedStageRect ?? stageEl.getBoundingClientRect();
    updatePointerDrag(companion, event.clientX - sRect.left, event.clientY - sRect.top);
  }

  function handlePointerEnd(event: PointerEvent): void {
    if (endPointerDrag(companion)) {
      hideTether();
    }
    try {
      actorEl?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is already released.
    }
  }

  function applyPoseDom(timeSec: number): void {
    if (!actorEl || !rigEl || !shadowEl || !emoteEl || !emoteBubbleEl || !dozeBubbleEl) return;
    const drawX = companion.x + companion.drag.springX;
    const drawY = companion.y + companion.drag.springY;
    actorEl.style.transform = `translate3d(${drawX.toFixed(1)}px, ${drawY.toFixed(1)}px, 0)`;

    const p = companion.pose;
    // Display size is 2 CSS px per MC pixel at scale=1 (medium applies COMPANION_BASE_SCALE=1.3)
    const rigScale = (2 * dims.scale) / RIG_PIXEL_UNIT;
    rigEl.style.transform = `scale3d(${rigScale}, ${rigScale}, ${rigScale}) translate3d(${(p.bodyX * POS_SCALE).toFixed(1)}px, ${(p.bobY * POS_SCALE).toFixed(1)}px, ${(p.bodyZ * POS_SCALE).toFixed(1)}px) scaleY(${p.scaleY.toFixed(3)}) rotateZ(${p.bodyRz.toFixed(1)}deg) rotateY(${p.bodyRy.toFixed(1)}deg) rotateX(${p.bodyRx.toFixed(1)}deg)`;
    if (rigParts) {
      const torsoRxRad = (p.torsoRx * Math.PI) / 180;
      const torsoRyRad = (p.torsoRy * Math.PI) / 180;
      const torsoRzRad = (p.torsoRz * Math.PI) / 180;
      const shoulderDx = 48 * Math.sin(torsoRzRad);
      const shoulderDy =
        p.torsoY * POS_SCALE + 48 * (1 - Math.cos(torsoRxRad) * Math.cos(torsoRzRad));
      const shoulderDz = -48 * Math.sin(torsoRxRad);
      const armTwistDz = 22 * Math.sin(torsoRyRad);
      const armTwistDx = 22 * (1 - Math.cos(torsoRyRad));

      rigParts.head.style.transform = `translate3d(${shoulderDx.toFixed(1)}px, ${(p.headY * POS_SCALE + shoulderDy).toFixed(1)}px, ${(p.headZ * POS_SCALE + shoulderDz).toFixed(1)}px) rotateX(${p.headRx.toFixed(1)}deg) rotateY(${p.headRy.toFixed(1)}deg) rotateZ(${p.headRz.toFixed(1)}deg)`;
      rigParts.torso.style.transform = `translateY(${(p.torsoY * POS_SCALE).toFixed(1)}px) rotateX(${p.torsoRx.toFixed(1)}deg) rotateY(${p.torsoRy.toFixed(1)}deg) rotateZ(${p.torsoRz.toFixed(1)}deg)`;
      rigParts.lArm.style.transform = `translate3d(${(shoulderDx - armTwistDx).toFixed(1)}px, ${(p.armY * POS_SCALE + shoulderDy).toFixed(1)}px, ${(shoulderDz - armTwistDz).toFixed(1)}px) rotateX(${p.lArmRx.toFixed(1)}deg) rotateY(${p.lArmRy.toFixed(1)}deg) rotateZ(${p.lArmRz.toFixed(1)}deg)`;
      rigParts.rArm.style.transform = `translate3d(${(shoulderDx + armTwistDx).toFixed(1)}px, ${(p.armY * POS_SCALE + shoulderDy).toFixed(1)}px, ${(shoulderDz + armTwistDz).toFixed(1)}px) rotateX(${p.rArmRx.toFixed(1)}deg) rotateY(${p.rArmRy.toFixed(1)}deg) rotateZ(${p.rArmRz.toFixed(1)}deg)`;
      rigParts.lLeg.style.transform = `translateZ(0.15px) rotateX(${p.lLegRx.toFixed(1)}deg) rotateY(${p.lLegRy.toFixed(1)}deg) rotateZ(${p.lLegRz.toFixed(1)}deg)`;
      rigParts.rLeg.style.transform = `translateZ(-0.15px) rotateX(${p.rLegRx.toFixed(1)}deg) rotateY(${p.rLegRy.toFixed(1)}deg) rotateZ(${p.rLegRz.toFixed(1)}deg)`;
      rigParts.lShin.style.transform = `rotateX(${p.lShinRx.toFixed(1)}deg)`;
      rigParts.rShin.style.transform = `rotateX(${p.rShinRx.toFixed(1)}deg)`;
    }

    const propState = computePropRenderState(companion);
    if (sceneEl) {
      const nextOrigin =
        (propState.kind === "grass" ||
          propState.kind === "workbench" ||
          propState.kind === "chest") &&
        propState.appear > 0.01
          ? `50% ${(50 - 110 * propState.appear).toFixed(1)}%`
          : "";
      if (nextOrigin !== lastScenePerspectiveOrigin) {
        sceneEl.style.perspectiveOrigin = nextOrigin;
        lastScenePerspectiveOrigin = nextOrigin;
      }
    }
    if (propHandles) {
      applyPropRenderState(propHandles, propState, rigScale, companion.facing);
    }

    if (badgeParticleHostEl) {
      const showBadgeParticles =
        propState.particleTheme === "badge" && propState.particlePhase > 0.02;
      if (showBadgeParticles !== lastBadgeParticlesVisible) {
        badgeParticleHostEl.style.display = showBadgeParticles ? "block" : "none";
        lastBadgeParticlesVisible = showBadgeParticles;
      }
      if (showBadgeParticles) {
        badgeParticleHostEl.style.transform = `translate3d(${propState.badgeParticleX.toFixed(1)}px, ${propState.badgeParticleY.toFixed(1)}px, 0)`;
        updateParticlePool(badgeParticles, PARTICLE_COLORS.badge, propState.particlePhase, 20);
      }
    }

    const lieFactor = Math.min(1, Math.abs(p.bodyRx) / 84);
    if (store.settings.companionShowEmotes) {
      const emote = getEmoteDescriptor(companion, timeSec);
      const isVisible = emote.kind !== "none";
      if (isVisible !== lastEmoteVisible) {
        emoteEl.classList.toggle("visible", isVisible);
        lastEmoteVisible = isVisible;
      }
      if (isVisible) {
        const emoteOffsetX =
          companion.state === "sleep" ? -22 * companion.facing * dims.scale * lieFactor : 0;
        const emoteOffsetY =
          companion.state === "sleep"
            ? 38 * dims.scale * lieFactor
            : companion.state === "crawl"
              ? 42 * dims.scale
              : Math.max(0, p.bobY * 1.15 * dims.scale);
        emoteEl.style.transform = `translate3d(calc(-50% + ${emoteOffsetX.toFixed(1)}px), ${emoteOffsetY.toFixed(1)}px, 0)`;
      }
      if (emote.kind === "bubble") {
        const text = t(
          store.locale,
          emote.key === "greet" ? "companion.emoteGreet" : "companion.emoteShush",
        );
        if (lastEmoteKind !== "bubble") {
          emoteBubbleEl.style.display = "inline-flex";
          dozeBubbleEl.style.display = "none";
          lastEmoteKind = "bubble";
        }
        if (text !== lastEmoteText) {
          emoteBubbleEl.textContent = text;
          lastEmoteText = text;
        }
      } else if (emote.kind === "doze") {
        const countStr = String(emote.count);
        if (lastEmoteKind !== "doze") {
          emoteBubbleEl.style.display = "none";
          dozeBubbleEl.style.display = "inline-flex";
          lastEmoteKind = "doze";
        }
        if (countStr !== lastDozeCount) {
          dozeBubbleEl.dataset.count = countStr;
          lastDozeCount = countStr;
        }
      } else {
        lastEmoteKind = "none";
      }
    } else if (lastEmoteVisible) {
      emoteEl.classList.remove("visible");
      lastEmoteVisible = false;
      lastEmoteKind = "none";
    }

    let shadowOpacity = "0";
    let shadowTransform = "translateX(-50%) scale(1)";
    if (store.settings.companionShowShadow) {
      if (isAirborneState(companion.state)) {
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
      shadowEl.style.opacity = shadowOpacity;
      lastShadowOpacity = shadowOpacity;
    }
    if (shadowTransform !== lastShadowTransform) {
      shadowEl.style.transform = shadowTransform;
      lastShadowTransform = shadowTransform;
    }
  }

  $effect(() => {
    const host = propStageEl;
    if (!host || isCoarsePointer) return;
    propHandles = createPropRig(host);
    if (rigParts) {
      attachHandheldProp(rigParts.rHandMount, propHandles);
    }
  });

  $effect(() => {
    const host = badgeParticleHostEl;
    if (!host || isCoarsePointer) return;
    host.replaceChildren();
    badgeParticles = createParticlePool(host, BADGE_PARTICLE_VECTORS);
    lastBadgeParticlesVisible = false;
  });

  $effect(() => {
    const targetRigEl = rigEl;
    const preset = store.settings.companionSkinPreset;
    const slimArms = resolvedSlimArms;
    const customUrl = companionState.customSkinDataUrl;
    if (!targetRigEl || isCoarsePointer) return;

    const seq = ++skinRequestSeq;
    const presetUrl = BUILTIN_SKIN_PRESETS[preset].url;

    const applySkin = async () => {
      let loaded = customUrl ? await loadSkinCanvasFromUrl(customUrl) : null;
      if (!loaded) {
        loaded = await loadSkinCanvasFromUrl(presetUrl);
      }
      if (seq !== skinRequestSeq || !rigEl || !loaded) return;
      rigParts = buildRigDom(rigEl, loaded.canvas, slimArms);
      if (propHandles) attachHandheldProp(rigParts.rHandMount, propHandles);
      applyPoseDom(performance.now() / 1000);
    };

    void applySkin();
  });

  $effect(() => {
    void store.settings.companionSize;
    surfacesDirty = true;
    if (!stageEl || !initializedPosition) return;
    clampToStage();
    syncLoopFn?.();
  });

  $effect(() => {
    void store.filteredMods.length;
    surfacesDirty = true;
  });

  $effect(() => {
    const s = store.settings;
    void s.showModIcons;
    void s.showSecondaryName;
    void s.showVersion;
    void s.showSideBadges;
    void s.showCategories;
    void s.showFilenames;
    void s.listDensity;
    void s.descriptionLines;
    void s.translatedDesc;
    void s.showMissingZhBadge;
    void s.showSearchFallbacks;
    void s.platformLinksVisibility;
    surfacesDirty = true;
  });

  $effect(() => {
    if (!store.settings.companionDraggable && cancelPointerDrag(companion)) {
      hideTether();
    }
  });

  $effect(() => {
    const viewKey = `${store.view}:${store.activeMode}:${store.activeServer?.id ?? ""}`;
    if (lastViewKey && viewKey !== lastViewKey) {
      surfacesDirty = true;
      detachCompanionOnViewChange(companion);
    }
    lastViewKey = viewKey;
  });

  $effect(() => {
    void previewDockOpen;
    surfacesDirty = true;
    const timer = setTimeout(() => {
      surfacesDirty = true;
      clampToStage();
    }, 180);
    return () => clearTimeout(timer);
  });

  $effect(() => {
    void stageEl;
    void reducedMotion;
    void isCoarsePointer;
    void store.settings.companionShowShadow;
    void store.settings.companionShowEmotes;
    void store.locale;
    syncLoopFn?.();
  });

  onMount(() => {
    const coarseMq = window.matchMedia("(pointer: coarse)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    isCoarsePointer = coarseMq.matches;
    osPrefersReducedMotion = motionMq.matches;

    const onCoarseChange = (e: MediaQueryListEvent) => {
      isCoarsePointer = e.matches;
      syncLoop();
    };
    const onMotionChange = (e: MediaQueryListEvent) => {
      osPrefersReducedMotion = e.matches;
      syncLoop();
    };
    coarseMq.addEventListener("change", onCoarseChange);
    motionMq.addEventListener("change", onMotionChange);

    const onWindowPointerMove = (e: PointerEvent) => {
      if (!stageEl || reducedMotion || !cachedStageRect) return;
      companion.hoverX = e.clientX - cachedStageRect.left;
      companion.hoverY = e.clientY - cachedStageRect.top;
    };
    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });

    const onWindowResize = () => {
      if (!stageEl) return;
      cachedStageRect = stageEl.getBoundingClientRect();
      surfacesDirty = true;
      clampToStage();
    };
    window.addEventListener("resize", onWindowResize, { passive: true });

    const onGlobalScroll = () => {
      scrollSurfacesDirty = true;
    };
    document.addEventListener("scroll", onGlobalScroll, { capture: true, passive: true });

    const onDocumentClick = () => {
      surfacesDirty = true;
    };
    document.addEventListener("click", onDocumentClick, { capture: true });

    let resizeObserver: ResizeObserver | null = null;
    if (stageEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        if (stageEl) cachedStageRect = stageEl.getBoundingClientRect();
        surfacesDirty = true;
        clampToStage();
        if (reducedMotion) renderReducedStaticFrame();
      });
      resizeObserver.observe(stageEl);
    }

    let rafId = 0;
    let lastTs = performance.now();

    function renderReducedStaticFrame(): void {
      if (!stageEl || isCoarsePointer) return;
      cachedSurfaces = scanSurfaces(stageEl);
      surfacesDirty = false;
      scrollSurfacesDirty = false;
      stepCompanionPhysics(companion, 0, cachedSurfaces, {
        reducedMotion: true,
        behavior: store.settings.companionBehavior,
        actorW: dims.actorW,
        actorH: dims.actorH,
        lookAtCursor: false,
        scrollReact: false,
      });
      const staticPose = computeTargetPose(companion, companionState.activeClips, {
        reducedMotion: true,
        lookAtCursor: false,
        actorW: dims.actorW,
        actorH: dims.actorH,
      });
      resetPoseTransition(companion, staticPose);
      if (lastTetherVisible) {
        hideTether();
      }
      applyPoseDom(0);
    }

    function stopLoop(): void {
      if (rafId !== 0) {
        cancelAnimationFrame(rafId);
        rafId = 0;
      }
    }

    const loop = (now: number) => {
      if (isCoarsePointer || !stageEl || document.hidden || reducedMotion) {
        rafId = 0;
        if (reducedMotion && !isCoarsePointer && stageEl) {
          renderReducedStaticFrame();
        }
        return;
      }

      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      placeOnInitialSurface();
      if (
        !cachedSurfaces ||
        surfacesDirty ||
        (scrollSurfacesDirty && now - lastSurfaceScanMs >= 120) ||
        (isMovingState(companion.state) && now - lastSurfaceScanMs >= 200)
      ) {
        cachedSurfaces = scanSurfaces(stageEl);
        surfacesDirty = false;
        scrollSurfacesDirty = false;
        lastSurfaceScanMs = now;
      }
      const tether = stepCompanionPhysics(companion, dt, cachedSurfaces, {
        reducedMotion: false,
        behavior: store.settings.companionBehavior,
        actorW: dims.actorW,
        actorH: dims.actorH,
        lookAtCursor: store.settings.companionLookAtCursor,
        scrollReact: store.settings.companionScrollReact,
        hovered: Boolean(actorEl?.matches(":hover")),
      });
      if (tetherLineEl) {
        if (tether.visible) {
          tetherLineEl.setAttribute("x1", String(tether.x1));
          tetherLineEl.setAttribute("y1", String(tether.y1));
          tetherLineEl.setAttribute("x2", String(tether.x2));
          tetherLineEl.setAttribute("y2", String(tether.y2));
          tetherLineEl.setAttribute("stroke", tether.color);
          tetherLineEl.setAttribute("opacity", String(tether.opacity));
          lastTetherVisible = true;
        } else if (lastTetherVisible) {
          hideTether();
        }
      }
      const target = computeTargetPose(companion, companionState.activeClips, {
        reducedMotion: false,
        lookAtCursor: store.settings.companionLookAtCursor,
        actorW: dims.actorW,
        actorH: dims.actorH,
      });
      blendPose(companion, target, dt);
      applyPoseDom(now / 1000);

      rafId = requestAnimationFrame(loop);
    };

    function syncLoop(): void {
      if (isCoarsePointer || !stageEl || document.hidden) {
        stopLoop();
        return;
      }
      if (reducedMotion) {
        stopLoop();
        renderReducedStaticFrame();
        return;
      }
      if (rafId === 0) {
        lastTs = performance.now();
        rafId = requestAnimationFrame(loop);
      }
    }

    syncLoopFn = syncLoop;
    document.addEventListener("visibilitychange", syncLoop);
    syncLoop();

    return () => {
      syncLoopFn = null;
      stopLoop();
      resizeObserver?.disconnect();
      document.removeEventListener("visibilitychange", syncLoop);
      coarseMq.removeEventListener("change", onCoarseChange);
      motionMq.removeEventListener("change", onMotionChange);
      window.removeEventListener("pointermove", onWindowPointerMove);
      window.removeEventListener("resize", onWindowResize);
      document.removeEventListener("scroll", onGlobalScroll, { capture: true });
      document.removeEventListener("click", onDocumentClick, { capture: true });
    };
  });

  onDestroy(() => {
    skinRequestSeq += 1;
  });
</script>

{#if !isCoarsePointer}
  <svg class="companion-tether-svg" aria-hidden="true">
    <line
      bind:this={tetherLineEl}
      x1="0"
      y1="0"
      x2="0"
      y2="0"
      stroke="var(--companion-tether)"
      stroke-width="2"
      stroke-dasharray="3 3"
      stroke-linecap="round"
      opacity="0"
    />
  </svg>

  <div class="companion-overlay-root">
    <div bind:this={badgeParticleHostEl} class="companion-badge-particles" aria-hidden="true"></div>
    <div
      bind:this={actorEl}
      class={[
        "companion-actor",
        store.settings.companionDraggable && !reducedMotion ? "" : "companion-actor-passthrough",
      ].join(" ")}
      style={`--companion-scale: ${dims.scale};`}
      role="group"
      aria-label={t(store.locale, "companion.ariaLabel")}
      onpointerdown={handlePointerDown}
      onpointermove={handlePointerMove}
      onpointerup={handlePointerEnd}
      onpointercancel={handlePointerEnd}
    >
      <div class="companion-actions">
        <button
          type="button"
          class="companion-action"
          aria-label={t(store.locale, "companion.hide")}
          onpointerdown={(e) => e.stopPropagation()}
          onclick={() => store.updateSettings({ companionEnabled: false })}
        >
          <X class="size-2.5" aria-hidden="true" />
        </button>
        <button
          type="button"
          class="companion-action"
          aria-label={t(store.locale, "companion.settings")}
          onpointerdown={(e) => e.stopPropagation()}
          onpointerenter={onPrefetchSettings}
          onfocus={onPrefetchSettings}
          onclick={(e) => {
            // Dialog restores focus to this button on close; blur so :focus-within doesn't pin the actions open.
            if (e.detail > 0) e.currentTarget.blur();
            onOpenSettings?.();
          }}
        >
          <Settings class="size-2.5" aria-hidden="true" />
        </button>
      </div>
      <div bind:this={emoteEl} class="companion-emote" aria-hidden="true">
        <span bind:this={emoteBubbleEl} class="companion-emote-bubble"></span>
        <span bind:this={dozeBubbleEl} class="companion-doze-bubble" data-count="1">
          <span class="companion-z companion-z-1">z</span>
          <span class="companion-z companion-z-2">Z</span>
          <span class="companion-z companion-z-3">Z</span>
        </span>
      </div>
      <div bind:this={shadowEl} class="companion-ground-shadow" aria-hidden="true"></div>
      <div
        bind:this={sceneEl}
        class="mc-scene"
        role="img"
        aria-label={t(store.locale, "companion.ariaLabel")}
      >
        <div bind:this={propStageEl} class="mc-prop-stage" aria-hidden="true"></div>
        <div bind:this={rigEl} class="mc-rig" aria-hidden="true"></div>
      </div>
    </div>
  </div>
{/if}
