<script lang="ts">
  import type { Column } from "@tanstack/svelte-table";
  import { onDestroy } from "svelte";
  import type { ModItem, ServerCatalog } from "../../../domain/catalogSchema.js";
  import type { Locale } from "../../../domain/locale.js";
  import { getServerDisplayName } from "../../../domain/localize/catalog.js";
  import { getServerLoaders } from "../../../domain/serverConfig.js";
  import { t } from "../../../i18n/messages.js";
  import { Badge } from "../../shadcn/lib/badge.js";
  import type { TableColumnFeatures } from "../../views/table/columns.js";
  import { buildLeafColumnMenuItems } from "../../views/table/headerActions.js";
  import BilingualText from "../BilingualText.svelte";
  import LoaderIcon from "../LoaderIcon.svelte";
  import TableHeaderActions from "./TableHeaderActions.svelte";

  let {
    server,
    locale,
    allLeafColumns,
    hiddenColumnCount,
    exportDisabled,
    onCopyPort,
    onExport,
    onShowAllColumns,
    onOpenSettings,
    onOpenCommandPalette,
    onPrefetchSettings,
    onPrefetchCommandPalette,
  }: {
    server: ServerCatalog | null;
    locale: Locale;
    allLeafColumns: readonly Column<TableColumnFeatures, ModItem, unknown>[];
    hiddenColumnCount: number;
    exportDisabled: boolean;
    onCopyPort: () => Promise<boolean>;
    onExport: (format: "text" | "markdown") => void;
    onShowAllColumns: () => void;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
    onPrefetchSettings?: () => void;
    onPrefetchCommandPalette?: () => void;
  } = $props();

  const loaders = $derived(server ? getServerLoaders(server) : []);
  const columnMenuItems = $derived(buildLeafColumnMenuItems(allLeafColumns, locale));

  let portCopied = $state(false);
  let portCopyTimer: ReturnType<typeof setTimeout> | undefined;
  let lastServerId = "";

  function clearPortCopyTimer(): void {
    if (portCopyTimer) {
      clearTimeout(portCopyTimer);
      portCopyTimer = undefined;
    }
  }

  async function handleCopyPort(): Promise<void> {
    const ok = await onCopyPort();
    if (!ok) return;
    clearPortCopyTimer();
    portCopied = true;
    portCopyTimer = setTimeout(() => {
      portCopied = false;
      portCopyTimer = undefined;
    }, 2000);
  }

  onDestroy(() => {
    clearPortCopyTimer();
  });

  $effect(() => {
    const serverId = server?.id ?? "";
    if (serverId !== lastServerId) {
      lastServerId = serverId;
      clearPortCopyTimer();
      portCopied = false;
    }
  });
</script>

<header
  data-companion-surface="ledge"
  class="table-header-bar flex min-h-11 shrink-0 flex-nowrap items-center justify-between gap-2 border-b border-border bg-muted/60 px-3 py-1 select-none sm:gap-3"
>
  <div class="flex min-w-0 flex-1 items-center gap-2 sm:gap-2.5">
    <div
      class={[
        "shrink-0 items-center font-semibold text-foreground",
        server ? "hidden sm:flex" : "flex",
      ].join(" ")}
    >
      <span class="text-xs tracking-tight">{t(locale, "app.title")}</span>
    </div>

    {#if server}
      <span class="hidden h-4 w-px shrink-0 bg-border sm:block"></span>
      <div class="flex min-w-0 items-center gap-1.5">
        <h1 class="truncate text-xs font-semibold text-foreground select-text">
          <BilingualText text={getServerDisplayName(server, locale)} {locale} mode="heading" />
        </h1>
        {#each loaders as loader (`${loader.kind}:${loader.name}`)}
          <Badge variant="secondary" class="hidden sm:inline-flex">
            <LoaderIcon name={loader.name} size="xs" />
            {loader.name}
          </Badge>
        {/each}
        <Badge
          variant="outline"
          class="hidden font-mono font-mono-trim text-muted-foreground md:inline-flex"
        >
          MC {server.mcVersion}
        </Badge>
      </div>
    {/if}
  </div>

  <TableHeaderActions
    {locale}
    columns={columnMenuItems}
    {hiddenColumnCount}
    {exportDisabled}
    port={server?.port ?? null}
    {portCopied}
    onCopyPort={() => void handleCopyPort()}
    {onExport}
    {onShowAllColumns}
    {onOpenSettings}
    {onOpenCommandPalette}
    {onPrefetchSettings}
    {onPrefetchCommandPalette}
  />
</header>
