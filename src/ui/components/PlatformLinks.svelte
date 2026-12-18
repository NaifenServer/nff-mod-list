<script lang="ts">
  import { Search } from "@lucide/svelte";
  import type { Locale, ModItem } from "../../domain/schema.js";
  import { t } from "../../i18n/index.js";
  import { Button } from "../shadcn/button/index.js";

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
      dotClass: "bg-emerald-500",
    },
    {
      key: "curseforge" as const,
      label: "CurseForge",
      direct: mod.links.curseforge,
      fallback: mod.searchFallbacks.curseforge,
      accentClass:
        "hover:border-orange-500/50 hover:text-orange-600 dark:hover:text-orange-400",
      dotClass: "bg-orange-500",
    },
    {
      key: "mcmod" as const,
      label: t(locale, "platform.mcmod"),
      direct: mod.links.mcmod,
      fallback: mod.searchFallbacks.mcmod,
      accentClass: "hover:border-sky-500/50 hover:text-sky-600 dark:hover:text-sky-400",
      dotClass: "bg-sky-500",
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
      {#if item.key === "modrinth"}
        <svg viewBox="0 0 24 24" class="size-3 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M12.25 2a10 10 0 1 0 9.68 12.51l-2.09-.56a7.83 7.83 0 1 1-1.97-7.77l-1.8 1.04A5.77 5.77 0 1 0 17.6 13.8l2.14.57A7.94 7.94 0 0 1 12.25 20a8 8 0 0 1-5.66-13.66A7.96 7.96 0 0 1 12.25 4c2.16 0 4.13.86 5.58 2.26l1.79-1.03A9.97 9.97 0 0 0 12.25 2Z" />
        </svg>
      {:else if item.key === "curseforge"}
        <svg viewBox="0 0 24 24" class="size-3 shrink-0" fill="currentColor" aria-hidden="true">
          <path d="M18.3 6H6.9l-.6-2H2v2h2.7l2.5 8.5c-.7.7-1.1 1.7-1.1 2.8 0 2 1.6 3.7 3.7 3.7 1.7 0 3.1-1.1 3.5-2.7h2.4c.4 1.6 1.8 2.7 3.5 2.7 2 0 3.7-1.7 3.7-3.7 0-1.5-.9-2.8-2.2-3.4l.8-2.9c.2-.6-.3-1.2-.9-1.2h-2.3l2.1-3.8ZM9.8 18.8c-.9 0-1.6-.7-1.6-1.6s.7-1.6 1.6-1.6 1.6.7 1.6 1.6-.7 1.6-1.6 1.6Zm9.4 0c-.9 0-1.6-.7-1.6-1.6s.7-1.6 1.6-1.6 1.6.7 1.6 1.6-.7 1.6-1.6 1.6Z" />
        </svg>
      {:else}
        <span
          aria-hidden="true"
          class={["size-2 rounded-full shrink-0", isDirect ? item.dotClass : "bg-muted-foreground/50"].join(" ")}
        ></span>
      {/if}
      <span>{item.label}</span>
      {#if !isDirect}
        <Search class="size-2.5 opacity-70" aria-hidden="true" />
      {/if}
    </Button>
  {/each}
</div>
