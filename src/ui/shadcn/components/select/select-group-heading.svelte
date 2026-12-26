<script lang="ts">
  import { Select as SelectPrimitive } from "bits-ui";
  import { cn } from "../../lib/utils.js";

  let {
    ref = $bindable(null),
    class: className,
    children,
    ...restProps
  }: SelectPrimitive.GroupHeadingProps = $props();
</script>

<SelectPrimitive.GroupHeading
  bind:ref
  data-slot="select-group-heading"
  class={cn("px-2 py-1 text-[0.6875rem] font-medium text-muted-foreground", className)}
  {...restProps}
>
  {@render children?.()}
</SelectPrimitive.GroupHeading>
