<script lang="ts">
  import { X } from "@lucide/svelte";
  import { Dialog as DialogPrimitive } from "bits-ui";
  import type { Snippet } from "svelte";
  import { cn, type WithoutChildrenOrChild } from "../../lib/utils.js";
  import DialogOverlay from "./dialog-overlay.svelte";

  let {
    ref = $bindable(null),
    class: className,
    overlayClass,
    showCloseButton = true,
    closeLabel = "Close",
    preventBodyPointerEvents = true,
    portalProps,
    children,
    ...restProps
  }: WithoutChildrenOrChild<DialogPrimitive.ContentProps> & {
    portalProps?: DialogPrimitive.PortalProps;
    children: Snippet;
    overlayClass?: string;
    showCloseButton?: boolean;
    closeLabel?: string;
  } = $props();
</script>

<DialogPrimitive.Portal {...portalProps}>
  <DialogOverlay class={overlayClass} />
  <DialogPrimitive.Content
    bind:ref
    data-slot="dialog-content"
    {preventBodyPointerEvents}
    class={cn(
      "fixed left-1/2 top-1/2 z-50 w-[min(512px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-hidden overscroll-contain rounded-xl border bg-background text-foreground shadow-lg focus:outline-none",
      className,
    )}
    {...restProps}
  >
    {@render children?.()}
    {#if showCloseButton}
      <DialogPrimitive.Close
        aria-label={closeLabel}
        class="ring-offset-background focus-visible:ring-ring/50 absolute top-3.5 right-3.5 inline-flex size-7 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground focus-visible:ring-[3px] focus-visible:outline-none cursor-pointer"
      >
        <X class="size-4" aria-hidden="true" />
        <span class="sr-only">{closeLabel}</span>
      </DialogPrimitive.Close>
    {/if}
  </DialogPrimitive.Content>
</DialogPrimitive.Portal>
