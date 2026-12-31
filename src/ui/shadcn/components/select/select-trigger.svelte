<script lang="ts">
  import { ChevronsUpDown } from "@lucide/svelte";
  import { Select as SelectPrimitive } from "bits-ui";
  import { cn, type WithoutChild } from "../../lib/utils.js";

  let {
    ref = $bindable(null),
    class: className,
    size = "default",
    children,
    ...restProps
  }: WithoutChild<SelectPrimitive.TriggerProps> & {
    size?: "sm" | "default";
  } = $props();
</script>

<SelectPrimitive.Trigger
  bind:ref
  data-slot="select-trigger"
  data-size={size}
  class={cn(
    "border-input bg-background text-foreground data-[placeholder]:text-muted-foreground focus-visible:border-ring focus-visible:ring-ring/50 inline-flex items-center justify-between gap-2 rounded-md border px-2.5 text-xs font-medium whitespace-nowrap select-none shadow-xs transition-[color,box-shadow,background-color] outline-none hover:bg-accent/60 focus-visible:ring-[3px] disabled:cursor-not-allowed disabled:opacity-50 data-[size=default]:min-h-8 data-[size=sm]:min-h-7 cursor-pointer",
    className,
  )}
  {...restProps}
>
  <span class="flex min-w-0 items-center gap-2 truncate">
    {@render children?.()}
  </span>
  <ChevronsUpDown class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
</SelectPrimitive.Trigger>
