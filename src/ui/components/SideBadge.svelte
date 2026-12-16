<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import type { Locale, SideRequirement, SideTag } from "../../domain/schema.js";
  import { getSideTags } from "../../domain/side.js";
  import { t, translateSideDetail, translateSideTag } from "../../i18n/index.js";
  import { Badge, type BadgeVariant, badgeVariants } from "../shadcn/badge/index.js";

  let {
    side,
    detail = "",
    activeSides = [],
    locale,
    onToggleSide,
  }: {
    side: SideRequirement;
    detail?: string;
    activeSides?: readonly SideTag[];
    locale: Locale;
    onToggleSide?: (side: SideTag) => void;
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
    {#if onToggleSide}
      {@const active = activeSides.includes(tag)}
      {@const baseTip = resolvedDetail || label}
      <button
        type="button"
        onclick={() => onToggleSide(tag)}
        aria-pressed={active}
        data-tooltip={`${baseTip} (${t(
          locale,
          active ? "mod.clickToClearFilter" : "mod.clickToFilter",
        )})`}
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
        <span>{label}</span>
      </button>
    {:else}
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
    {/if}
  {/each}
</span>
