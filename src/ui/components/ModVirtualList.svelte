<script lang="ts">
  import { RotateCcw } from "@lucide/svelte";
  import { createVirtualizer } from "@tanstack/svelte-virtual";
  import { get } from "svelte/store";
  import type { ModItem, SideTag, UiLanguage } from "../../domain/schema.js";
  import { Button } from "../shadcn/button/index.js";
  import { getCopy } from "../shared/i18n.js";
  import ModRow from "./ModRow.svelte";

  let {
    mods,
    serverId,
    selectedSides = [],
    selectedCategories = [],
    language = "zh-CN",
    onToggleSide,
    onToggleCategory,
    onResetFilters,
    onScrollChange,
  }: {
    mods: readonly ModItem[];
    serverId: string;
    selectedSides?: readonly SideTag[];
    selectedCategories?: readonly string[];
    language?: UiLanguage;
    onToggleSide?: (side: SideTag) => void;
    onToggleCategory?: (category: string) => void;
    onResetFilters: () => void;
    onScrollChange?: (scrollTop: number, maxScroll: number) => void;
  } = $props();

  const t = $derived(getCopy(language));

  let listElement = $state<HTMLDivElement | null>(null);
  let lastServerId = "";

  const virtualizer = createVirtualizer<HTMLDivElement, HTMLDivElement>({
    count: 0,
    getScrollElement: () => listElement,
    initialRect: { width: 800, height: 640 },
    estimateSize: () => 96,
    overscan: 8,
    getItemKey: (index) => mods[index]?.id ?? index,
  });

  function measureRow(
    node: HTMLDivElement,
    _index: number,
  ): { update(nextIndex: number): void; destroy(): void } {
    get(virtualizer).measureElement(node);
    return {
      update() {
        get(virtualizer).measureElement(node);
      },
      destroy() {
        get(virtualizer).measureElement(null);
      },
    };
  }

  $effect(() => {
    const instance = get(virtualizer) as unknown as {
      setOptions: (opts: unknown) => void;
    };
    const currentMods = mods;
    const scrollEl = listElement;
    instance.setOptions({
      count: currentMods.length,
      getScrollElement: () => scrollEl,
      estimateSize: () => 96,
      overscan: 8,
      getItemKey: (index: number) => currentMods[index]?.id ?? index,
    });
  });

  $effect(() => {
    if (serverId !== lastServerId) {
      lastServerId = serverId;
      listElement?.scrollTo({ top: 0 });
      onScrollChange?.(0, 0);
    }
  });

  function handleScroll(event: Event): void {
    const el = event.currentTarget as HTMLDivElement;
    onScrollChange?.(el.scrollTop, Math.max(0, el.scrollHeight - el.clientHeight));
  }
</script>

{#if mods.length === 0}
  <div class="flex-1 min-h-0 flex flex-col items-center justify-center rounded-xl border bg-card p-10 text-center text-xs text-muted-foreground shadow-xs">
    <p class="mb-2">{t.emptyMods}</p>
    <Button variant="outline" size="sm" onclick={onResetFilters}>
      <RotateCcw />
      <span>{t.resetFilters}</span>
    </Button>
  </div>
{:else}
  <div
    bind:this={listElement}
    onscroll={handleScroll}
    class="flex-1 min-h-0 overflow-y-auto rounded-xl border bg-card shadow-xs"
  >
    <div class="relative w-full" style={`height:${$virtualizer.getTotalSize()}px;`}>
      {#each $virtualizer.getVirtualItems() as virtualRow (virtualRow.key)}
        {@const mod = mods[virtualRow.index]}
        {#if mod}
          <div
            data-index={virtualRow.index}
            use:measureRow={virtualRow.index}
            style={`position:absolute;top:0;left:0;width:100%;transform:translateY(${virtualRow.start}px);`}
            class={virtualRow.index > 0 ? "border-t" : ""}
          >
            <ModRow
              {mod}
              {selectedSides}
              {selectedCategories}
              {language}
              {onToggleSide}
              {onToggleCategory}
            />
          </div>
        {/if}
      {/each}
    </div>
  </div>
{/if}
