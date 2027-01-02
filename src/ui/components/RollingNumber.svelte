<script lang="ts">
  import { splitRollingCharacters } from "../enhancements/figures.js";

  let {
    value,
    class: className = "",
    live = false,
  }: {
    value: number;
    class?: string;
    live?: boolean;
  } = $props();

  const items = $derived(splitRollingCharacters(value));
  const digits = [0, 1, 2, 3, 4, 5, 6, 7, 8, 9] as const;
</script>

<span class={["figures", className].filter(Boolean).join(" ")}>
  <span class="sr-only" aria-live={live ? "polite" : undefined}>{value}</span>
  <span class="rolling-figures" aria-hidden="true">
    {#each items as item (item.key)}
      {#if item.kind === "digit"}
        <span class="rolling-digit-col">
          <span class="rolling-digit-track" style={`--digit:${item.digit};`}>
            {#each digits as d (d)}
              <span class="rolling-digit-cell">{d}</span>
            {/each}
          </span>
        </span>
      {:else}
        <span>{item.char}</span>
      {/if}
    {/each}
  </span>
</span>
