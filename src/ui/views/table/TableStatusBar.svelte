<script lang="ts">
  import { Check, Copy, Download, FileText, Settings2, Terminal } from "@lucide/svelte";
  import { onDestroy } from "svelte";
  import { isHybridServer } from "../../../domain/catalog.js";
  import type { Locale, ServerCatalog } from "../../../domain/schema.js";
  import { t } from "../../../i18n/index.js";
  import { formatSyncTime } from "../../../state/catalog.svelte.js";
  import { Button } from "../../shadcn/button/index.js";

  let {
    server,
    filteredCount,
    filteredModCount,
    filteredPluginCount,
    locale,
    onCopyPort,
    onExport,
    onOpenSettings,
    onOpenCommandPalette,
  }: {
    server: ServerCatalog | null;
    filteredCount: number;
    filteredModCount: number;
    filteredPluginCount: number;
    locale: Locale;
    onCopyPort: () => Promise<boolean>;
    onExport: (format: "text" | "markdown") => void;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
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
    const id = server?.id ?? "";
    if (id !== lastServerId) {
      lastServerId = id;
      clearCopyTimer();
      copied = false;
    }
  });

  onDestroy(() => {
    clearCopyTimer();
  });

  const hybrid = $derived(server ? isHybridServer(server) : false);
</script>

<footer class="flex min-h-9 shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/60 px-3 py-1 text-[0.6875rem] text-muted-foreground">
  <div class="flex min-w-0 items-center">
    {#if server}
      <div class="flex items-center gap-1.5 pr-3 whitespace-nowrap">
        <span>{t(locale, "table.shownPrefix")}</span>
        <span class="font-mono font-medium text-foreground">
          {filteredCount}/{server.mods.length}
        </span>
        {#if hybrid}
          <span class="font-mono text-muted-foreground">
            {
              t(locale, "table.hybridUnit", { mods: filteredModCount, plugins: filteredPluginCount })
            }
          </span>
        {:else}
          <span>{t(locale, "table.modsUnit")}</span>
        {/if}
      </div>

      <div class="hidden items-center gap-1.5 border-l border-border px-3 whitespace-nowrap sm:flex">
        <time datetime={server.lastSyncedAt}>
          {t(locale, "header.lastSynced", { time: formatSyncTime(server.lastSyncedAt, locale) })}
        </time>
      </div>

      {#if server.port != null}
        <div class="flex items-center gap-1.5 border-l border-border pl-3 whitespace-nowrap">
          <span>{t(locale, "header.portLabel")}</span>
          <Button
            variant="outline"
            size="xs"
            onclick={() => void handleCopyPort()}
            aria-label={t(locale, "header.copyPortAria", { port: server.port })}
            data-tooltip={copied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
            data-tooltip-side="top"
            class="min-h-6 px-1.5 font-mono text-[0.6875rem]"
          >
            <span>{server.port}</span>
            {#if copied}
              <Check class="size-2.5 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
            {:else}
              <Copy class="size-2.5 text-muted-foreground" aria-hidden="true" />
            {/if}
          </Button>
        </div>
      {/if}
    {/if}
  </div>

  <div class="flex shrink-0 items-center gap-1.5">
    <Button
      variant="outline"
      size="xs"
      disabled={!server || filteredCount === 0}
      onclick={() => onExport("text")}
      aria-label={t(locale, "export.textButton")}
      class="min-h-6 px-2 text-[0.6875rem]"
    >
      <Download class="size-3" aria-hidden="true" />
      <span class="hidden sm:inline">{t(locale, "export.textButton")}</span>
    </Button>

    <Button
      variant="outline"
      size="xs"
      disabled={!server || filteredCount === 0}
      onclick={() => onExport("markdown")}
      aria-label={t(locale, "export.markdownButton")}
      class="min-h-6 px-2 text-[0.6875rem]"
    >
      <FileText class="size-3" aria-hidden="true" />
      <span class="hidden sm:inline">{t(locale, "export.markdownButton")}</span>
    </Button>

    <div class="ml-1 flex items-center gap-1.5 border-l border-border pl-2">
      {#if onOpenCommandPalette}
        <Button
          variant="outline"
          size="xs"
          onclick={onOpenCommandPalette}
          aria-label={t(locale, "palette.title")}
          data-tooltip={t(locale, "palette.title")}
          data-tooltip-side="top"
          class="min-h-6 px-2 text-[0.6875rem]"
        >
          <Terminal class="size-3" aria-hidden="true" />
          <span class="hidden sm:inline">{t(locale, "palette.title")}</span>
        </Button>
      {/if}
      <Button
        variant="outline"
        size="xs"
        onclick={onOpenSettings}
        class="min-h-6 px-2 text-[0.6875rem]"
      >
        <Settings2 class="size-3" aria-hidden="true" />
        <span>{t(locale, "settings.open")}</span>
      </Button>
    </div>
  </div>
</footer>
