<script lang="ts">
  import { cn, type WithElementRef } from "../lib/utils.js";
  import type { HTMLInputAttributes } from "svelte/elements";

  let {
    ref = $bindable(null),
    value = $bindable(""),
    class: className,
    ...restProps
  }: WithElementRef<HTMLInputAttributes> & { value?: string } = $props();
</script>

<input
  bind:this={ref}
  bind:value
  data-slot="input"
  class={cn(
    "border-input bg-background placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 min-h-8 w-full min-w-0 rounded-md border px-2.5 py-1 text-xs shadow-xs outline-none transition-[color,box-shadow] focus-visible:ring-[3px] disabled:pointer-events-none disabled:cursor-not-allowed disabled:opacity-50",
    className,
  )}
  {...restProps}
/>
