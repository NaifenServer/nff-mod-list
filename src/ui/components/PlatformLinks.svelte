<script lang="ts">
  import { Search } from "@lucide/svelte";
  import type { ModItem } from "../../domain/shared/catalogSchema.js";
  import type { Locale } from "../../i18n/locale.js";
  import { resolveModPlatformLinks, type PlatformKey } from "../shared/catalogPresentation.js";
  import PlatformIcon from "./PlatformIcon.svelte";

  let {
    mod,
    locale,
    showSearchFallbacks = true,
    compact = false,
    responsiveCompact = false,
  }: {
    mod: ModItem;
    locale: Locale;
    showSearchFallbacks?: boolean;
    compact?: boolean;
    responsiveCompact?: boolean;
  } = $props();

  const ACCENT_CLASSES: Record<PlatformKey, string> = {
    modrinth:
      "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:border-emerald-500/60 dark:text-emerald-300",
    curseforge:
      "border-orange-500/35 bg-orange-500/10 text-orange-700 hover:border-orange-500/60 dark:text-orange-300",
    mcmod:
      "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:border-sky-500/60 dark:text-sky-300",
  };
  const visibleItems = $derived(
    resolveModPlatformLinks(mod, locale, showSearchFallbacks).map((item) => ({
      ...item,
      accentClass: ACCENT_CLASSES[item.key],
    })),
  );
</script>

<div
  class={[
    "inline-flex items-center select-none",
    responsiveCompact
      ? "flex-col gap-1 sm:flex-row sm:flex-wrap sm:gap-1.5"
      : "flex-wrap gap-1.5",
  ].join(" ")}
>
  {#each visibleItems as item (item.key)}
    <a
      href={item.url}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={item.tooltip}
      data-tooltip={item.tooltip}
      data-tooltip-side="top"
      class={[
        "relative inline-flex items-center justify-center rounded-md border text-[0.6875rem] font-medium whitespace-nowrap transition-colors",
        compact
          ? "h-6.5 w-7"
          : responsiveCompact
            ? "h-7 w-7 sm:h-auto sm:min-h-6.5 sm:w-auto sm:gap-1 sm:px-2"
            : "min-h-6.5 gap-1 px-2",
        item.direct
          ? item.accentClass
          : "border-dashed border-border bg-transparent text-muted-foreground opacity-80 hover:border-ring hover:text-foreground hover:opacity-100",
      ].join(" ")}
    >
      <PlatformIcon platform={item.key} size="xs" />
      {#if !compact}
        <span class={responsiveCompact ? "hidden sm:inline" : ""}>{item.label}</span>
      {/if}
      {#if !item.direct}
        <span
          aria-hidden="true"
          class="pointer-events-none absolute -bottom-1 -right-1 flex size-3 items-center justify-center rounded-full border border-border bg-background text-muted-foreground"
        >
          <Search class="size-2 stroke-[2.5]" />
        </span>
      {/if}
    </a>
  {/each}
</div>
