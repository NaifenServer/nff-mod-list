<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import type { SideRequirement, SideTag, UiLanguage } from "../../domain/schema.js";
  import { getSideTags } from "../../domain/side.js";
  import { Badge, type BadgeVariant, badgeVariants } from "../shadcn/badge/index.js";
  import { getCopy } from "../shared/i18n.js";

  let {
    side,
    detail = "",
    activeSides = [],
    language = "zh-CN",
    onToggleSide,
  }: {
    side: SideRequirement;
    detail?: string;
    activeSides?: readonly SideTag[];
    language?: UiLanguage;
    onToggleSide?: (side: SideTag) => void;
  } = $props();

  const variantMap: Record<SideTag, BadgeVariant> = {
    server: "serverOnly",
    client: "clientOptional",
    unknown: "unknown",
  };

  const tags = $derived(getSideTags(side));
  const t = $derived(getCopy(language));
</script>

<span class="inline-flex items-center gap-1">
  {#each tags as tag (tag)}
    {@const label = t.sideTagLabels[tag]}
    {#if onToggleSide}
      {@const active = activeSides.includes(tag)}
      {@const baseTip = detail || label}
      <button
        type="button"
        onclick={() => onToggleSide(tag)}
        aria-pressed={active}
        data-tooltip={`${baseTip} (${active ? t.clickToClearFilter : t.clickToFilter})`}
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
        data-tooltip={detail || label}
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
