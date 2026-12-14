<script lang="ts">
  import type { ModItem } from "../../../domain/schema.js";
  import { getModPixelSprite } from "./pixelSprites.js";

  let {
    mod,
    size = 48,
  }: {
    mod: Pick<ModItem, "iconUrl" | "modId" | "kind" | "categories" | "nameEn" | "nameZh">;
    size?: number;
  } = $props();

  let broken = $state(false);

  $effect(() => {
    void mod.iconUrl;
    broken = false;
  });

  const rects = $derived(getModPixelSprite(mod));
</script>

{#if mod.iconUrl && !broken}
  <img
    src={mod.iconUrl}
    alt={mod.nameZh ?? mod.nameEn}
    width={size}
    height={size}
    loading="lazy"
    decoding="async"
    onerror={() => (broken = true)}
    class="mc-pixel-img block shrink-0 select-none"
    style={`width:${size}px;height:${size}px;`}
  />
{:else}
  <svg
    viewBox="0 0 16 16"
    width={size}
    height={size}
    shape-rendering="crispEdges"
    class="block shrink-0 select-none"
    style={`width:${size}px;height:${size}px;`}
    aria-hidden="true"
  >
    {#each rects as r, i (`${r.x}:${r.y}:${i}`)}
      <rect x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
    {/each}
  </svg>
{/if}

<style>
.mc-pixel-img {
  image-rendering: pixelated;
  image-rendering: crisp-edges;
  object-fit: contain;
}
</style>
