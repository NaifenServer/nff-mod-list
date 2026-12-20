<script lang="ts">
  import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
  import { Check } from "@lucide/svelte";
  import { tick } from "svelte";
  import type { Locale } from "../../../domain/schema.js";
  import { t } from "../../../i18n/index.js";
  import { Input } from "../../shadcn/input/index.js";

  export interface FilterOption {
    value: string;
    label: string;
    count: number;
  }

  let {
    id,
    anchorEl,
    title,
    options,
    selected,
    locale,
    dimZeroCount = false,
    onToggle,
    onClear,
    onClose,
  }: {
    id?: string;
    anchorEl: HTMLElement | null;
    title: string;
    options: readonly FilterOption[];
    selected: readonly string[];
    locale: Locale;
    dimZeroCount?: boolean;
    onToggle: (value: string) => void;
    onClear: () => void;
    onClose: () => void;
  } = $props();

  let popoverEl = $state<HTMLDivElement | null>(null);
  let pos = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  let popoverWidth = $state<number | null>(null);
  let catSearch = $state("");

  const showSearch = $derived(options.length > 8);
  const visibleOptions = $derived.by(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  });

  $effect(() => {
    const anchor = anchorEl;
    const pop = popoverEl as
      | (HTMLDivElement & { showPopover?: () => void; hidePopover?: () => void })
      | null;
    if (!anchor || !pop) return;

    catSearch = "";
    const columnEl = anchor.closest("th");

    try {
      pop.showPopover?.();
    } catch {
      // Ignore if already open or before polyfill loads.
    }

    void tick().then(() => {
      const target = pop.querySelector<HTMLElement>(
        "input[type='search'], button[role='checkbox']",
      );
      target?.focus();
    });

    const measureColumnWidth = (): number | null => {
      if (!columnEl) return null;
      const rect = columnEl.getBoundingClientRect();
      const style = getComputedStyle(columnEl);
      const borderLeft = Number.parseFloat(style.borderLeftWidth) || 0;
      const borderRight = Number.parseFloat(style.borderRightWidth) || 0;
      const innerWidth = rect.width - borderLeft - borderRight;
      return innerWidth > 0 ? innerWidth : null;
    };

    const update = async () => {
      const colWidth = measureColumnWidth();
      const nextWidth = colWidth !== null ? `${colWidth}px` : "";
      if (pop.style.width !== nextWidth) {
        pop.style.width = nextWidth;
      }
      popoverWidth = colWidth;
      const result = await computePosition(anchor, pop, {
        placement: "bottom-end",
        strategy: "fixed",
        middleware: [offset(4), flip(), shift({ padding: 8 })],
      });
      pos = { x: result.x, y: result.y };
    };

    const stopAutoUpdate = autoUpdate(columnEl ?? anchor, pop, () => {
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
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      stopAutoUpdate();
      try {
        pop.hidePopover?.();
      } catch {
        // Ignore if already closed.
      }
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });
</script>

<div
  {id}
  bind:this={popoverEl}
  popover="manual"
  role="dialog"
  aria-label={title}
  style:left={`${pos.x}px`}
  style:top={`${pos.y}px`}
  style:width={popoverWidth !== null ? `${popoverWidth}px` : undefined}
  class="fixed inset-auto m-0 z-50 w-56 rounded-md border border-border bg-popover text-xs text-popover-foreground shadow-md"
>
  <div class="flex items-center justify-between gap-2 border-b border-border bg-muted/60 px-2.5 py-1.5">
    <span class="truncate font-medium text-foreground">{title}</span>
    {#if selected.length > 0}
      <button
        type="button"
        onclick={onClear}
        class="shrink-0 cursor-pointer text-[0.6875rem] font-medium text-primary hover:underline"
      >
        {t(locale, "table.clearSelected", { count: selected.length })}
      </button>
    {:else}
      <span class="shrink-0 text-[0.6875rem] text-muted-foreground">{
        t(locale, "table.filterMultiHint")
      }</span>
    {/if}
  </div>

  {#if showSearch}
    <div class="border-b border-border p-1.5">
      <Input
        type="search"
        bind:value={catSearch}
        aria-label={t(locale, "table.filterCategoryPlaceholder")}
        placeholder={t(locale, "table.filterCategoryPlaceholder")}
        class="min-h-7 px-2 text-xs"
      />
    </div>
  {/if}

  <div class="max-h-60 overflow-y-auto p-1">
    {#if visibleOptions.length === 0}
      <div class="px-2 py-3 text-center text-[0.6875rem] text-muted-foreground">
        {t(locale, "table.noFilterMatches")}
      </div>
    {:else}
      {#each visibleOptions as opt (opt.value)}
        {@const checked = selected.includes(opt.value)}
        {@const dimmed = dimZeroCount && opt.count === 0 && !checked}
        <button
          type="button"
          role="checkbox"
          aria-checked={checked}
          onclick={() => onToggle(opt.value)}
          class={[
            "touch-target-compact flex min-h-7 w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left transition-colors",
            checked ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
            dimmed ? "opacity-45" : "",
          ].join(" ")}
        >
          <span class="flex min-w-0 items-center gap-2">
            <span
              aria-hidden="true"
              class={[
                "flex size-3.5 shrink-0 items-center justify-center rounded-[3px] border",
                checked
                  ? "border-primary bg-primary text-primary-foreground"
                  : "border-input bg-background",
              ].join(" ")}
            >
              {#if checked}
                <Check class="size-2.5 stroke-[3]" aria-hidden="true" />
              {/if}
            </span>
            <span class="truncate">{opt.label}</span>
          </span>
          <span class="shrink-0 font-mono text-[0.6875rem] text-muted-foreground">{opt.count}</span>
        </button>
      {/each}
    {/if}
  </div>
</div>
