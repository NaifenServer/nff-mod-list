<script lang="ts">
  import { Search } from "@lucide/svelte";
  import type { ModItem, UiLanguage } from "../../../domain/schema.js";

  let {
    mod,
    language = "zh-CN",
  }: {
    mod: ModItem;
    language?: UiLanguage;
  } = $props();

  const items = $derived([
    {
      key: "modrinth" as const,
      short: "MR",
      label: "Modrinth",
      direct: mod.links.modrinth,
      fallback: mod.searchFallbacks.modrinth,
      activeClass:
        "border-emerald-500/35 bg-emerald-500/10 text-emerald-700 hover:border-emerald-500/60 dark:text-emerald-300",
    },
    {
      key: "curseforge" as const,
      short: "CF",
      label: "CurseForge",
      direct: mod.links.curseforge,
      fallback: mod.searchFallbacks.curseforge,
      activeClass:
        "border-orange-500/35 bg-orange-500/10 text-orange-700 hover:border-orange-500/60 dark:text-orange-300",
    },
    {
      key: "mcmod" as const,
      short: language === "en" ? "MC" : "百科",
      label: language === "en" ? "MCMOD" : "MC百科",
      direct: mod.links.mcmod,
      fallback: mod.searchFallbacks.mcmod,
      activeClass:
        "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:border-sky-500/60 dark:text-sky-300",
    },
  ]);
</script>

<div class="inline-flex items-center gap-1">
  {#each items as item (item.key)}
    {@const isDirect = Boolean(item.direct)}
    {@const href = item.direct ?? item.fallback}
    {@const tip =
    language === "en"
      ? isDirect
        ? `${item.label} page`
        : `Search on ${item.label}`
      : isDirect
        ? `${item.label}主页`
        : `在${item.label}搜索`}
    <a
      {href}
      target="_blank"
      rel="noopener noreferrer"
      data-tooltip={tip}
      data-tooltip-side="top"
      class={[
        "inline-flex h-[22px] items-center gap-0.5 rounded-sm border px-1.5 text-[11px] font-medium whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
        isDirect
          ? item.activeClass
          : "border-dashed border-border bg-transparent text-muted-foreground opacity-80 hover:border-ring hover:text-foreground hover:opacity-100",
      ].join(" ")}
    >
      <span>{item.short}</span>
      {#if !isDirect}
        <Search class="size-2.5 shrink-0 opacity-75" />
      {/if}
    </a>
  {/each}
</div>
