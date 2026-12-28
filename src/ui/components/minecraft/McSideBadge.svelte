<script lang="ts">
  import { HelpCircle, Monitor, Server } from "@lucide/svelte";
  import type { SideRequirement } from "../../../domain/catalogSchema.js";
  import type { Locale } from "../../../domain/locale.js";
  import { getSideTags, type SideTag } from "../../../domain/side.js";
  import { translateSideTag } from "../../../i18n/messages.js";

  let {
    side,
    activeSides = [],
    locale,
    compact = false,
    onToggleSide,
  }: {
    side: SideRequirement;
    activeSides?: readonly SideTag[];
    locale: Locale;
    compact?: boolean;
    onToggleSide?: (side: SideTag) => void;
  } = $props();

  const tags = $derived(getSideTags(side));
</script>

<span class="mc-side-badge-group">
  {#each tags as tag (tag)}
    {@const label = translateSideTag(tag, locale)}
    {@const active = activeSides.includes(tag)}
    {@const cls = [
      "mc-side-badge",
      `mc-side-${tag}`,
      compact ? "mc-side-compact" : "",
      active ? "mc-side-active" : "",
    ]
      .filter(Boolean)
      .join(" ")}
    {#if onToggleSide}
      <button
        type="button"
        data-companion-target="badge"
        aria-pressed={active}
        class={`${cls} mc-side-btn`}
        onclick={() => {
          onToggleSide(tag);
        }}
      >
        {#if tag === "server"}
          <Server class="mc-side-icon" aria-hidden="true" />
        {:else if tag === "client"}
          <Monitor class="mc-side-icon" aria-hidden="true" />
        {:else}
          <HelpCircle class="mc-side-icon" aria-hidden="true" />
        {/if}
        <span>{label}</span>
      </button>
    {:else}
      <span class={cls}>
        {#if tag === "server"}
          <Server class="mc-side-icon" aria-hidden="true" />
        {:else if tag === "client"}
          <Monitor class="mc-side-icon" aria-hidden="true" />
        {:else}
          <HelpCircle class="mc-side-icon" aria-hidden="true" />
        {/if}
        <span>{label}</span>
      </span>
    {/if}
  {/each}
</span>
