<script lang="ts">
  import { Copy } from "@lucide/svelte";
  import { getServerLoaders, isHybridServer } from "../../domain/catalog.js";
  import type { Locale, ServerCatalog } from "../../domain/schema.js";
  import { t, tp } from "../../i18n/index.js";
  import { formatSyncTime } from "../../state/catalog.svelte.js";
  import { Badge } from "../shadcn/badge/index.js";
  import ExportMenu from "./ExportMenu.svelte";

  let {
    server,
    filteredCount,
    condensed = false,
    locale,
    onCopyPort,
    onExport,
  }: {
    server: ServerCatalog;
    filteredCount: number;
    condensed?: boolean;
    locale: Locale;
    onCopyPort: () => void;
    onExport: (format: "markdown" | "text") => void;
  } = $props();

  const hybrid = $derived(isHybridServer(server));
  const loaders = $derived(getServerLoaders(server));
  const modCount = $derived(server.mods.filter((m) => m.kind !== "plugin").length);
  const pluginCount = $derived(server.mods.filter((m) => m.kind === "plugin").length);
  const summaryText = $derived(
    hybrid
      ? t(locale, "header.hybridSummary", {
          total: server.mods.length,
          modsText: tp(locale, "header.modsCount", modCount),
          pluginsText: tp(locale, "header.pluginsCount", pluginCount),
        })
      : tp(locale, "header.singleSummary", server.mods.length),
  );
  const syncedText = $derived(
    t(locale, "header.lastSynced", {
      time: formatSyncTime(server.lastSyncedAt, locale),
    }),
  );
</script>

<div
  class={[
    "shrink-0 rounded-xl border bg-card px-4 shadow-xs transition-[padding] duration-200 ease-out motion-reduce:transition-none",
    condensed ? "py-2.5" : "py-4",
  ].join(" ")}
>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div>
      <div class="flex flex-wrap items-center gap-2">
        <h2
          class={[
            "font-semibold tracking-tight transition-[font-size] duration-200 ease-out motion-reduce:transition-none",
            condensed ? "text-base" : "text-lg",
          ].join(" ")}
        >
          {server.name}
        </h2>
        {#each loaders as loader (`${loader.kind}:${loader.name}`)}
          <Badge variant="secondary">{loader.name}</Badge>
        {/each}
        <Badge variant="outline" class="font-mono">MC {server.mcVersion}</Badge>
        {#if condensed}
          <span class="text-xs text-muted-foreground tabular-nums">{summaryText}</span>
        {/if}
      </div>
      <div
        class={[
          "grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
          condensed ? "mt-0 grid-rows-[0fr] opacity-0" : "mt-1 grid-rows-[1fr] opacity-100",
        ].join(" ")}
      >
        <p class="overflow-hidden text-xs text-muted-foreground">{summaryText} · {syncedText}</p>
      </div>
    </div>

    <div class="flex flex-wrap items-center gap-2">
      {#if server.port != null}
        <div class="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs">
          <span class="text-muted-foreground">{t(locale, "header.portLabel")}</span>
          <button
            type="button"
            onclick={onCopyPort}
            data-tooltip={t(locale, "header.copyPortTooltip")}
            data-tooltip-side="bottom"
            class="inline-flex items-center gap-1 rounded px-1 py-0.5 font-medium text-foreground hover:bg-muted cursor-pointer"
          >
            <span class="font-mono">{server.port}</span>
            <Copy class="size-3 text-muted-foreground" />
          </button>
        </div>
      {/if}
      <ExportMenu {onExport} count={filteredCount} {locale} />
    </div>
  </div>
</div>
