<script lang="ts">
  import {
    ArrowUpDown,
    Boxes,
    Check,
    ChevronRight,
    Copy,
    Download,
    ExternalLink,
    FileText,
    Filter,
    FolderTree,
    Monitor,
    Moon,
    Plug,
    RotateCcw,
    Search,
    Server,
    Settings,
    SlidersHorizontal,
    Sun,
    Tag,
  } from "@lucide/svelte";
  import type { ThemeMode } from "../../../domain/appearance.js";
  import type { PaletteItem } from "../../commandPalette/types.js";

  interface Props {
    item: PaletteItem;
    theme: ThemeMode;
    selected: boolean;
    onPointerMove: (event: PointerEvent, item: PaletteItem) => void;
    onExecute: (item: PaletteItem) => void;
  }

  let { item, theme, selected, onPointerMove, onExecute }: Props = $props();
</script>

<button
  id={`cmd-opt-${item.id}`}
  type="button"
  role="option"
  tabindex={-1}
  aria-selected={selected}
  aria-disabled={item.disabled ? "true" : undefined}
  disabled={item.disabled}
  data-item-id={item.id}
  data-selected={selected ? "" : undefined}
  data-disabled={item.disabled ? "" : undefined}
  onpointermove={(e) => onPointerMove(e, item)}
  onclick={() => onExecute(item)}
  class="commandPaletteRow touch-target-compact group flex w-full items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-left text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:opacity-40 cursor-pointer"
>
  <span class="flex min-w-0 items-center gap-2">
    {#if item.iconKey === "sorts"}
      <SlidersHorizontal class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "filters"}
      <FolderTree class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "reset"}
      <RotateCcw class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "copy"}
      <Copy class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "export-txt"}
      <Download class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "export-md"}
      <FileText class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "settings"}
      <Settings class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "theme"}
      {#if theme === "light"}
        <Sun class="size-3.5 shrink-0" aria-hidden="true" />
      {:else if theme === "dark"}
        <Moon class="size-3.5 shrink-0" aria-hidden="true" />
      {:else}
        <Monitor class="size-3.5 shrink-0" aria-hidden="true" />
      {/if}
    {:else if item.iconKey === "sort"}
      <ArrowUpDown class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "server"}
      <Server class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "side"}
      <Filter class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "category"}
      <Tag class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "mod"}
      <Boxes class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "plugin"}
      <Plug class="size-3.5 shrink-0" aria-hidden="true" />
    {:else if item.iconKey === "query"}
      <Check class="size-3.5 shrink-0" aria-hidden="true" />
    {:else}
      <Search class="size-3.5 shrink-0" aria-hidden="true" />
    {/if}

    <span class="truncate font-medium text-foreground">
      {item.primaryText}
    </span>
    {#if item.secondaryText}
      <span class="truncate text-[0.6875rem] text-muted-foreground">
        {item.secondaryText}
      </span>
    {/if}
  </span>

  <span class="flex shrink-0 items-center gap-1.5">
    {#if item.trailingText}
      <span class="font-mono text-[0.6875rem]">{item.trailingText}</span>
    {/if}
    {#if item.active}
      <Check class="size-3.5 text-primary" aria-hidden="true" />
    {/if}
    {#if item.kind === "filter-facet"}
      <ChevronRight class="commandPaletteChevron size-3.5 opacity-70" aria-hidden="true" />
    {:else if item.kind === "mod"}
      <ExternalLink class="size-3 opacity-75" aria-hidden="true" />
    {/if}
  </span>
</button>
