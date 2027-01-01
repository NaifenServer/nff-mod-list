<script lang="ts">
  import { Check, Copy } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import type { ServerCatalog } from "../../domain/catalogSchema.js";
  import type { Locale } from "../../domain/locale.js";
  import { getServerDisplayName } from "../../domain/localize/catalog.js";
  import { getServerLoaders, isHybridServer } from "../../domain/serverConfig.js";
  import { formatSyncTime } from "../../i18n/format.js";
  import { t, tp } from "../../i18n/messages.js";
  import { Badge } from "../shadcn/lib/badge.js";
  import BilingualText from "./BilingualText.svelte";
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
  data-condensed={condensed ? "true" : undefined}
  class={[
    "list-server-header shrink-0 rounded-xl border bg-card px-3 sm:px-4 shadow-xs transition-[padding] duration-200 ease-out motion-reduce:transition-none select-none",
    condensed ? "py-2.5" : "py-3 sm:py-4",
  ].join(" ")}
>
  <div
    class={[
      "list-server-header-row flex justify-between gap-3",
      condensed ? "flex-nowrap items-center gap-2" : "flex-wrap items-start",
    ].join(" ")}
  >
    <div class="min-w-0 flex-1">
      <div
        class={[
          "flex items-center gap-2",
          condensed ? "flex-nowrap overflow-hidden lg:flex-wrap" : "flex-wrap",
        ].join(" ")}
      >
        <h2
          class={[
            "min-w-0 font-semibold tracking-tight select-text",
            condensed ? "truncate text-base" : "text-lg",
          ].join(" ")}
        >
          <BilingualText text={getServerDisplayName(server, locale)} {locale} mode="heading" />
        </h2>
        {#each loaders as loader (`${loader.kind}:${loader.name}`)}
          <Badge
            variant="secondary"
            class="list-server-header-badge list-server-header-loader-badge shrink-0"
          >
            <LoaderIcon name={loader.name} size="xs" />
            <span class="list-server-header-loader-name">{loader.name}</span>
          </Badge>
        {/each}
        <Badge
          variant="outline"
          class="list-server-header-badge list-server-header-mc-badge shrink-0 font-mono font-mono-trim"
        >
          <span class="list-server-header-mc-prefix">MC </span>{server.mcVersion}
        </Badge>
        <span
          class={[
            "list-server-header-inline-summary shrink-0 text-xs text-muted-foreground tabular-nums",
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

    <div
      class={[
        "flex min-w-0 max-w-full items-center gap-1.5 sm:gap-2",
        condensed ? "shrink-0 flex-nowrap" : "flex-wrap",
      ].join(" ")}
    >
      {#if server.port != null}
        <div class="inline-flex shrink-0 items-center gap-1 rounded-md border bg-background px-1.5 py-0.5 sm:px-2 sm:py-1 text-xs">
          <span class="list-server-header-port-label text-muted-foreground">
            {t(locale, "header.portLabel")}
          </span>
          <button
            type="button"
            onclick={() => void handleCopyPort()}
            aria-label={t(locale, "header.copyPortAria", { port: server.port })}
            data-tooltip={copied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
            data-tooltip-side="bottom"
            class="touch-target-compact inline-flex min-h-6 min-w-6 items-center gap-1 rounded px-1 py-0.5 sm:px-1.5 font-medium text-foreground hover:bg-muted cursor-pointer"
          >
            <span class="font-mono font-mono-trim">{server.port}</span>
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
