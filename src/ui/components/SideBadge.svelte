<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import { SIDE_TAG_LABELS, type SideRequirement, type SideTag } from "../../domain/schema.js";
  import { getSideTags } from "../../domain/side.js";
  import { Badge, type BadgeVariant } from "../shadcn/badge/index.js";

  let {
    side,
    detail = "",
  }: {
    side: SideRequirement;
    detail?: string;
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
  {/each}
</span>
