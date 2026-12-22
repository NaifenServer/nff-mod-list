<script lang="ts">
  import { getModDescriptionDisplay } from "../../domain/catalog.js";
  import type { Locale, ModItem, TranslatedDescMode } from "../../domain/schema.js";
  import { t } from "../../i18n/index.js";
  import { Badge } from "../shadcn/badge/index.js";

  let {
    mod,
    locale,
    mode,
    fallback = "",
  }: {
    mod: Pick<ModItem, "description" | "translatedDescription">;
    locale: Locale;
    mode: TranslatedDescMode;
    fallback?: string;
  } = $props();

  const display = $derived(getModDescriptionDisplay(mod, locale, mode));
</script>

{#if display}
  {#if display.machineTranslated}
    <span class="inline-flex flex-wrap items-center gap-1.5">
      <span class="translated-hover" data-tooltip={display.tooltip}>
        {display.text}
      </span>
      <span class="translated-inline">{display.tooltip}</span>
      <!-- svelte-ignore a11y_no_noninteractive_tabindex -->
      <span
        tabindex="0"
        data-tooltip={display.tooltip}
        data-tooltip-side="top"
        class="touch-target-compact inline-flex cursor-help items-center rounded-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
      >
        <Badge variant="muted" class="text-[0.625rem]">
          {t(locale, "mod.machineTranslatedBadge")}
        </Badge>
      </span>
    </span>
  {:else}
    {display.text}
  {/if}
{:else if fallback}
  {fallback}
{/if}

<style>
.translated-inline {
  display: none;
}

@media (hover: none) {
  .translated-hover {
    display: none;
  }

  .translated-inline {
    display: inline;
  }
}
</style>
