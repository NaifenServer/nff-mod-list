<script lang="ts">
  import { Select as SelectPrimitive } from "bits-ui";
  import { cn, type WithoutChild } from "../../lib/utils.js";

  let {
    ref = $bindable(null),
    class: className,
    sideOffset = 4,
    portalProps,
    children,
    ...restProps
  }: WithoutChild<SelectPrimitive.ContentProps> & {
    portalProps?: SelectPrimitive.PortalProps;
  } = $props();
</script>

<SelectPrimitive.Portal {...portalProps}>
  <SelectPrimitive.Content
    bind:ref
    {sideOffset}
    data-slot="select-content"
    class={cn(
      "bg-popover text-popover-foreground z-[70] max-h-64 min-w-[8rem] overflow-x-hidden overflow-y-auto overscroll-contain rounded-lg border p-1 shadow-md",
      className,
    )}
    {...restProps}
  >
    <SelectPrimitive.Viewport class="w-full min-w-[var(--bits-select-anchor-width)]">
      {@render children?.()}
    </SelectPrimitive.Viewport>
  </SelectPrimitive.Content>
</SelectPrimitive.Portal>
