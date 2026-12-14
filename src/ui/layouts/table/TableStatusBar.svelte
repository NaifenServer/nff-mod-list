<script lang="ts">
  import { Copy, Download, FileText, Settings2 } from "@lucide/svelte";
  import { isHybridServer } from "../../../domain/catalog.js";
  import type { ServerCatalog, UiLanguage } from "../../../domain/schema.js";
  import { formatSyncTime } from "../../../state/catalog.svelte.js";
  import { Button } from "../../shadcn/button/index.js";
  import { getCopy } from "../../shared/i18n.js";
  import { getTableCopy } from "./copy.js";

  let {
    server,
    filteredCount,
    filteredModCount,
    filteredPluginCount,
    language = "zh-CN",
    onCopyPort,
    onExport,
    onOpenSettings,
  }: {
    server: ServerCatalog | null;
    filteredCount: number;
    filteredModCount: number;
    filteredPluginCount: number;
    language?: UiLanguage;
    onCopyPort: () => void;
    onExport: (format: "text" | "markdown") => void;
    onOpenSettings: () => void;
  } = $props();

  const hybrid = $derived(server ? isHybridServer(server) : false);
  const t = $derived(getCopy(language));
  const tc = $derived(getTableCopy(language));
</script>

<footer class="flex h-9 shrink-0 items-center justify-between gap-3 border-t border-border bg-muted/60 px-3 text-[11px] text-muted-foreground">
  <div class="flex min-w-0 items-center">
    {#if server}
      <div class="flex items-center gap-1.5 pr-3 whitespace-nowrap">
        <span>{tc.shownPrefix}</span>
        <span class="font-mono font-medium text-foreground">
          {filteredCount}/{server.mods.length}
        </span>
        {#if hybrid}
          <span class="font-mono text-muted-foreground">
            {tc.hybridUnit(filteredModCount, filteredPluginCount)}
          </span>
        {:else}
          <span>{tc.modsUnit}</span>
        {/if}
      </div>

      <div class="hidden items-center gap-1.5 border-l border-border px-3 whitespace-nowrap sm:flex">
        <span>{t.lastSynced}</span>
        <span class="font-mono text-foreground">{
          formatSyncTime(server.lastSyncedAt, language)
        }</span>
      </div>

      {#if server.port != null}
        <div class="flex items-center gap-1.5 border-l border-border pl-3 whitespace-nowrap">
          <span>{t.portLabel}</span>
          <Button
            variant="outline"
            size="xs"
            onclick={onCopyPort}
            data-tooltip={t.copyPortTip}
            data-tooltip-side="top"
            class="h-6 px-1.5 font-mono text-[11px]"
          >
            <span>{server.port}</span>
            <Copy class="size-2.5 text-muted-foreground" />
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
      data-tooltip={t.exportTextTip}
      data-tooltip-side="top"
      class="h-6 px-2 text-[11px]"
    >
      <Download class="size-3" />
      <span class="hidden sm:inline">{t.exportText}</span>
    </Button>

    <Button
      variant="outline"
      size="xs"
      disabled={!server || filteredCount === 0}
      onclick={() => onExport("markdown")}
      data-tooltip={t.exportMarkdownTip}
      data-tooltip-side="top"
      class="h-6 px-2 text-[11px]"
    >
      <FileText class="size-3" />
      <span class="hidden sm:inline">{t.exportMarkdown}</span>
    </Button>

    <div class="ml-1 border-l border-border pl-2">
      <Button
        variant="outline"
        size="xs"
        onclick={onOpenSettings}
        data-tooltip={t.settingsTitle}
        data-tooltip-side="top"
        class="h-6 px-2 text-[11px]"
      >
        <Settings2 class="size-3" />
        <span>{t.settings}</span>
      </Button>
    </div>
  </div>
</footer>
