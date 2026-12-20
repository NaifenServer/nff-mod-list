<script lang="ts">
  import { computePosition, flip, offset, shift } from "@floating-ui/dom";
  import { getModDisplayNames } from "../../../domain/catalog.js";
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import {
    t,
    translateCategory,
    translateSideDetail,
    translateSideRequirement,
  } from "../../../i18n/index.js";
  import { getModDisplaySettings } from "../../shared/modDisplaySettings.js";
  import { shouldAttachDescribedBy } from "../../shared/tooltip.js";
  import { SIDE_RARITY_META } from "./pixelSprites.js";

  let {
    mod,
    anchorEl,
    locale,
    onPointerEnter,
    onPointerLeave,
  }: {
    mod: ModItem | null;
    anchorEl: HTMLElement | null;
    locale: Locale;
    onPointerEnter?: () => void;
    onPointerLeave?: () => void;
  } = $props();

  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());

  let tooltipEl = $state<HTMLDivElement | null>(null);
  let pos = $state<{ x: number; y: number }>({ x: -9999, y: -9999 });
  let dismissed = $state(false);

  $effect(() => {
    void mod?.id;
    void anchorEl;
    dismissed = false;
  });

  $effect(() => {
    const target = anchorEl;
    const floating = tooltipEl;
    const currentMod = mod;
    if (!target || !floating || !currentMod || dismissed || !target.isConnected) {
      return;
    }

    try {
      (floating as HTMLElement & { showPopover?: () => void }).showPopover?.();
    } catch {
      // Ignore if top-layer state is already active or unsupported
    }

    let cancelled = false;
    const rect = target.getBoundingClientRect();
    pos = {
      x: Math.max(8, Math.min(rect.right + 10, window.innerWidth - 340)),
      y: Math.max(8, Math.min(rect.top, window.innerHeight - 200)),
    };

    void computePosition(target, floating, {
      placement: "right-start",
      strategy: "fixed",
      middleware: [
        offset(10),
        flip({ fallbackPlacements: ["left-start", "bottom-start", "top-start"] }),
        shift({ padding: 12 }),
      ],
    }).then((result) => {
      if (!cancelled) {
        pos = { x: Math.round(result.x), y: Math.round(result.y) };
      }
    });

    return () => {
      cancelled = true;
      try {
        (floating as HTMLElement & { hidePopover?: () => void }).hidePopover?.();
      } catch {
        // Ignore if already detached
      }
    };
  });

  $effect(() => {
    const target = anchorEl;
    const floating = tooltipEl;
    const currentMod = mod;
    void locale;
    void settings.showMissingZhBadge;
    if (!target || !floating || !currentMod || dismissed || !target.isConnected) {
      return;
    }

    const ariaLabel = target.getAttribute("aria-label");
    const triggerName = ariaLabel && ariaLabel.trim() ? ariaLabel : (target.textContent ?? "");
    const tooltipText = floating.textContent ?? "";
    if (
      !shouldAttachDescribedBy(triggerName, tooltipText) ||
      target.hasAttribute("aria-describedby")
    ) {
      return;
    }

    target.setAttribute("aria-describedby", "pixel-tooltip");
    return () => {
      if (target.getAttribute("aria-describedby") === "pixel-tooltip") {
        target.removeAttribute("aria-describedby");
      }
    };
  });
</script>

<svelte:window
  onkeydown={(event) => {
    if (event.key === "Escape" && mod) {
      dismissed = true;
    }
  }}
/>

{#if mod && anchorEl && !dismissed}
  {@const rarity = SIDE_RARITY_META[mod.side]}
  {@const sideLabel = translateSideRequirement(mod.side, locale)}
  {@const sideDetail = translateSideDetail(mod.sideDetail, locale)}
  {@const names = getModDisplayNames(mod, locale)}
  <div
    bind:this={tooltipEl}
    id="pixel-tooltip"
    popover="hint"
    role="tooltip"
    onpointerenter={() => onPointerEnter?.()}
    onpointerleave={() => onPointerLeave?.()}
    class="mc-tooltip w-[320px] max-w-[calc(100vw-24px)] select-none"
    style={`left:${pos.x}px;top:${pos.y}px;`}
  >
    <div class="mc-tooltip-inner">
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span class="mc-tip-shadow text-[12px] leading-[18px]" style={`color:${rarity.color};`}>
          {names.primary}
        </span>
        {#if mod.kind === "plugin"}
          <span class="mc-tip-shadow text-[12px] leading-[18px] text-[#DF9EFF]">
            [{t(locale, "pixel.pluginTag")}]
          </span>
        {/if}
        {#if settings.showMissingZhBadge && locale === "zh-CN" && !mod.nameZh}
          <span class="text-[12px] leading-[18px] text-[#777777]">
            {t(locale, "mod.missingZhBadge")}
          </span>
        {/if}
      </div>

      <div class="text-[12px] leading-[16px] text-[#AAAAAA]">
        {names.secondary ?? mod.modId}
      </div>

      {#if mod.description}
        <p class="mt-1.5 line-clamp-4 text-[12px] leading-[18px] text-[#E4E4E4]">
          {mod.description}
        </p>
      {/if}

      <div class="mt-2 space-y-0.5 border-t border-[#321255] pt-1.5 text-[12px] leading-[17px]">
        {#if mod.categories.length > 0}
          <div class="text-[#FFAA00]">
            {t(locale, "pixel.tags")}
            {mod.categories.map((category) => translateCategory(category, locale)).join(" / ")}
          </div>
        {/if}
        <div class="flex flex-wrap items-baseline gap-x-1.5">
          <span style={`color:${rarity.color};`}>
            {sideLabel}
          </span>
          {#if sideDetail && sideDetail !== sideLabel}
            <span class="text-[#9E9EB8]">({sideDetail})</span>
          {/if}
        </div>
        <div class="text-[#789BFF]">v{mod.version}</div>
        <div class="truncate text-[#787886]">{mod.filename}</div>
      </div>

      <div class="mt-1.5 text-[12px] leading-[16px] text-[#FFFF55]">
        {t(locale, "pixel.inspectHint")}
      </div>
    </div>
  </div>
{/if}

<style>
.mc-tooltip {
  position: fixed;
  inset: auto;
  margin: 0;
  border: 0;
  background: rgba(16, 0, 16, 0.94);
  padding: 2px;
  box-shadow:
    0 -2px 0 0 rgba(16, 0, 16, 0.96),
    0 2px 0 0 rgba(16, 0, 16, 0.96),
    -2px 0 0 0 rgba(16, 0, 16, 0.96),
    2px 0 0 0 rgba(16, 0, 16, 0.96);
}

.mc-tooltip-inner {
  border: 2px solid transparent;
  border-image: linear-gradient(180deg, rgba(80, 0, 255, 0.78), rgba(40, 0, 127, 0.78)) 1;
  padding: 6px 8px;
}

.mc-tip-shadow {
  text-shadow: 2px 2px 0 #1f001f;
}
</style>
