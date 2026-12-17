<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import type { Locale, SideRequirement, SideTag } from "../../domain/schema.js";
  import { getSideTags } from "../../domain/side.js";
  import { translateSideDetail, translateSideTag } from "../../i18n/index.js";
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
  const firstLabel = $derived(tags[0] ? translateSideTag(tags[0], locale) : "");
  const tooltipText = $derived(
    resolvedDetail && resolvedDetail !== firstLabel ? resolvedDetail : undefined,
  );
</script>

<span
  class={[
    "inline-flex items-center gap-1",
    !onToggleSide && tooltipText ? "cursor-help" : "",
  ].join(" ")}
  data-tooltip={!onToggleSide ? tooltipText : undefined}
  data-tooltip-side={!onToggleSide && tooltipText ? "top" : undefined}
>
  {#each tags as tag (tag)}
    {@const label = translateSideTag(tag, locale)}
    {#if onToggleSide}
      {@const active = activeSides.includes(tag)}
      <button
        type="button"
        onclick={() => onToggleSide(tag)}
        aria-pressed={active}
        data-tooltip={tooltipText}
        data-tooltip-side={tooltipText ? "top" : undefined}
        class={[
          badgeVariants({ variant: variantMap[tag] }),
          "cursor-pointer hover:brightness-95 dark:hover:brightness-110",
          active ? "ring-1 ring-current/60 font-semibold" : "",
        ].join(" ")}
      >
        {#if tag === "server"}
          <Server aria-hidden="true" />
        {:else if tag === "client"}
          <Monitor aria-hidden="true" />
        {:else}
          <HelpCircle aria-hidden="true" />
        {/if}
        <span>{label}</span>
      </button>
    {:else}
      <Badge variant={variantMap[tag]}>
        {#if tag === "server"}
          <Server aria-hidden="true" />
        {:else if tag === "client"}
          <Monitor aria-hidden="true" />
        {:else}
          <HelpCircle aria-hidden="true" />
        {/if}
        <span>{label}</span>
      </Badge>
    {/if}
  {/each}
</span>
