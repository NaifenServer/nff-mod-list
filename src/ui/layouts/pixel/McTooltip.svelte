<script lang="ts">
  import { computePosition, flip, offset, shift } from "@floating-ui/dom";
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import {
    t,
    translateCategory,
    translateSideDetail,
    translateSideRequirement,
  } from "../../../i18n/index.js";
  import { SIDE_RARITY_META } from "./pixelSprites.js";

  let {
    mod,
    anchorEl,
    locale,
  }: {
    mod: ModItem | null;
    anchorEl: HTMLElement | null;
    locale: Locale;
  } = $props();

  let tooltipEl = $state<HTMLDivElement | null>(null);
  let pos = $state<{ x: number; y: number }>({ x: -9999, y: -9999 });

  $effect(() => {
    const target = anchorEl;
    const floating = tooltipEl;
    const currentMod = mod;
    if (!target || !floating || !currentMod || !target.isConnected) {
      return;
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
    };
  });
</script>

{#if mod && anchorEl}
  {@const rarity = SIDE_RARITY_META[mod.side]}
  <div
    bind:this={tooltipEl}
    role="tooltip"
    class="mc-tooltip pointer-events-none fixed z-45 w-[320px] max-w-[calc(100vw-24px)] select-none"
    style={`left:${pos.x}px;top:${pos.y}px;`}
  >
    <div class="mc-tooltip-inner">
      <div class="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
        <span class="mc-tip-shadow text-[12px] leading-[18px]" style={`color:${rarity.color};`}>
          {mod.nameZh ?? mod.nameEn}
        </span>
        {#if mod.kind === "plugin"}
          <span class="mc-tip-shadow text-[12px] leading-[18px] text-[#DF9EFF]">
            [{t(locale, "pixel.pluginTag")}]
          </span>
        {/if}
        {#if !mod.nameZh}
          <span class="text-[12px] leading-[18px] text-[#777777]">
            {t(locale, "mod.missingZhBadge")}
          </span>
        {/if}
      </div>

      <div class="text-[12px] leading-[16px] text-[#AAAAAA]">
        {mod.nameZh ? mod.nameEn : mod.modId}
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
            {translateSideRequirement(mod.side, locale)}
          </span>
          <span class="text-[#9E9EB8]">({translateSideDetail(mod.sideDetail, locale)})</span>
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
