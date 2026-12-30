<script lang="ts">
  import { Check, Copy } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import type { ServerCatalog } from "../../domain/catalogSchema.js";
  import type { Locale } from "../../domain/locale.js";
  import { getServerDisplayName } from "../../domain/localize/names.js";
  import { getServerLoaders, isHybridServer } from "../../domain/serverConfig.js";
  import { formatSyncTime } from "../../i18n/format.js";
  import { t, tp } from "../../i18n/messages.js";
  import { Badge } from "../shadcn/lib/badge.js";
  import ExportMenu from "./ExportMenu.svelte";
  import LoaderIcon from "./LoaderIcon.svelte";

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
    onCopyPort: () => Promise<boolean>;
    onExport: (format: "markdown" | "text") => void;
  } = $props();

  let copied = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;
  let lastServerId = "";

  function clearCopyTimer(): void {
    if (copyTimer) {
      clearTimeout(copyTimer);
      copyTimer = undefined;
    }
  }

  async function handleCopyPort(): Promise<void> {
    const ok = await onCopyPort();
    if (!ok) return;
    clearCopyTimer();
    copied = true;
    copyTimer = setTimeout(() => {
      copied = false;
      copyTimer = undefined;
    }, 2000);
  }

  $effect(() => {
    if (server.id !== lastServerId) {
      lastServerId = server.id;
      clearCopyTimer();
      copied = false;
    }
  });

  onDestroy(() => {
    clearCopyTimer();
  });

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
  data-companion-surface="ledge"
  class={[
    "list-server-header shrink-0 rounded-xl border bg-card px-3 sm:px-4 shadow-xs transition-[padding] duration-200 ease-out motion-reduce:transition-none",
    condensed ? "py-2.5" : "py-3 sm:py-4",
  ].join(" ")}
>
  <div class="flex flex-wrap items-start justify-between gap-3">
    <div class="min-w-0 flex-1">
      <div class="flex flex-wrap items-center gap-2">
        <h2
          class={[
            "font-semibold tracking-tight",
            condensed ? "text-base" : "text-lg",
          ].join(" ")}
        >
          {getServerDisplayName(server, locale)}
        </h2>
        {#each loaders as loader (`${loader.kind}:${loader.name}`)}
          <Badge variant="secondary">
            <LoaderIcon name={loader.name} size="xs" />
            {loader.name}
          </Badge>
        {/each}
        <Badge variant="outline" class="font-mono">MC {server.mcVersion}</Badge>
        <span
          class={[
            "list-server-header-inline-summary text-xs text-muted-foreground tabular-nums",
            condensed ? "" : "hidden",
          ].join(" ")}
        >
          {summaryText}
        </span>
      </div>
      <div
        class={[
          "list-server-header-meta grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
          condensed ? "mt-0 grid-rows-[0fr] opacity-0" : "mt-1 grid-rows-[1fr] opacity-100",
        ].join(" ")}
      >
        <p class="overflow-hidden text-xs text-muted-foreground">
          {summaryText} · <time datetime={server.lastSyncedAt}>{syncedText}</time>
        </p>
      </div>
    </div>

    <div class="flex min-w-0 max-w-full flex-wrap items-center gap-2">
      {#if server.port != null}
        <div class="inline-flex items-center gap-1 rounded-md border bg-background px-2 py-1 text-xs">
          <span class="text-muted-foreground">{t(locale, "header.portLabel")}</span>
          <button
            type="button"
            onclick={() => void handleCopyPort()}
            aria-label={t(locale, "header.copyPortAria", { port: server.port })}
            data-tooltip={copied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
            data-tooltip-side="bottom"
            class="touch-target-compact inline-flex min-h-6 min-w-6 items-center gap-1 rounded px-1.5 py-0.5 font-medium text-foreground hover:bg-muted cursor-pointer"
          >
            <span class="font-mono">{server.port}</span>
            {#if copied}
              <Check class="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {:else}
              <Copy class="size-3 text-muted-foreground" aria-hidden="true" />
            {/if}
          </button>
        </div>
      {/if}
      <ExportMenu {onExport} count={filteredCount} {locale} />
    </div>
  </div>
</div>
