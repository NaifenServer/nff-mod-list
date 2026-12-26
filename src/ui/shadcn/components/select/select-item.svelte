<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { Select as SelectPrimitive } from "bits-ui";
  import { cn, type WithoutChild } from "../../lib/utils.js";

  let {
    ref = $bindable(null),
    class: className,
    value,
    label,
    children: childrenProp,
    ...restProps
  }: WithoutChild<SelectPrimitive.ItemProps> = $props();
</script>

<SelectPrimitive.Item
  bind:ref
  {value}
  {label}
  data-slot="select-item"
  class={cn(
    "data-[highlighted]:bg-accent data-[highlighted]:text-accent-foreground relative flex w-full cursor-pointer items-center justify-between gap-2 rounded-md py-1.5 pr-7 pl-2.5 text-xs outline-none select-none data-[disabled]:pointer-events-none data-[disabled]:opacity-50",
    className,
  )}
  {...restProps}
>
  {#snippet children({ selected, highlighted })}
    <span class="flex min-w-0 items-center gap-2 truncate">
      {#if childrenProp}
        {@render childrenProp({ selected, highlighted })}
      {:else}
        {label || value}
      {/if}
    </span>
    {#if selected}
      <span class="absolute right-2 flex size-3.5 items-center justify-center text-primary">
        <Check class="size-3.5" aria-hidden="true" />
      </span>
    {/if}
  {/snippet}
</SelectPrimitive.Item>
