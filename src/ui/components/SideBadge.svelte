<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import { SIDE_TAG_LABELS, type SideRequirement, type SideTag } from "../../domain/schema.js";
  import { getSideTags } from "../../domain/side.js";
  import { Badge, type BadgeVariant, badgeVariants } from "../shadcn/badge/index.js";

  let {
    side,
    detail = "",
    activeSides = [],
    onToggleSide,
  }: {
    side: SideRequirement;
    detail?: string;
    activeSides?: readonly SideTag[];
    onToggleSide?: (side: SideTag) => void;
  } = $props();

  const variantMap: Record<SideTag, BadgeVariant> = {
    server: "serverOnly",
    client: "clientOptional",
    unknown: "unknown",
  };

  const tags = $derived(getSideTags(side));
</script>

<span class="inline-flex items-center gap-1">
  {#each tags as tag (tag)}
    {#if onToggleSide}
      {@const active = activeSides.includes(tag)}
      {@const baseTip = detail || SIDE_TAG_LABELS[tag]}
      <button
        type="button"
        onclick={() => onToggleSide(tag)}
        aria-pressed={active}
        data-tooltip={`${baseTip}（点击${active ? "取消筛选" : "筛选"}）`}
        data-tooltip-side="top"
        class={[
          badgeVariants({ variant: variantMap[tag] }),
          "cursor-pointer hover:brightness-95 dark:hover:brightness-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active ? "ring-1 ring-current/60 font-semibold" : "",
        ].join(" ")}
      >
        {#if tag === "server"}
          <Server />
        {:else if tag === "client"}
          <Monitor />
        {:else}
          <HelpCircle />
        {/if}
        <span>{SIDE_TAG_LABELS[tag]}</span>
      </button>
    {:else}
      <Badge
        variant={variantMap[tag]}
        data-tooltip={detail || SIDE_TAG_LABELS[tag]}
        data-tooltip-side="top"
      >
        {#if tag === "server"}
          <Server />
        {:else if tag === "client"}
          <Monitor />
        {:else}
          <HelpCircle />
        {/if}
        <span>{SIDE_TAG_LABELS[tag]}</span>
      </Badge>
    {/if}
  {/each}
</span>
