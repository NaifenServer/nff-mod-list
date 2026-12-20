<script lang="ts">
  import { Search } from "@lucide/svelte";
  import type { Locale, ModItem } from "../../domain/schema.js";
  import { t } from "../../i18n/index.js";
  import { Button } from "../shadcn/button/index.js";
  import PlatformIcon from "./PlatformIcon.svelte";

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
      accentClass:
        "hover:border-emerald-500/50 hover:text-emerald-600 dark:hover:text-emerald-400",
    },
    {
      key: "curseforge" as const,
      label: "CurseForge",
      direct: mod.links.curseforge,
      fallback: mod.searchFallbacks.curseforge,
      accentClass:
        "hover:border-orange-500/50 hover:text-orange-600 dark:hover:text-orange-400",
    },
    {
      key: "mcmod" as const,
      label: t(locale, "platform.mcmod"),
      direct: mod.links.mcmod,
      fallback: mod.searchFallbacks.mcmod,
      accentClass: "hover:border-sky-500/50 hover:text-sky-600 dark:hover:text-sky-400",
    },
  ]);
  const visibleItems = $derived(
    items.filter((item) => Boolean(item.direct) || showSearchFallbacks),
  );
</script>

<div class="flex items-center gap-1">
  {#each visibleItems as item (item.key)}
    {@const isDirect = Boolean(item.direct)}
    {@const href = item.direct ?? item.fallback}
    {@const tip = isDirect
    ? t(locale, "platform.openTooltip", { platform: item.label })
    : t(locale, "platform.searchTooltip", { platform: item.label })}
    <Button
      variant="outline"
      size="xs"
      {href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={tip}
      data-tooltip={tip}
      data-tooltip-side="top"
      class={[
        "min-h-6.5 px-2 text-[0.6875rem] font-medium",
        isDirect
          ? item.accentClass
          : "border-dashed text-muted-foreground/80 opacity-75 hover:opacity-100",
      ].join(" ")}
    >
      <PlatformIcon platform={item.key} size="xs" />
      <span>{item.label}</span>
      {#if !isDirect}
        <Search class="size-2.5 opacity-70" aria-hidden="true" />
      {/if}
    </Button>
  {/each}
</div>
