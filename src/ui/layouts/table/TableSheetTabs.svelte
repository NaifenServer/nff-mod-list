<script lang="ts">
  import { isHybridServer } from "../../../domain/catalog.js";
  import type { ServerCatalog, UiLanguage } from "../../../domain/schema.js";
  import { getTableCopy } from "./copy.js";

  let {
    servers,
    activeServerId,
    language = "zh-CN",
    onSelect,
  }: {
    servers: readonly ServerCatalog[];
    activeServerId: string;
    language?: UiLanguage;
    onSelect: (serverId: string) => void;
  } = $props();

  const tc = $derived(getTableCopy(language));
</script>

<nav
  aria-label={tc.sheetTabsAriaLabel}
  class="flex h-9 shrink-0 items-end overflow-x-auto border-t border-border bg-muted/60 px-2 pt-1"
>
  <div class="flex items-end gap-0.5" role="tablist">
    {#each servers as server (server.id)}
      {@const active = server.id === activeServerId}
      {@const hybrid = isHybridServer(server)}
      {@const modCount = server.mods.filter((m) => m.kind !== "plugin").length}
      {@const pluginCount = server.mods.filter((m) => m.kind === "plugin").length}
      <button
        type="button"
        role="tab"
        aria-selected={active}
        onclick={() => onSelect(server.id)}
        class={[
          "group relative flex h-8 shrink-0 cursor-pointer items-center gap-2 rounded-t-md border border-b-0 px-3 text-xs whitespace-nowrap transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring",
          active
            ? "z-10 border-border bg-background font-semibold text-foreground shadow-[inset_0_2px_0_var(--primary)]"
            : "border-transparent bg-transparent font-normal text-muted-foreground hover:bg-background/60 hover:text-foreground",
        ].join(" ")}
      >
        <span>{server.name}</span>
        <span
          class={[
            "rounded-sm px-1 py-0.5 font-mono text-[10px]",
            active ? "bg-muted text-foreground" : "bg-muted/80 text-muted-foreground",
          ].join(" ")}
        >
          {server.loader} {server.mcVersion}
        </span>
        <span
          class={[
            "font-mono text-[11px]",
            active ? "font-semibold text-primary" : "text-muted-foreground",
          ].join(" ")}
        >
          {#if hybrid}
            {modCount}+{pluginCount}
          {:else}
            {server.mods.length}
          {/if}
        </span>
      </button>
    {/each}
  </div>
</nav>
