<script lang="ts">
  import { X } from "@lucide/svelte";
  import { onDestroy, onMount } from "svelte";
  import { t } from "../../i18n/index.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import {
    type BadgeTarget,
    blendPose,
    computePropRenderState,
    computeTargetPose,
    createInitialCompanion,
    detachToFall,
    getActorDimensions,
    getEmoteDescriptor,
    isAnchoredState,
    type LedgeSurface,
    setState,
    stepCompanionPhysics,
    type SurfaceSnapshot,
    type WallSurface,
  } from "./physics.js";
  import {
    applyPropRenderState,
    attachHandheldProp,
    createPropRig,
    type PropRigHandles,
  } from "./props.js";
  import { buildRigDom, RIG_PIXEL_UNIT, type RigParts } from "./rig.js";
  import { buildProceduralSkin, loadSkinCanvasFromDataUrl } from "./skin.js";
  import { companionState } from "./state.svelte.js";

  let {
    stageEl,
    store,
    previewDockOpen = false,
  }: {
    stageEl: HTMLDivElement | null;
    store: CatalogStore;
    previewDockOpen?: boolean;
  } = $props();

  let isCoarsePointer = $state(false);
  let osPrefersReducedMotion = $state(false);
  let actorEl = $state<HTMLDivElement | null>(null);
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
  let badgeParticles: HTMLDivElement[] = [];
  const BADGE_PARTICLE_VECTORS: ReadonlyArray<[number, number]> = [
    [-14, -22],
    [12, -26],
    [-6, -30],
    [18, -16],
    [2, -20],
  ];
  const BADGE_PARTICLE_COLORS = ["#22d3ee", "#facc15", "#e2e8f0", "#38bdf8", "#a5f3fc"] as const;
  let skinRequestSeq = 0;
  let lastViewKey = "";
  let initializedPosition = false;
  let cachedSurfaces: SurfaceSnapshot | null = null;
  let surfacesDirty = true;
  let lastSurfaceScanMs = 0;
  const scrollTopByContainer = new WeakMap<Element, number>();
  const pet = createInitialCompanion(310, 120);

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
    return companionState.customSkinDataUrl ? companionState.detectedArmModel === "slim" : false;
  });

  function scanSurfaces(container: HTMLElement): SurfaceSnapshot {
    const sRect = container.getBoundingClientRect();
    const ledges: LedgeSurface[] = [];
    const walls: WallSurface[] = [];
    const scrollClipCache = new Map<Element, { top: number; bottom: number } | null>();

    const getScrollClipForEl = (node: Element): { top: number; bottom: number } | null => {
      const scrollEl = node.closest("[data-companion-scroll]");
      if (!scrollEl) return null;
      if (scrollClipCache.has(scrollEl)) return scrollClipCache.get(scrollEl) ?? null;
      const sr = scrollEl.getBoundingClientRect();
      let top = sr.top + 8;
      const thead = scrollEl.querySelector("thead");
      if (thead) {
        const tr = thead.getBoundingClientRect();
        if (tr.height > 0) {
          top = Math.max(top, tr.bottom + 4);
        }
      }
      const result = { top, bottom: sr.bottom - 16 };
      scrollClipCache.set(scrollEl, result);
      return result;
    };

    const { actorW, actorH } = dims;

    for (const el of container.querySelectorAll<HTMLElement>('[data-companion-surface="ledge"]')) {
      const r = el.getBoundingClientRect();
      if (r.width < 60 || r.height < 12) continue;
      const left = r.left - sRect.left;
      const right = r.right - sRect.left;
      const top = r.top - sRect.top;
      const bottom = r.bottom - sRect.top;

      if (top >= actorH + 6) {
        ledges.push({ el, kind: "ledge", left, right, top });
      }

      walls.push({
        el,
        side: "wall-left",
        x: left - actorW * 0.35,
        edgeX: left,
        top: Math.max(actorH + 6, top - actorH),
        bottom: Math.min(sRect.height - actorH, bottom - actorH),
      });
      walls.push({
        el,
        side: "wall-right",
        x: right - actorW * 0.65,
        edgeX: right,
        top: Math.max(actorH + 6, top - actorH),
        bottom: Math.min(sRect.height - actorH, bottom - actorH),
      });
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
        walls.push({
          el,
          side: "wall-left",
          x: sidebarEdgeX - 8,
          edgeX: sidebarEdgeX,
          top: actorH + 6,
          bottom: sRect.height - actorH,
        });
      }
    }

    walls.push({
      el: container,
      side: "wall-right",
      x: sRect.width - actorW,
      edgeX: sRect.width,
      top: actorH + 6,
      bottom: sRect.height - actorH,
    });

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
      walls,
      badges,
      sidebarEdgeX,
      getScrollClipForElement: (anchor) => {
        if (anchor instanceof Element) return getScrollClipForEl(anchor);
        return null;
      },
    };
  }

  function clampToStage(): void {
    if (!stageEl) return;
    const { actorW, actorH } = dims;
    const sRect = stageEl.getBoundingClientRect();
    const maxX = Math.max(0, sRect.width - actorW);
    const maxY = Math.max(0, sRect.height - actorH);
    if (pet.x > maxX) pet.x = maxX;
    if (pet.x < 0) pet.x = 0;
    if (pet.y > maxY) {
      pet.y = maxY;
      if (pet.surface === "air") {
        pet.anchorEl = null;
        pet.surface = "floor";
        pet.vy = 0;
      }
    }
    if (pet.y < 0) pet.y = 0;
  }

  function placeOnInitialSurface(): void {
    if (!stageEl || initializedPosition) return;
    initializedPosition = true;
    const { actorW, actorH } = dims;
    const sRect = stageEl.getBoundingClientRect();
    const scrollEl = stageEl.querySelector<HTMLElement>("[data-companion-scroll]");
    if (scrollEl) {
      const r = scrollEl.getBoundingClientRect();
      const top = r.top - sRect.top;
      if (top >= actorH + 6 && r.width > 80) {
        pet.anchorEl = scrollEl;
        pet.surface = "ledge";
        pet.x = Math.min(sRect.width - actorW - 8, r.left - sRect.left + Math.min(r.width - actorW - 16, 120));
        pet.y = top - actorH;
        setState(pet, reducedMotion || store.settings.companionBehavior === "still" ? "idle" : "walk");
        return;
      }
    }
    pet.anchorEl = null;
    pet.surface = "floor";
    pet.x = Math.max(12, sRect.width - actorW - 20);
    pet.y = Math.max(0, sRect.height - actorH);
    setState(pet, reducedMotion || store.settings.companionBehavior === "still" ? "idle" : "walk");
  }

  function handlePointerDown(event: PointerEvent): void {
    if (!store.settings.companionDraggable) return;
    if (event.button !== 0 || !stageEl || !actorEl) return;
    event.preventDefault();
    actorEl.setPointerCapture(event.pointerId);
    const sRect = stageEl.getBoundingClientRect();
    pet.pointerX = event.clientX - sRect.left;
    pet.pointerY = event.clientY - sRect.top;
    pet.lastPointerX = pet.pointerX;
    pet.lastPointerY = pet.pointerY;

    if (pet.state === "fall" || pet.state === "land") {
      pet.anchorEl = null;
      pet.surface = "air";
      setState(pet, "dragged");
    } else {
      pet.dragStartX = pet.x + dims.actorW / 2;
      pet.dragStartY = pet.y + dims.actorH / 2;
      pet.springX = 0;
      pet.springY = 0;
      pet.springVx = 0;
      pet.springVy = 0;
      pet.resistTime = 0;
      pet.resistTension = 0;
      setState(pet, "resist_drag");
    }
  }

  function handlePointerMove(event: PointerEvent): void {
    if (!stageEl) return;
    if (pet.state !== "resist_drag" && pet.state !== "dragged") return;
    const sRect = stageEl.getBoundingClientRect();
    pet.lastPointerX = pet.pointerX;
    pet.lastPointerY = pet.pointerY;
    pet.pointerX = event.clientX - sRect.left;
    pet.pointerY = event.clientY - sRect.top;
  }

  function handlePointerEnd(event: PointerEvent): void {
    if (pet.state === "resist_drag") {
      pet.resistTension = 0;
      tetherLineEl?.setAttribute("opacity", "0");
      setState(pet, pet.surface.startsWith("wall") ? "climb" : "idle");
    } else if (pet.state === "dragged") {
      const flingVx = Math.max(-420, Math.min(420, pet.dragVx * 0.75));
      const flingVy = Math.max(-360, Math.min(240, pet.dragVy * 0.75));
      detachToFall(pet, flingVx, flingVy);
    }
    try {
      actorEl?.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is already released.
    }
  }

  function applyPoseDom(timeSec: number): void {
    if (!actorEl || !rigEl || !shadowEl || !emoteEl || !emoteBubbleEl || !dozeBubbleEl) return;
    const drawX = pet.x + pet.springX;
    const drawY = pet.y + pet.springY;
    actorEl.style.transform = `translate3d(${drawX.toFixed(1)}px, ${drawY.toFixed(1)}px, 0)`;

    const p = pet.pose;
    // Display size is 2 CSS px per MC pixel at medium (scale=1); internal rig is RIG_PIXEL_UNIT (4px/MC px)
    const rigScale = (2 * dims.scale) / RIG_PIXEL_UNIT;
    rigEl.style.transform = `scale3d(${rigScale}, ${rigScale}, ${rigScale}) translate3d(${(p.bodyX * POS_SCALE).toFixed(1)}px, ${(p.bobY * POS_SCALE).toFixed(1)}px, ${(p.bodyZ * POS_SCALE).toFixed(1)}px) scaleY(${p.scaleY.toFixed(3)}) rotateZ(${p.bodyRz.toFixed(1)}deg) rotateY(${p.bodyRy.toFixed(1)}deg) rotateX(${p.bodyRx.toFixed(1)}deg)`;
    if (rigParts) {
      rigParts.head.style.transform = `translate3d(0, ${(p.headY * POS_SCALE).toFixed(1)}px, ${(p.headZ * POS_SCALE).toFixed(1)}px) rotateX(${p.headRx.toFixed(1)}deg) rotateY(${p.headRy.toFixed(1)}deg)`;
      rigParts.torso.style.transform = `translateY(${(p.torsoY * POS_SCALE).toFixed(1)}px) rotateX(${p.torsoRx.toFixed(1)}deg)`;
      rigParts.lArm.style.transform = `translateY(${(p.armY * POS_SCALE).toFixed(1)}px) rotateX(${p.lArmRx.toFixed(1)}deg) rotateZ(${p.lArmRz.toFixed(1)}deg)`;
      rigParts.rArm.style.transform = `translateY(${(p.armY * POS_SCALE).toFixed(1)}px) rotateX(${p.rArmRx.toFixed(1)}deg) rotateZ(${p.rArmRz.toFixed(1)}deg)`;
      rigParts.lLeg.style.transform = `translateZ(0.15px) rotateX(${p.lLegRx.toFixed(1)}deg)`;
      rigParts.rLeg.style.transform = `translateZ(-0.15px) rotateX(${p.rLegRx.toFixed(1)}deg)`;
      rigParts.lShin.style.transform = `rotateX(${p.lShinRx.toFixed(1)}deg)`;
      rigParts.rShin.style.transform = `rotateX(${p.rShinRx.toFixed(1)}deg)`;
    }

    const propState = computePropRenderState(pet, timeSec);
    if (propHandles) {
      applyPropRenderState(propHandles, propState, rigScale, pet.facing);
    }

    if (badgeParticleHostEl) {
      if (propState.particleTheme === "badge" && propState.particlePhase > 0.02) {
        badgeParticleHostEl.style.display = "block";
        badgeParticleHostEl.style.transform = `translate3d(${propState.badgeParticleX.toFixed(1)}px, ${propState.badgeParticleY.toFixed(1)}px, 0)`;
        const phase = propState.particlePhase;
        for (let i = 0; i < badgeParticles.length; i++) {
          const [vx, vy] = BADGE_PARTICLE_VECTORS[i];
          const el = badgeParticles[i];
          el.style.backgroundColor = BADGE_PARTICLE_COLORS[i % BADGE_PARTICLE_COLORS.length];
          el.style.opacity = Math.max(0, 1 - phase * 1.15).toFixed(2);
          el.style.transform = `translate3d(${(vx * phase).toFixed(1)}px, ${(vy * phase + 20 * phase * phase).toFixed(1)}px, 0)`;
        }
      } else {
        badgeParticleHostEl.style.display = "none";
      }
    }

    if (store.settings.companionShowEmotes) {
      const emote = getEmoteDescriptor(pet, timeSec);
      if (emote.kind === "bubble") {
        emoteBubbleEl.textContent = emote.text;
        emoteBubbleEl.style.display = "inline-flex";
        dozeBubbleEl.style.display = "none";
        emoteEl.classList.add("visible");
      } else if (emote.kind === "doze") {
        emoteBubbleEl.style.display = "none";
        dozeBubbleEl.style.display = "inline-flex";
        dozeBubbleEl.dataset.count = String(emote.count);
        emoteEl.classList.add("visible");
      } else {
        emoteEl.classList.remove("visible");
      }
    } else {
      emoteEl.classList.remove("visible");
    }

    if (!store.settings.companionShowShadow) {
      shadowEl.style.opacity = "0";
    } else {
      const airborne =
        pet.state === "fall" ||
        pet.state === "jump" ||
        pet.state === "dragged" ||
        pet.state === "climb" ||
        pet.state === "mount_wall" ||
        pet.state === "mantle";
      const horizontal = pet.state === "sleep" || pet.state === "crawl";
      shadowEl.style.opacity = airborne ? "0.14" : "1";
      shadowEl.style.transform = airborne
        ? "translateX(-50%) scale(0.65)"
        : horizontal
          ? "translateX(-50%) scaleX(1.65)"
          : "translateX(-50%) scale(1)";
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
    badgeParticles = BADGE_PARTICLE_VECTORS.map(() => {
      const el = document.createElement("div");
      el.className = "companion-particle";
      el.style.opacity = "0";
      host.appendChild(el);
      return el;
    });
  });

  $effect(() => {
    const targetRigEl = rigEl;
    const preset = store.settings.companionSkinPreset;
    const slimArms = resolvedSlimArms;
    const customUrl = companionState.customSkinDataUrl;
    if (!targetRigEl || isCoarsePointer) return;

    const seq = ++skinRequestSeq;
    if (customUrl) {
      void loadSkinCanvasFromDataUrl(customUrl).then((loaded) => {
        if (seq !== skinRequestSeq || !rigEl) return;
        const resolved = loaded?.canvas ?? buildProceduralSkin(preset);
        rigParts = buildRigDom(rigEl, resolved, slimArms);
        if (propHandles) attachHandheldProp(rigParts.rHandMount, propHandles);
      });
    } else {
      rigParts = buildRigDom(targetRigEl, buildProceduralSkin(preset), slimArms);
      if (propHandles) attachHandheldProp(rigParts.rHandMount, propHandles);
    }
  });

  $effect(() => {
    void store.settings.companionSize;
    surfacesDirty = true;
    if (!stageEl || !initializedPosition) return;
    const sRect = stageEl.getBoundingClientRect();
    if (pet.anchorEl?.isConnected) {
      pet.y = pet.anchorEl.getBoundingClientRect().top - sRect.top - dims.actorH;
    } else if (pet.surface === "floor") {
      pet.y = Math.max(0, sRect.height - dims.actorH);
    }
    clampToStage();
  });

  $effect(() => {
    void store.filteredMods.length;
    surfacesDirty = true;
  });

  $effect(() => {
    if (!store.settings.companionDraggable) {
      if (pet.state === "resist_drag") {
        pet.resistTension = 0;
        tetherLineEl?.setAttribute("opacity", "0");
        setState(pet, pet.surface.startsWith("wall") ? "climb" : "idle");
      } else if (pet.state === "dragged") {
        detachToFall(pet, 0, 0);
      }
    }
  });

  $effect(() => {
    const viewKey = `${store.view}:${store.activeMode}:${store.activeServer?.id ?? ""}`;
    if (lastViewKey && viewKey !== lastViewKey) {
      surfacesDirty = true;
      if (pet.anchorEl) {
        pet.anchorEl = null;
        if (pet.surface !== "floor") {
          detachToFall(pet, 0, -10);
        }
      }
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

  onMount(() => {
    const coarseMq = window.matchMedia("(pointer: coarse)");
    const motionMq = window.matchMedia("(prefers-reduced-motion: reduce)");
    isCoarsePointer = coarseMq.matches;
    osPrefersReducedMotion = motionMq.matches;

    const onCoarseChange = (e: MediaQueryListEvent) => {
      isCoarsePointer = e.matches;
    };
    const onMotionChange = (e: MediaQueryListEvent) => {
      osPrefersReducedMotion = e.matches;
    };
    coarseMq.addEventListener("change", onCoarseChange);
    motionMq.addEventListener("change", onMotionChange);

    const onWindowPointerMove = (e: PointerEvent) => {
      if (!stageEl) return;
      const sRect = stageEl.getBoundingClientRect();
      pet.hoverX = e.clientX - sRect.left;
      pet.hoverY = e.clientY - sRect.top;
    };
    window.addEventListener("pointermove", onWindowPointerMove, { passive: true });

    const onGlobalScroll = (ev: Event) => {
      surfacesDirty = true;
      const target = ev.target;
      if (!(target instanceof Element)) return;
      const prevTop = scrollTopByContainer.get(target) ?? target.scrollTop;
      const dy = target.scrollTop - prevTop;
      scrollTopByContainer.set(target, target.scrollTop);

      if (!store.settings.companionScrollReact) return;
      const restingOnRow = pet.surface === "row" && isAnchoredState(pet.state);
      if (
        restingOnRow &&
        pet.anchorEl instanceof Node &&
        target.contains(pet.anchorEl) &&
        Math.abs(dy) > 24
      ) {
        detachToFall(pet, (Math.random() - 0.5) * 60, -55);
      }
    };
    document.addEventListener("scroll", onGlobalScroll, { capture: true, passive: true });

    let resizeObserver: ResizeObserver | null = null;
    if (stageEl && typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        surfacesDirty = true;
        clampToStage();
      });
      resizeObserver.observe(stageEl);
    }

    let rafId = 0;
    let lastTs = performance.now();

    const loop = (now: number) => {
      const dt = Math.min(0.05, (now - lastTs) / 1000);
      lastTs = now;

      if (!isCoarsePointer && stageEl && !document.hidden) {
        placeOnInitialSurface();
        const moving =
          pet.state === "walk" ||
          pet.state === "sneak" ||
          pet.state === "crawl" ||
          pet.state === "jump" ||
          pet.state === "climb" ||
          pet.state === "fall" ||
          pet.state === "mantle" ||
          pet.state === "mount_wall";
        if (!cachedSurfaces || surfacesDirty || (moving && now - lastSurfaceScanMs >= 200)) {
          cachedSurfaces = scanSurfaces(stageEl);
          surfacesDirty = false;
          lastSurfaceScanMs = now;
        }
        const tether = stepCompanionPhysics(pet, dt, cachedSurfaces, {
          reducedMotion,
          behavior: store.settings.companionBehavior,
          actorW: dims.actorW,
          actorH: dims.actorH,
          lookAtCursor: store.settings.companionLookAtCursor,
        });
        if (tetherLineEl) {
          if (tether.visible) {
            tetherLineEl.setAttribute("x1", String(tether.x1));
            tetherLineEl.setAttribute("y1", String(tether.y1));
            tetherLineEl.setAttribute("x2", String(tether.x2));
            tetherLineEl.setAttribute("y2", String(tether.y2));
            tetherLineEl.setAttribute("stroke", tether.color);
            tetherLineEl.setAttribute("opacity", String(tether.opacity));
          } else {
            tetherLineEl.setAttribute("opacity", "0");
          }
        }
        const target = computeTargetPose(pet, companionState.activeClips, {
          lookAtCursor: store.settings.companionLookAtCursor,
          actorW: dims.actorW,
          actorH: dims.actorH,
        });
        blendPose(pet, target, dt);
        applyPoseDom(now / 1000);
      }

      rafId = requestAnimationFrame(loop);
    };
    rafId = requestAnimationFrame(loop);

    return () => {
      cancelAnimationFrame(rafId);
      resizeObserver?.disconnect();
      coarseMq.removeEventListener("change", onCoarseChange);
      motionMq.removeEventListener("change", onMotionChange);
      window.removeEventListener("pointermove", onWindowPointerMove);
      document.removeEventListener("scroll", onGlobalScroll, { capture: true });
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
      stroke="#10b981"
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
        store.settings.companionDraggable ? "" : "companion-actor-passthrough",
      ].join(" ")}
      style={`--companion-scale: ${dims.scale};`}
      role="img"
      aria-label={t(store.locale, "companion.ariaLabel")}
      onpointerdown={handlePointerDown}
      onpointermove={handlePointerMove}
      onpointerup={handlePointerEnd}
      onpointercancel={handlePointerEnd}
    >
      <button
        type="button"
        class="companion-dismiss"
        aria-label={t(store.locale, "companion.hide")}
        onpointerdown={(e) => e.stopPropagation()}
        onclick={() => store.updateSettings({ companionEnabled: false })}
      >
        <X class="size-2.5" aria-hidden="true" />
      </button>
      <div bind:this={emoteEl} class="companion-emote" aria-hidden="true">
        <span bind:this={emoteBubbleEl} class="companion-emote-bubble"></span>
        <span bind:this={dozeBubbleEl} class="companion-doze-bubble" data-count="1">
          <span class="companion-z companion-z-1">z</span>
          <span class="companion-z companion-z-2">Z</span>
          <span class="companion-z companion-z-3">Z</span>
        </span>
      </div>
      <div bind:this={shadowEl} class="companion-ground-shadow" aria-hidden="true"></div>
      <div class="mc-scene" aria-hidden="true">
        <div bind:this={propStageEl} class="mc-prop-stage"></div>
        <div bind:this={rigEl} class="mc-rig"></div>
      </div>
    </div>
  </div>
{/if}
