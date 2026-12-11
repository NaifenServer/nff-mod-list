<script lang="ts">
  import type { ModItem } from "../../domain/schema.js";
  import { Badge } from "../shadcn/badge/index.js";
  import ModIcon from "./ModIcon.svelte";
  import PlatformLinks from "./PlatformLinks.svelte";
  import SideBadge from "./SideBadge.svelte";

  let {
    mod,
    hideSideBadge = false,
  }: {
    mod: ModItem;
    hideSideBadge?: boolean;
  } = $props();
</script>

<article class="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
  <div class="flex items-start gap-3 min-w-0">
    <ModIcon iconUrl={mod.iconUrl} name={mod.nameZh ?? mod.nameEn} />
    <div class="min-w-0 space-y-1">
      <div class="flex flex-wrap items-center gap-2">
        <h3 class="text-sm font-semibold text-foreground">
          {mod.nameZh ?? mod.nameEn}
        </h3>
        {#if mod.nameZh}
          <span class="text-xs text-muted-foreground">{mod.nameEn}</span>
        {:else}
          <Badge variant="muted" class="text-[10px]">缺中文名</Badge>
        {/if}
        <span class="font-mono text-[11px] text-muted-foreground">v{mod.version}</span>
        {#if !hideSideBadge}
          <SideBadge side={mod.side} detail={mod.sideDetail} />
        {/if}
      </div>

      {#if mod.description}
        <p class="line-clamp-2 text-xs text-muted-foreground">{mod.description}</p>
      {/if}

      <div class="flex flex-wrap items-center gap-1.5 pt-0.5">
        {#each mod.categories as cat (cat)}
          <Badge variant="secondary" class="text-[10px]">{cat}</Badge>
        {/each}
        <span class="font-mono font-mono-multiline text-[10px] text-muted-foreground/80">
          {mod.filename}
        </span>
      </div>
    </div>
  </div>

  <div class="shrink-0 sm:pl-3">
    <PlatformLinks {mod} />
  </div>
</article>
