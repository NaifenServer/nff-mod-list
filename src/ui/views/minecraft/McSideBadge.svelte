<script lang="ts">
  import type { SideRequirement } from "../../../domain/shared/catalogSchema.js";
  import type { Locale } from "../../../i18n/locale.js";
  import { getSideTags, type SideTag } from "../../../domain/shared/side.js";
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
    {const label = $derived(translateSideTag(tag, locale))}
    {const active = $derived(activeSides.includes(tag))}
    {
      const cls = $derived([
        "mc-side-badge",
        `mc-side-${tag}`,
        compact ? "mc-side-compact" : "",
        active ? "mc-side-active" : "",
      ]
        .filter(Boolean)
        .join(" "))
    }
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
        <span>{label}</span>
      </button>
    {:else}
      <span class={cls}>
        <span>{label}</span>
      </span>
    {/if}
  {/each}
</span>
