<script lang="ts">
  import type { McPixelIconKind } from "../../views/minecraft/types.js";

  let {
    kind,
    size = 16,
  }: {
    kind: McPixelIconKind;
    size?: number;
  } = $props();
</script>

<svg
  width={size}
  height={size}
  viewBox="0 0 16 16"
  shape-rendering="crispEdges"
  aria-hidden="true"
  style="flex-shrink:0;display:block;"
>
  {#if kind === "grass"}
    <rect x="1" y="1" width="14" height="14" fill="#6b4423" />
    <rect x="1" y="1" width="14" height="5" fill="#52a435" />
    <rect x="3" y="6" width="3" height="2" fill="#52a435" />
    <rect x="10" y="6" width="3" height="1" fill="#52a435" />
    <rect x="5" y="10" width="2" height="2" fill="#4f3218" />
  {:else if kind === "copper"}
    <rect x="1" y="1" width="14" height="14" fill="#b86442" />
    <rect x="2" y="2" width="12" height="12" fill="#d97b54" />
    <rect x="3" y="3" width="4" height="4" fill="#4aa88c" />
    <rect x="9" y="9" width="4" height="4" fill="#4aa88c" />
  {:else if kind === "obsidian"}
    <rect x="1" y="1" width="14" height="14" fill="#140c1c" />
    <rect x="2" y="2" width="12" height="12" fill="#241536" />
    <rect x="3" y="5" width="4" height="3" fill="#5a189a" />
    <rect x="9" y="8" width="4" height="3" fill="#7b2cbf" />
  {:else if kind === "moss"}
    <rect x="1" y="1" width="14" height="14" fill="#5c636a" />
    <rect x="2" y="2" width="12" height="12" fill="#7a828a" />
    <rect x="2" y="2" width="6" height="5" fill="#558b2f" />
    <rect x="8" y="8" width="6" height="5" fill="#689f38" />
  {:else if kind === "amethyst"}
    <rect x="1" y="1" width="14" height="14" fill="#5a189a" />
    <rect x="2" y="2" width="12" height="12" fill="#9d4edd" />
    <rect x="3" y="3" width="5" height="5" fill="#e0aaff" />
  {:else if kind === "funnel"}
    <rect x="2" y="3" width="12" height="2" fill="currentColor" />
    <rect x="4" y="5" width="8" height="2" fill="currentColor" />
    <rect x="6" y="7" width="4" height="3" fill="currentColor" />
    <rect x="7" y="10" width="2" height="4" fill="currentColor" />
  {:else if kind === "sort"}
    <rect x="2" y="3" width="9" height="2" fill="currentColor" />
    <rect x="2" y="7" width="6" height="2" fill="currentColor" />
    <rect x="2" y="11" width="4" height="2" fill="currentColor" />
    <rect x="12" y="3" width="2" height="9" fill="currentColor" />
    <rect x="10" y="10" width="6" height="2" fill="currentColor" />
    <rect x="12" y="12" width="2" height="2" fill="currentColor" />
  {:else if kind === "gear"}
    <rect x="6" y="2" width="4" height="12" fill="currentColor" />
    <rect x="2" y="6" width="12" height="4" fill="currentColor" />
    <rect x="4" y="4" width="8" height="8" fill="currentColor" />
    <rect x="6" y="6" width="4" height="4" fill="#292726" />
  {:else if kind === "terminal"}
    <rect x="3" y="4" width="2" height="2" fill="#ffff55" />
    <rect x="5" y="6" width="2" height="2" fill="#ffff55" />
    <rect x="3" y="8" width="2" height="2" fill="#ffff55" />
    <rect x="8" y="10" width="5" height="2" fill="currentColor" />
  {:else if kind === "search"}
    <rect x="4" y="2" width="6" height="2" fill="currentColor" />
    <rect x="2" y="4" width="2" height="6" fill="currentColor" />
    <rect x="10" y="4" width="2" height="6" fill="currentColor" />
    <rect x="4" y="10" width="6" height="2" fill="currentColor" />
    <rect x="10" y="10" width="2" height="2" fill="currentColor" />
    <rect x="12" y="12" width="2" height="2" fill="currentColor" />
  {:else}
    <rect x="3" y="3" width="2" height="2" fill="currentColor" />
    <rect x="5" y="5" width="2" height="2" fill="currentColor" />
    <rect x="7" y="7" width="2" height="2" fill="currentColor" />
    <rect x="9" y="9" width="2" height="2" fill="currentColor" />
    <rect x="11" y="11" width="2" height="2" fill="currentColor" />
    <rect x="11" y="3" width="2" height="2" fill="currentColor" />
    <rect x="9" y="5" width="2" height="2" fill="currentColor" />
    <rect x="5" y="9" width="2" height="2" fill="currentColor" />
    <rect x="3" y="11" width="2" height="2" fill="currentColor" />
  {/if}
</svg>
