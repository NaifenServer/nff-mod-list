<script lang="ts">
  import { Search } from "@lucide/svelte";
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import { t } from "../../../i18n/index.js";
  import PlatformIcon from "../../components/PlatformIcon.svelte";

  let {
    mod,
    locale,
    showSearchFallbacks = true,
  }: {
    mod: ModItem;
    locale: Locale;
    showSearchFallbacks?: boolean;
  } = $props();

  const items = $derived([
    {
      key: "modrinth" as const,
      label: "Modrinth",
      direct: mod.links.modrinth,
      fallback: mod.searchFallbacks.modrinth,
      activeClass:
        "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:border-emerald-500/60 dark:text-emerald-300",
    },
    {
      key: "curseforge" as const,
      label: "CurseForge",
      direct: mod.links.curseforge,
      fallback: mod.searchFallbacks.curseforge,
      activeClass:
        "border-orange-500/35 bg-orange-500/10 text-orange-700 hover:border-orange-500/60 dark:text-orange-300",
    },
    {
      key: "mcmod" as const,
      label: t(locale, "platform.mcmod"),
      direct: mod.links.mcmod,
      fallback: mod.searchFallbacks.mcmod,
      activeClass:
        "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:border-sky-500/60 dark:text-sky-300",
    },
  ]);
  const visibleItems = $derived(
    items.filter((item) => Boolean(item.direct) || showSearchFallbacks),
  );
</script>

<div class="inline-flex items-center gap-1">
  {#each visibleItems as item (item.key)}
    {@const isDirect = Boolean(item.direct)}
    {@const href = item.direct ?? item.fallback}
    {@const tip = isDirect
    ? t(locale, "platform.openTooltip", { platform: item.label })
    : t(locale, "platform.searchTooltip", { platform: item.label })}
    <a
      {href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={tip}
      data-tooltip={tip}
      data-tooltip-side="top"
      class={[
        "inline-flex min-h-6 min-w-6 items-center justify-center gap-0.5 rounded-sm border px-1.5 text-[0.6875rem] font-medium whitespace-nowrap transition-colors",
        isDirect
          ? item.activeClass
          : "border-dashed border-border bg-transparent text-muted-foreground opacity-80 hover:border-ring hover:text-foreground hover:opacity-100",
      ].join(" ")}
    >
      <PlatformIcon platform={item.key} size="xs" />
      {#if !isDirect}
        <Search class="size-2.5 shrink-0 opacity-75" aria-hidden="true" />
      {/if}
    </a>
  {/each}
</div>
