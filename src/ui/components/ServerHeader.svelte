<script lang="ts">
  import { Copy } from "@lucide/svelte";
  import { getServerLoaders, isHybridServer } from "../../domain/catalog.js";
  import type { ServerCatalog } from "../../domain/schema.js";
  import { formatSyncTime } from "../../state/catalog.svelte.js";
  import { Badge } from "../shadcn/badge/index.js";
  import ExportMenu from "./ExportMenu.svelte";

  let {
    server,
    filteredCount,
    onCopyPort,
    onExport,
  }: {
    server: ServerCatalog;
    filteredCount: number;
    onCopyPort: () => void;
    onExport: (format: "markdown" | "text") => void;
  } = $props();

  const hybrid = $derived(isHybridServer(server));
  const loaders = $derived(getServerLoaders(server));
  const modCount = $derived(server.mods.filter((m) => m.kind !== "plugin").length);
  const pluginCount = $derived(server.mods.filter((m) => m.kind === "plugin").length);
</script>

<div class="shrink-0 rounded-xl border bg-card p-4 shadow-xs">
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h2 class="text-lg font-semibold tracking-tight">{server.name}</h2>
        {#each loaders as loader (`${loader.kind}:${loader.name}`)}
          <Badge variant="secondary">{loader.name}</Badge>
        {/each}
        <Badge variant="outline" class="font-mono">MC {server.mcVersion}</Badge>
      </div>
      <p class="mt-1 text-xs text-muted-foreground">
        {#if hybrid}
          共 {server.mods.length} 项（{modCount} 模组 + {pluginCount} 插件） ·
          最近同步{formatSyncTime(server.lastSyncedAt)}
        {:else}
          共{server.mods.length}个模组 · 最近同步{formatSyncTime(server.lastSyncedAt)}
        {/if}
      </p>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if server.port != null}
        <div class="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs">
          <span class="text-muted-foreground">端口:</span>
          <button
            type="button"
            onclick={onCopyPort}
            data-tooltip="复制端口"
            data-tooltip-side="bottom"
            class="inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium text-foreground hover:bg-muted cursor-pointer"
          >
            <span class="font-mono">{server.port}</span>
            <Copy class="size-3 text-muted-foreground" />
          </button>
        </div>
      {/if}
      <ExportMenu {onExport} count={filteredCount} />
    </div>
  </div>
</div>
