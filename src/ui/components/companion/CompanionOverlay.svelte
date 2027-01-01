<script lang="ts">
  import { Settings, X } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    createCompanionRuntime,
    getActorDimensions,
    resolveCompanionSlimArms,
  } from "../../companion/runtime.js";
  import { companionState } from "../../companion/state.svelte.js";
  import { resolveReducedMotion } from "../../shared/motionPolicy.js";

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

  const runtime = createCompanionRuntime();

  const reducedMotion = $derived(
    resolveReducedMotion(store.settings.motionMode, osPrefersReducedMotion),
  );

  const dims = $derived(getActorDimensions(store.settings.companionSize));

  const slimArms = $derived(
    resolveCompanionSlimArms(
      store.settings.companionArmModel,
      store.settings.companionSkinPreset,
      companionState.customSkinDataUrl,
      companionState.detectedArmModel,
    ),
  );

  $effect(() => {
    runtime.setElements({
      stageEl,
      actorEl,
      sceneEl,
      rigEl,
      propStageEl,
      badgeParticleHostEl,
      shadowEl,
      emoteEl,
      emoteBubbleEl,
      dozeBubbleEl,
      tetherLineEl,
    });
  });

  $effect(() => {
    const s = store.settings;
    runtime.updateConfig({
      size: s.companionSize,
      behavior: s.companionBehavior,
      draggable: s.companionDraggable,
      lookAtCursor: s.companionLookAtCursor,
      scrollReact: s.companionScrollReact,
      showShadow: s.companionShowShadow,
      showEmotes: s.companionShowEmotes,
      reducedMotion,
      coarsePointer: isCoarsePointer,
      skinPreset: s.companionSkinPreset,
      customSkinDataUrl: companionState.customSkinDataUrl,
      slimArms,
      activeClips: companionState.activeClips,
      viewKey: `${store.view}:${store.activeMode}:${store.activeServer?.id ?? ""}`,
      emoteLabels: {
        greet: t(store.locale, "companion.emoteGreet"),
        shush: t(store.locale, "companion.emoteShush"),
      },
    });
  });

  $effect(() => {
    void store.filteredMods.length;
    runtime.invalidateSurfaces();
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
    runtime.invalidateSurfaces();
  });

  $effect(() => {
    void previewDockOpen;
    runtime.invalidateSurfaces();
    const timer = setTimeout(() => {
      runtime.invalidateSurfaces({ clamp: true });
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

    runtime.mount();

    return () => {
      runtime.destroy();
      coarseMq.removeEventListener("change", onCoarseChange);
      motionMq.removeEventListener("change", onMotionChange);
    };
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
      onpointerdown={(e) => runtime.handlePointerDown(e)}
      onpointermove={(e) => runtime.handlePointerMove(e)}
      onpointerup={(e) => runtime.handlePointerEnd(e)}
      onpointercancel={(e) => runtime.handlePointerEnd(e)}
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
