<script lang="ts">
  import { ArrowLeftRight, HelpCircle, Monitor, Server } from "@lucide/svelte";
  import { SIDE_META, type SideRequirement } from "../../domain/schema.js";
  import { Badge, type BadgeVariant } from "../shadcn/badge/index.js";

  let {
    side,
    detail = "",
  }: {
    side: SideRequirement;
    detail?: string;
  } = $props();

  const variantMap: Record<SideRequirement, BadgeVariant> = {
    server_only: "serverOnly",
    both_required: "bothRequired",
    client_optional: "clientOptional",
    client_only: "clientOptional",
    unknown: "unknown",
  };
</script>

<Badge
  variant={variantMap[side]}
  data-tooltip={detail || SIDE_META[side].label}
  data-tooltip-side="top"
>
  {#if side === "server_only"}
    <Server />
  {:else if side === "both_required"}
    <ArrowLeftRight />
  {:else if side === "client_optional" || side === "client_only"}
    <Monitor />
  {:else}
    <HelpCircle />
  {/if}
  <span>{SIDE_META[side].label}</span>
</Badge>
