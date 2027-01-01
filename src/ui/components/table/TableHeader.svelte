<script lang="ts">
  import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
  import { Check, Columns3, Copy, Download, FileText } from "@lucide/svelte";
  import type { Column } from "@tanstack/svelte-table";
  import { onDestroy, tick } from "svelte";
  import type { ModItem, ServerCatalog } from "../../../domain/catalogSchema.js";
  import type { Locale } from "../../../domain/locale.js";
  import { getServerDisplayName } from "../../../domain/localize/names.js";
  import { getServerLoaders } from "../../../domain/serverConfig.js";
  import { t } from "../../../i18n/messages.js";
  import BilingualText from "../BilingualText.svelte";
  import LoaderIcon from "../LoaderIcon.svelte";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { hidePopoverSafe, showPopoverSafe } from "../../shared/popover.js";
  import {
    type ModColumnMeta,
    TABLE_COLUMN_LABEL_KEYS,
    type TableColumnFeatures,
  } from "../../views/table/columns.js";
  import ExpandableIconButton from "../ExpandableIconButton.svelte";
  import ExpandableIconGroup from "../ExpandableIconGroup.svelte";

  let {
    server,
    locale,
    allLeafColumns,
    hiddenColumnCount,
    exportDisabled,
    onCopyPort,
    onExport,
    onShowAllColumns,
  }: {
    server: ServerCatalog | null;
    locale: Locale;
    allLeafColumns: readonly Column<TableColumnFeatures, ModItem, unknown>[];
    hiddenColumnCount: number;
    exportDisabled: boolean;
    onCopyPort: () => Promise<boolean>;
    onExport: (format: "text" | "markdown") => void;
    onShowAllColumns: () => void;
  } = $props();

  const columnsMenuId = $props.id();
  const loaders = $derived(server ? getServerLoaders(server) : []);

  let columnsMenuOpen = $state(false);
  let columnsBtnEl = $state<HTMLButtonElement | null>(null);
  let columnsMenuEl = $state<HTMLDivElement | null>(null);
  let menuPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });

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

  $effect(() => {
    if (!columnsMenuOpen) return;
    const anchor = columnsBtnEl;
    const pop = columnsMenuEl;
    if (!anchor || !pop) return;

    showPopoverSafe(pop);

    void tick().then(() => {
      pop.querySelector<HTMLButtonElement>("[role='menuitemcheckbox']:not([disabled])")?.focus();
    });

    const update = async () => {
      const result = await computePosition(anchor, pop, {
        placement: "bottom-end",
        strategy: "fixed",
        middleware: [offset(4), flip(), shift({ padding: 8 })],
      });
      menuPos = { x: result.x, y: result.y };
    };

    const stopAutoUpdate = autoUpdate(anchor, pop, () => {
      void update();
    });

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (pop.contains(target) || anchor.contains(target)) return;
      columnsMenuOpen = false;
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        columnsMenuOpen = false;
        anchor.focus();
      }
    };
    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    return () => {
      stopAutoUpdate();
      hidePopoverSafe(pop);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });
</script>

<header
  data-companion-surface="ledge"
  class="flex min-h-11 shrink-0 items-center justify-between gap-3 border-b border-border bg-muted/60 px-3 py-1 select-none"
>
  <div class="flex min-w-0 items-center gap-2.5">
    <div class="flex shrink-0 items-center font-semibold text-foreground">
      <span class="text-xs tracking-tight">{t(locale, "app.title")}</span>
    </div>

    {#if server}
      <span class="h-4 w-px shrink-0 bg-border"></span>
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

  <!-- Port Copy, Exports + Column Visibility Menu -->
  <div class="flex shrink-0 items-center gap-2">
    {#if server?.port != null}
      <div class="flex items-center gap-1 whitespace-nowrap">
        <span class="hidden text-[0.6875rem] text-muted-foreground sm:inline">{
          t(locale, "header.portLabel")
        }</span>
        <Button
          variant="outline"
          size="xs"
          onclick={() => void handleCopyPort()}
          aria-label={t(locale, "header.copyPortAria", { port: server.port })}
          data-tooltip={portCopied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
          data-tooltip-side="bottom"
          class="touch-target-compact min-h-7 px-2 font-mono text-xs"
        >
          <span class="font-mono-trim">{server.port}</span>
          {#if portCopied}
            <Check class="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
          {:else}
            <Copy class="size-3 text-muted-foreground" aria-hidden="true" />
          {/if}
        </Button>
      </div>
    {/if}

    <ExpandableIconGroup class="shrink-0 gap-2">
      <ExpandableIconButton
        label={t(locale, "export.textButton")}
        disabled={exportDisabled}
        size="sm"
        onclick={() => onExport("text")}
      >
        <Download class="size-3.5" aria-hidden="true" />
      </ExpandableIconButton>

      <ExpandableIconButton
        label={t(locale, "export.markdownButton")}
        disabled={exportDisabled}
        size="sm"
        onclick={() => onExport("markdown")}
      >
        <FileText class="size-3.5" aria-hidden="true" />
      </ExpandableIconButton>
    </ExpandableIconGroup>

    <div>
      <Button
        bind:ref={columnsBtnEl}
        variant={hiddenColumnCount > 0 || columnsMenuOpen ? "secondary" : "outline"}
        size="xs"
        onclick={() => (columnsMenuOpen = !columnsMenuOpen)}
        aria-haspopup="menu"
        aria-expanded={columnsMenuOpen}
        aria-controls={columnsMenuOpen ? columnsMenuId : undefined}
        class="touch-target-compact min-h-7 px-2.5 text-xs"
      >
        <Columns3 class="size-3.5" aria-hidden="true" />
        <span>{t(locale, "table.columnsButton")}</span>
        {#if hiddenColumnCount > 0}
          <span class="font-mono font-mono-trim text-[0.6875rem]">
            {allLeafColumns.length - hiddenColumnCount}/{allLeafColumns.length}
          </span>
        {/if}
      </Button>

      {#if columnsMenuOpen}
        <div
          id={columnsMenuId}
          bind:this={columnsMenuEl}
          popover="manual"
          role="menu"
          aria-label={t(locale, "table.showColumnsTitle")}
          style:left={`${menuPos.x}px`}
          style:top={`${menuPos.y}px`}
          class="fixed inset-auto m-0 z-50 w-48 rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-md select-none"
        >
          <div class="flex items-center justify-between border-b border-border px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
            <span>{t(locale, "table.showColumnsTitle")}</span>
            {#if hiddenColumnCount > 0}
              <button
                type="button"
                onclick={onShowAllColumns}
                class="cursor-pointer font-medium text-primary hover:underline"
              >
                {t(locale, "table.showAllColumns")}
              </button>
            {/if}
          </div>
          <div class="py-1">
            {#each allLeafColumns as col (col.id)}
              {@const meta = col.columnDef.meta as ModColumnMeta | undefined}
              {@const visible = col.getIsVisible()}
              {@const canHide = col.getCanHide()}
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={visible}
                disabled={!canHide}
                onclick={() => col.toggleVisibility()}
                class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span class="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    class={[
                      "flex size-3.5 items-center justify-center rounded-[3px] border",
                      visible
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-background",
                    ].join(" ")}
                  >
                    {#if visible}
                      <Check class="size-2.5 stroke-[3]" />
                    {/if}
                  </span>
                  <span>{meta ? t(locale, TABLE_COLUMN_LABEL_KEYS[meta.id]) : col.id}</span>
                </span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>
</header>
