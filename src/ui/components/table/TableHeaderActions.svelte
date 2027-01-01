<script lang="ts">
  import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
  import {
    Check,
    Columns3,
    Copy,
    Download,
    EllipsisVertical,
    FileText,
    Settings,
    Terminal,
  } from "@lucide/svelte";
  import { tick } from "svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { hidePopoverSafe, showPopoverSafe } from "../../shared/popover.js";
  import {
    resolveNextMenuItemIndex,
    TABLE_NARROW_MEDIA_QUERY,
    type TableColumnMenuItem,
  } from "../../views/table/headerActions.js";
  import ExpandableIconButton from "../ExpandableIconButton.svelte";
  import ExpandableIconGroup from "../ExpandableIconGroup.svelte";

  let {
    locale,
    columns,
    hiddenColumnCount,
    exportDisabled,
    port = null,
    portCopied = false,
    onCopyPort,
    onExport,
    onShowAllColumns,
    onOpenSettings,
    onOpenCommandPalette,
    onPrefetchSettings,
    onPrefetchCommandPalette,
  }: {
    locale: Locale;
    columns: readonly TableColumnMenuItem[];
    hiddenColumnCount: number;
    exportDisabled: boolean;
    port?: number | null;
    portCopied?: boolean;
    onCopyPort?: () => void;
    onExport: (format: "text" | "markdown") => void;
    onShowAllColumns: () => void;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
    onPrefetchSettings?: () => void;
    onPrefetchCommandPalette?: () => void;
  } = $props();

  const baseId = $props.id();
  const columnsMenuId = `${baseId}-cols`;
  const overflowMenuId = `${baseId}-more`;

  let columnsMenuOpen = $state(false);
  let columnsBtnEl = $state<HTMLButtonElement | null>(null);
  let columnsMenuEl = $state<HTMLDivElement | null>(null);
  let columnsMenuPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });

  let overflowMenuOpen = $state(false);
  let overflowBtnEl = $state<HTMLButtonElement | null>(null);
  let overflowMenuEl = $state<HTMLDivElement | null>(null);
  let overflowMenuPos = $state<{ x: number; y: number }>({ x: 0, y: 0 });

  function getFocusableMenuItems(menuEl: HTMLElement): HTMLButtonElement[] {
    const candidates = Array.from(
      menuEl.querySelectorAll<HTMLButtonElement>('[role="menuitem"], [role="menuitemcheckbox"]'),
    );
    return candidates.filter((el) => !el.disabled && el.offsetParent !== null);
  }

  function setupMenuPopover(options: {
    anchor: HTMLElement;
    pop: HTMLElement;
    setPos: (pos: { x: number; y: number }) => void;
    onClose: () => void;
  }): () => void {
    const { anchor, pop, setPos, onClose } = options;
    showPopoverSafe(pop);

    void tick().then(() => {
      getFocusableMenuItems(pop)[0]?.focus();
    });

    const update = async () => {
      const result = await computePosition(anchor, pop, {
        placement: "bottom-end",
        strategy: "fixed",
        middleware: [offset(4), flip(), shift({ padding: 8 })],
      });
      setPos({ x: result.x, y: result.y });
    };

    const stopAutoUpdate = autoUpdate(anchor, pop, () => {
      void update();
    });

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (pop.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        onClose();
        anchor.focus();
        return;
      }
      if (event.key === "Tab") {
        onClose();
        return;
      }
      const items = getFocusableMenuItems(pop);
      const current = items.indexOf(document.activeElement as HTMLButtonElement);
      const nextIndex = resolveNextMenuItemIndex(current, event.key, items.length);
      if (nextIndex !== null) {
        event.preventDefault();
        items[nextIndex]?.focus();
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
  }

  $effect(() => {
    if (!columnsMenuOpen) return;
    const anchor = columnsBtnEl;
    const pop = columnsMenuEl;
    if (!anchor || !pop) return;
    return setupMenuPopover({
      anchor,
      pop,
      setPos: (pos) => {
        columnsMenuPos = pos;
      },
      onClose: () => {
        columnsMenuOpen = false;
      },
    });
  });

  $effect(() => {
    if (!overflowMenuOpen) return;
    const anchor = overflowBtnEl;
    const pop = overflowMenuEl;
    if (!anchor || !pop) return;
    return setupMenuPopover({
      anchor,
      pop,
      setPos: (pos) => {
        overflowMenuPos = pos;
      },
      onClose: () => {
        overflowMenuOpen = false;
      },
    });
  });

  $effect(() => {
    if (typeof window === "undefined" || typeof window.matchMedia !== "function") return;
    const mq = window.matchMedia(TABLE_NARROW_MEDIA_QUERY);
    const handleChange = () => {
      if (mq.matches) {
        columnsMenuOpen = false;
      } else {
        overflowMenuOpen = false;
      }
    };
    mq.addEventListener("change", handleChange);
    return () => {
      mq.removeEventListener("change", handleChange);
    };
  });

  function handleTriggerKeydown(event: KeyboardEvent, openMenu: () => void, isOpen: boolean): void {
    if (event.key === "ArrowDown" && !isOpen) {
      event.preventDefault();
      openMenu();
    }
  }

  function runOverflowAction(action: () => void): void {
    action();
    overflowMenuOpen = false;
    overflowBtnEl?.focus();
  }
</script>

<div class="flex shrink-0 items-center gap-1.5 md:gap-2">
  {#if port != null && onCopyPort}
    <div class="hidden sm:flex items-center gap-1 whitespace-nowrap">
      <span class="hidden text-[0.6875rem] text-muted-foreground md:inline">
        {t(locale, "header.portLabel")}
      </span>
      <Button
        variant="outline"
        size="xs"
        onclick={onCopyPort}
        aria-label={t(locale, "header.copyPortAria", { port })}
        data-tooltip={portCopied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
        data-tooltip-side="bottom"
        class="touch-target-compact min-h-7 px-2 font-mono text-xs"
      >
        <span class="font-mono-trim">{port}</span>
        {#if portCopied}
          <Check class="size-3 text-emerald-600 dark:text-emerald-400" aria-hidden="true" />
        {:else}
          <Copy class="size-3 text-muted-foreground" aria-hidden="true" />
        {/if}
      </Button>
    </div>
  {/if}

  <!-- Desktop Controls (> 51.25rem) -->
  <div class="table-desktop-only shrink-0 items-center gap-2">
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
        onkeydown={(e) => handleTriggerKeydown(e, () => (columnsMenuOpen = true), columnsMenuOpen)}
        aria-haspopup="menu"
        aria-expanded={columnsMenuOpen}
        aria-controls={columnsMenuOpen ? columnsMenuId : undefined}
        class="touch-target-compact min-h-7 px-2.5 text-xs"
      >
        <Columns3 class="size-3.5" aria-hidden="true" />
        <span>{t(locale, "table.columnsButton")}</span>
        {#if hiddenColumnCount > 0}
          <span class="font-mono font-mono-trim text-[0.6875rem]">
            {columns.length - hiddenColumnCount}/{columns.length}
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
          style:left={`${columnsMenuPos.x}px`}
          style:top={`${columnsMenuPos.y}px`}
          class="fixed inset-auto m-0 z-50 w-48 rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-md select-none"
        >
          <div class="flex items-center justify-between border-b border-border px-2 py-1.5 text-[0.6875rem] text-muted-foreground">
            <span>{t(locale, "table.showColumnsTitle")}</span>
            {#if hiddenColumnCount > 0}
              <button
                type="button"
                role="menuitem"
                onclick={onShowAllColumns}
                class="cursor-pointer font-medium text-primary hover:underline"
              >
                {t(locale, "table.showAllColumns")}
              </button>
            {/if}
          </div>
          <div class="py-1">
            {#each columns as col (col.id)}
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={col.visible}
                disabled={!col.canHide}
                onclick={col.onToggle}
                class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
              >
                <span class="flex items-center gap-2">
                  <span
                    aria-hidden="true"
                    class={[
                      "flex size-3.5 items-center justify-center rounded-[3px] border",
                      col.visible
                        ? "border-primary bg-primary text-primary-foreground"
                        : "border-input bg-background",
                    ].join(" ")}
                  >
                    {#if col.visible}
                      <Check class="size-2.5 stroke-[3]" />
                    {/if}
                  </span>
                  <span>{col.label}</span>
                </span>
              </button>
            {/each}
          </div>
        </div>
      {/if}
    </div>
  </div>

  <!-- Narrow Controls (<= 51.25rem) -->
  <div class="table-narrow-only shrink-0 items-center gap-1.5">
    <div>
      <Button
        bind:ref={overflowBtnEl}
        variant={hiddenColumnCount > 0 || overflowMenuOpen ? "secondary" : "outline"}
        size="icon-sm"
        onclick={() => (overflowMenuOpen = !overflowMenuOpen)}
        onkeydown={(e) => handleTriggerKeydown(e, () => (overflowMenuOpen = true), overflowMenuOpen)}
        aria-label={t(locale, "table.moreActions")}
        data-tooltip={t(locale, "table.moreActions")}
        data-tooltip-side="bottom"
        aria-haspopup="menu"
        aria-expanded={overflowMenuOpen}
        aria-controls={overflowMenuOpen ? overflowMenuId : undefined}
        class="touch-target-compact relative"
      >
        <EllipsisVertical class="size-4" aria-hidden="true" />
        {#if hiddenColumnCount > 0}
          <span
            aria-hidden="true"
            class="pointer-events-none absolute top-1 right-1 size-1.5 rounded-full bg-primary"
          ></span>
        {/if}
      </Button>

      {#if overflowMenuOpen}
        <div
          id={overflowMenuId}
          bind:this={overflowMenuEl}
          popover="manual"
          role="menu"
          aria-label={t(locale, "table.moreActions")}
          style:left={`${overflowMenuPos.x}px`}
          style:top={`${overflowMenuPos.y}px`}
          class="fixed inset-auto m-0 z-50 max-h-[min(70dvh,24rem)] w-52 overflow-y-auto rounded-md border border-border bg-popover p-1 text-xs text-popover-foreground shadow-md select-none"
        >
          {#if port != null && onCopyPort}
            <div class="sm:hidden">
              <button
                type="button"
                role="menuitem"
                aria-label={t(locale, "header.copyPortAria", { port })}
                onclick={() => runOverflowAction(onCopyPort)}
                class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground"
              >
                {#if portCopied}
                  <Check
                    class="size-3.5 shrink-0 text-emerald-600 dark:text-emerald-400"
                    aria-hidden="true"
                  />
                {:else}
                  <Copy class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
                {/if}
                <span class="text-muted-foreground">{t(locale, "header.portLabel")}</span>
                <span class="ml-auto font-mono font-mono-trim">{port}</span>
              </button>
              <hr aria-hidden="true" class="my-1 border-border" />
            </div>
          {/if}

          <div class="px-2 py-1 text-[0.6875rem] font-medium text-muted-foreground">
            {t(locale, "table.exportSection")}
          </div>
          <button
            type="button"
            role="menuitem"
            disabled={exportDisabled}
            onclick={() => runOverflowAction(() => onExport("text"))}
            class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <Download class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{t(locale, "export.textButton")}</span>
          </button>
          <button
            type="button"
            role="menuitem"
            disabled={exportDisabled}
            onclick={() => runOverflowAction(() => onExport("markdown"))}
            class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
          >
            <FileText class="size-3.5 shrink-0 text-muted-foreground" aria-hidden="true" />
            <span>{t(locale, "export.markdownButton")}</span>
          </button>

          <hr aria-hidden="true" class="my-1 border-border" />

          <div class="flex items-center justify-between px-2 py-1 text-[0.6875rem] font-medium text-muted-foreground">
            <span>{t(locale, "table.showColumnsTitle")}</span>
            {#if hiddenColumnCount > 0}
              <button
                type="button"
                role="menuitem"
                onclick={onShowAllColumns}
                class="cursor-pointer font-medium text-primary hover:underline"
              >
                {t(locale, "table.showAllColumns")}
              </button>
            {/if}
          </div>
          {#each columns as col (col.id)}
            <button
              type="button"
              role="menuitemcheckbox"
              aria-checked={col.visible}
              disabled={!col.canHide}
              onclick={col.onToggle}
              class="touch-target-compact flex min-h-7 w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1.5 text-left hover:bg-accent hover:text-accent-foreground disabled:cursor-not-allowed disabled:opacity-50"
            >
              <span class="flex items-center gap-2">
                <span
                  aria-hidden="true"
                  class={[
                    "flex size-3.5 items-center justify-center rounded-[3px] border",
                    col.visible
                      ? "border-primary bg-primary text-primary-foreground"
                      : "border-input bg-background",
                  ].join(" ")}
                >
                  {#if col.visible}
                    <Check class="size-2.5 stroke-[3]" />
                  {/if}
                </span>
                <span>{col.label}</span>
              </span>
            </button>
          {/each}
        </div>
      {/if}
    </div>

    <span aria-hidden="true" class="mx-0.5 h-4 w-px shrink-0 bg-border"></span>

    {#if onOpenCommandPalette}
      <Button
        variant="outline"
        size="icon-sm"
        onclick={onOpenCommandPalette}
        onpointerenter={onPrefetchCommandPalette}
        onfocus={onPrefetchCommandPalette}
        aria-label={t(locale, "palette.title")}
        data-tooltip={t(locale, "palette.title")}
        data-tooltip-side="bottom"
        class="touch-target-compact"
      >
        <Terminal aria-hidden="true" />
      </Button>
    {/if}

    <Button
      variant="outline"
      size="icon-sm"
      onclick={onOpenSettings}
      onpointerenter={onPrefetchSettings}
      onfocus={onPrefetchSettings}
      aria-label={t(locale, "settings.open")}
      data-tooltip={t(locale, "settings.open")}
      data-tooltip-side="bottom"
      class="touch-target-compact"
    >
      <Settings aria-hidden="true" />
    </Button>
  </div>
</div>
