<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import type { Locale, SideRequirement, SideTag } from "../../domain/schema.js";
  import { getSideTags } from "../../domain/side.js";
  import { translateSideDetail, translateSideTag } from "../../i18n/index.js";
  import { Badge, type BadgeVariant } from "../shadcn/badge/index.js";

  let {
    side,
    detail = "",
    locale,
  }: {
    side: SideRequirement;
    detail?: string;
    locale: Locale;
  } = $props();

  const variantMap: Record<SideTag, BadgeVariant> = {
    server: "serverOnly",
    client: "clientOptional",
    unknown: "unknown",
  };

  const tags = $derived(getSideTags(side));
  const resolvedDetail = $derived(translateSideDetail(detail, locale));
</script>

<span class="inline-flex items-center gap-1">
  {#each tags as tag (tag)}
    {@const label = translateSideTag(tag, locale)}
    <Badge
      variant={variantMap[tag]}
      data-tooltip={resolvedDetail || label}
      data-tooltip-side="top"
    >
      {#if tag === "server"}
        <Server />
      {:else if tag === "client"}
        <Monitor />
      {:else}
        <HelpCircle />
      {/if}
      <span>{label}</span>
    </Badge>
  {/each}
</span>
