<script lang="ts">
  import type { Snippet } from "svelte";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { cn } from "../../shadcn/lib/utils.js";

  let {
    label,
    description,
    descriptionContent,
    badge,
    compact = false,
    dimmed = false,
    children,
  }: {
    label: string;
    description?: string;
    descriptionContent?: Snippet;
    badge?: string;
    compact?: boolean;
    dimmed?: boolean;
    children?: Snippet;
  } = $props();
</script>

<div
  class={cn(
    "flex items-center justify-between gap-3 px-3.5",
    compact ? "min-h-11 py-2" : "min-h-14 py-3",
    dimmed && "opacity-55",
  )}
>
  <div class="min-w-0 space-y-0.5">
    <div class="flex items-center gap-1.5 text-xs font-medium text-foreground select-none">
      <span class="truncate">{label}</span>
      {#if badge}
        <Badge variant="muted">{badge}</Badge>
      {/if}
    </div>
    {#if !compact}
      {#if descriptionContent}
        <p class="text-[0.6875rem] text-muted-foreground">
          {@render descriptionContent()}
        </p>
      {:else if description}
        <p class="text-[0.6875rem] text-muted-foreground">{description}</p>
      {/if}
    {/if}
  </div>
  <div class="shrink-0">
    {@render children?.()}
  </div>
</div>
