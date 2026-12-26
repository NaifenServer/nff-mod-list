<script lang="ts">
  import { cn, type WithElementRef } from "../lib/utils.js";
  import type { HTMLAttributes } from "svelte/elements";

  let {
    ref = $bindable(null),
    orientation = "horizontal",
    class: className,
    ...restProps
  }: WithElementRef<HTMLAttributes<HTMLDivElement>> & {
    orientation?: "horizontal" | "vertical";
  } = $props();
</script>

<div
  bind:this={ref}
  role="separator"
  aria-orientation={orientation}
  data-slot="separator"
  class={cn(
    "bg-border shrink-0",
    orientation === "horizontal" ? "h-px w-full" : "h-full w-px",
    className,
  )}
  {...restProps}
>
</div>
