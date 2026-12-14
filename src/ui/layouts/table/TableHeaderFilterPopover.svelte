<script lang="ts">
  import { computePosition, flip, offset, shift } from "@floating-ui/dom";
  import { Check } from "@lucide/svelte";
  import type { UiLanguage } from "../../../domain/schema.js";
  import { Input } from "../../shadcn/input/index.js";
  import { getCopy } from "../../shared/i18n.js";
  import { getTableCopy } from "./copy.js";

  export interface FilterOption {
    value: string;
    label: string;
    count: number;
  }

  let {
    anchorEl,
    title,
    options,
    selected,
    language = "zh-CN",
    onToggle,
    onClear,
    onClose,
  }: {
    anchorEl: HTMLElement | null;
    title: string;
    options: readonly FilterOption[];
    selected: readonly string[];
    language?: UiLanguage;
    onToggle: (value: string) => void;
    onClear: () => void;
    onClose: () => void;
  } = $props();

  let popoverEl = $state<HTMLDivElement | null>(null);
  let pos = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  let catSearch = $state("");

  const t = $derived(getCopy(language));
  const tc = $derived(getTableCopy(language));
  const showSearch = $derived(options.length > 8);
  const visibleOptions = $derived.by(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return options;
    return options.filter((o) => o.label.toLowerCase().includes(q));
  });

  $effect(() => {
    const anchor = anchorEl;
    const pop = popoverEl;
    if (!anchor || !pop) return;

    const update = async () => {
      const result = await computePosition(anchor, pop, {
        placement: "bottom-start",
        strategy: "fixed",
        middleware: [offset(4), flip(), shift({ padding: 8 })],
      });
      pos = { x: result.x, y: result.y };
    };

    void update();

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (pop.contains(target) || anchor.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
    };
    const onResize = () => {
      void update();
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("resize", onResize);

    return () => {
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("resize", onResize);
    };
  });
</script>

<div
  bind:this={popoverEl}
  role="dialog"
  aria-label={title}
  style={`left:${pos.x}px;top:${pos.y}px;`}
  class="fixed z-50 w-56 rounded-md border border-border bg-popover text-xs text-popover-foreground shadow-md"
>
  <div class="flex items-center justify-between border-b border-border bg-muted/60 px-2.5 py-1.5">
    <span class="font-medium text-foreground">{title}</span>
    {#if selected.length > 0}
      <button
        type="button"
        onclick={onClear}
        class="cursor-pointer text-[11px] font-medium text-primary hover:underline"
      >
        {t.clear} ({selected.length})
      </button>
    {:else}
      <span class="text-[11px] text-muted-foreground">{tc.filterMultiHint}</span>
    {/if}
  </div>

  {#if showSearch}
    <div class="border-b border-border p-1.5">
      <Input
        bind:value={catSearch}
        placeholder={tc.filterCategoryPlaceholder}
        class="h-7 px-2 text-xs"
      />
    </div>
  {/if}

  <div class="max-h-60 overflow-y-auto p-1">
    {#if visibleOptions.length === 0}
      <div class="px-2 py-3 text-center text-[11px] text-muted-foreground">
        {tc.noFilterMatches}
      </div>
    {:else}
      {#each visibleOptions as opt (opt.value)}
        {@const checked = selected.includes(opt.value)}
        <button
          type="button"
          onclick={() => onToggle(opt.value)}
          class={[
            "flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1.5 text-left transition-colors",
            checked ? "bg-accent text-accent-foreground" : "hover:bg-accent/60",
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
                <Check class="size-2.5 stroke-[3]" />
              {/if}
            </span>
            <span class="truncate">{opt.label}</span>
          </span>
          <span class="shrink-0 font-mono text-[11px] text-muted-foreground">{opt.count}</span>
        </button>
      {/each}
    {/if}
  </div>
</div>
