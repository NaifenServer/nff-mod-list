<script lang="ts">
  import { getModDisplayNames } from "../../../domain/catalog.js";
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import ModIconPixel from "./ModIconPixel.svelte";
  import { SIDE_RARITY_META } from "./pixelSprites.js";

  let {
    items,
    selectedModId = null,
    showNames = false,
    locale,
    onHover,
    onLeave,
    onSelect,
  }: {
    items: readonly ModItem[];
    selectedModId?: string | null;
    showNames?: boolean;
    locale: Locale;
    onHover: (mod: ModItem, anchor: HTMLElement) => void;
    onLeave: (mod: ModItem) => void;
    onSelect: (mod: ModItem) => void;
  } = $props();

  let gridWidth = $state(0);

  const slotWidth = $derived(showNames ? 96 : 54);
  const cols = $derived(gridWidth > 0 ? Math.max(4, Math.floor(gridWidth / slotWidth)) : 12);
  const emptyTrailingCount = $derived(
    items.length === 0 ? 0 : (cols - (items.length % cols)) % cols,
  );
  const emptyIndices = $derived(Array.from({ length: emptyTrailingCount }, (_, i) => i));
</script>

<div bind:clientWidth={gridWidth} class="mc-grid-frame bg-[#555555] p-[2px]">
  <div class="grid justify-start" style={`grid-template-columns: repeat(${cols}, ${slotWidth}px);`}>
    {#each items as mod (mod.id)}
      {@const rarity = SIDE_RARITY_META[mod.side]}
      {@const isSelected = selectedModId === mod.id}
      {@const names = getModDisplayNames(mod, locale)}
      <button
        type="button"
        onclick={() => onSelect(mod)}
        aria-pressed={isSelected}
        onpointerenter={(e) => onHover(mod, e.currentTarget)}
        onpointerleave={() => onLeave(mod)}
        onfocus={(e) => onHover(mod, e.currentTarget)}
        onblur={() => onLeave(mod)}
        aria-label={names.secondary
        ? `${names.primary} (${names.secondary})`
        : names.primary}
        class={[
          "mc-slot group relative flex cursor-pointer select-none flex-col items-center justify-center",
          showNames ? "h-[74px] w-[96px] gap-1 px-1 py-1.5" : "h-[54px] w-[54px]",
          isSelected ? "mc-slot-selected" : "",
        ].join(" ")}
      >
        <div class="relative flex items-center justify-center">
          <ModIconPixel {mod} size={showNames ? 36 : 40} />
        </div>

        <span
          class="pointer-events-none absolute right-[3px] top-[3px] h-[6px] w-[6px] border border-[#100010]"
          style={`background:${rarity.pipBg};`}
          aria-hidden="true"
        ></span>

        {#if showNames}
          <span
            class="w-full truncate text-center text-[12px] leading-[14px] text-[#FFFFFF] mc-slot-label"
          >
            {names.primary}
          </span>
        {/if}

        <span
          class="pointer-events-none absolute inset-[2px] hidden bg-white/35 group-hover:block group-focus-visible:block"
          aria-hidden="true"
        ></span>
      </button>
    {/each}

    {#each emptyIndices as emptyIdx (emptyIdx)}
      <div
        class={[
          "mc-slot mc-slot-empty",
          showNames ? "h-[74px] w-[96px]" : "h-[54px] w-[54px]",
        ].join(" ")}
        aria-hidden="true"
      >
      </div>
    {/each}
  </div>
</div>

<style>
.mc-grid-frame {
  border-top: 2px solid #373737;
  border-left: 2px solid #373737;
  border-right: 2px solid #ffffff;
  border-bottom: 2px solid #ffffff;
}

.mc-slot {
  background: #8b8b8b;
  border-top: 2px solid #373737;
  border-left: 2px solid #373737;
  border-right: 2px solid #ffffff;
  border-bottom: 2px solid #ffffff;
}

.mc-slot:focus-visible {
  outline: 2px solid #ffff55;
  outline-offset: -2px;
  z-index: 2;
}

.mc-slot-selected {
  background: #6c6c56;
  outline: 2px solid #ffff55;
  outline-offset: -2px;
  z-index: 1;
}

.mc-slot-empty {
  pointer-events: none;
  opacity: 0.92;
}

.mc-slot-label {
  text-shadow: 1px 1px 0 #262626;
}
</style>
