<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import type { Locale } from "../../i18n/locale.js";
  import { getSideTags } from "../../domain/shared/side.js";
  import type { SideRequirement } from "../../domain/shared/catalogSchema.js";
  import type { SideTag } from "../../domain/shared/side.js";
  import { translateSideTag } from "../../i18n/messages.js";
  import { Badge, type BadgeVariant, badgeVariants } from "../shadcn/lib/badge.js";

  let {
    side,
    activeSides = [],
    locale,
    onToggleSide,
    class: className = "",
  }: {
    side: SideRequirement;
    activeSides?: readonly SideTag[];
    locale: Locale;
    onToggleSide?: (side: SideTag) => void;
    class?: string;
  } = $props();

  const variantMap: Record<SideTag, BadgeVariant> = {
    server: "serverOnly",
    client: "clientOptional",
    unknown: "unknown",
  };

  const activeVariantMap: Record<SideTag, BadgeVariant> = {
    server: "serverOnlyActive",
    client: "clientOptionalActive",
    unknown: "unknownActive",
  };

  const tags = $derived(getSideTags(side));
</script>

<span class={["inline-flex items-center gap-1", className].filter(Boolean).join(" ")}>
  {#each tags as tag (tag)}
    {const label = $derived(translateSideTag(tag, locale))}
    {#if onToggleSide}
      {const active = $derived(activeSides.includes(tag))}
      <button
        type="button"
        data-companion-target="badge"
        onclick={() => onToggleSide(tag)}
        aria-pressed={active}
        class={[
          badgeVariants({ variant: active ? activeVariantMap[tag] : variantMap[tag] }),
          "cursor-pointer",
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
