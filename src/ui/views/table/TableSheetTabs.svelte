<script lang="ts">
  import { Check, Filter, X } from "@lucide/svelte";
  import type { ServerCatalog } from "../../../domain/shared/catalogSchema.js";
  import type { Locale } from "../../../i18n/locale.js";
  import { getServerDisplayName } from "../../../i18n/catalog.js";
  import { getServerLoaders } from "../../../domain/shared/serverConfig.js";
  import { t } from "../../../i18n/messages.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";

  let {
    servers,
    activeServerId,
    locale,
    hasActiveFilterView = false,
    filterViewActive = false,
    filterMatchCount = 0,
    filterTotalCount = 0,
    filterServerMatchCounts,
    activeFilterServerId = null,
    pinnedFilterServerId = null,
    onSelect,
    onSelectFilterServer,
    onOpenFilterView,
    onPrefetchFilterView,
    onClearFilterView,
  }: {
    servers: readonly ServerCatalog[];
    activeServerId: string;
    locale: Locale;
    hasActiveFilterView?: boolean;
    filterViewActive?: boolean;
    filterMatchCount?: number;
    filterTotalCount?: number;
    filterServerMatchCounts?: Readonly<Record<string, number>>;
    activeFilterServerId?: string | null;
    pinnedFilterServerId?: string | null;
    onSelect: (serverId: string) => void;
    onSelectFilterServer?: (serverId: string) => void;
    onOpenFilterView?: () => void;
    onPrefetchFilterView?: () => void;
    onClearFilterView?: () => void;
  } = $props();
</script>

<nav
  data-companion-surface="ledge"
  aria-label={t(locale, filterViewActive ? "filterView.matchedServersAria" : "table.sheetTabsAriaLabel")}
  class="flex min-h-9 shrink-0 items-end overflow-x-auto border-t border-border bg-muted/60 px-2 pt-1 select-none"
>
  <ul class="flex items-end gap-0.5">
    {#if hasActiveFilterView && onOpenFilterView}
      <li
        class={[
          "flex shrink-0 items-stretch rounded-t-md border border-b-0 transition-colors",
          filterViewActive
            ? "z-10 border-border bg-background text-primary"
            : "border-primary/35 bg-primary/10 text-primary",
        ].join(" ")}
      >
        <button
          type="button"
          aria-current={filterViewActive ? "page" : undefined}
          onclick={onOpenFilterView}
          onpointerenter={onPrefetchFilterView}
          onfocus={onPrefetchFilterView}
          class={[
            "touch-target-compact flex min-h-8 cursor-pointer items-center gap-1.5 px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-primary/15",
            onClearFilterView ? "rounded-tl-md" : "rounded-t-md",
          ].join(" ")}
        >
          <Filter class="size-3" aria-hidden="true" />
          <span>{t(locale, "filterView.title")}</span>
          <span class="rounded bg-primary/15 px-1 py-0.5 font-mono font-mono-trim text-[0.625rem]">
            {filterMatchCount}/{filterTotalCount}
          </span>
        </button>
        {#if onClearFilterView}
          <button
            type="button"
            onclick={onClearFilterView}
            aria-label={t(locale, "filterView.clear")}
            data-tooltip={t(locale, "filterView.clear")}
            data-tooltip-side="top"
            class="touch-target-compact flex min-h-8 cursor-pointer items-center justify-center rounded-tr-md border-l border-primary/25 px-1.5 transition-colors hover:bg-primary/20"
          >
            <X class="size-3" aria-hidden="true" />
          </button>
        {/if}
      </li>
    {/if}

    {#if filterViewActive}
      {#if servers.length > 0}
        <li aria-hidden="true" class="flex shrink-0 items-center pb-1.5 pl-1.5 pr-1">
          <span class="h-4 w-px bg-border"></span>
        </li>
      {/if}

      {#each servers as server (server.id)}
        {const active = $derived(activeFilterServerId === server.id)}
        {const pinned = $derived(pinnedFilterServerId === server.id)}
        {const matchCount = $derived(filterServerMatchCounts?.[server.id] ?? 0)}
        {const loaders = $derived(getServerLoaders(server))}
        <li class="mb-1 shrink-0">
          <button
            type="button"
            aria-pressed={active}
            onclick={() => {
              if (!pinned) onSelectFilterServer?.(server.id);
            }}
            class={[
              "touch-target-compact flex min-h-6 shrink-0 cursor-pointer items-center gap-1.5 rounded-md border px-2 py-0.5 text-xs whitespace-nowrap transition-colors",
              active
                ? "border-primary/50 bg-primary/12 font-medium text-primary"
                : matchCount === 0
                  ? "border-dashed border-border bg-background/50 font-normal text-muted-foreground opacity-55 hover:opacity-100 hover:border-primary/45 hover:bg-primary/5 hover:text-foreground"
                  : "border-dashed border-border bg-background/50 font-normal text-muted-foreground hover:border-primary/45 hover:bg-primary/5 hover:text-foreground",
            ].join(" ")}
          >
            {#if active}
              <Check class="size-3 shrink-0" aria-hidden="true" />
            {/if}
            {#each loaders as loader (`${loader.kind}:${loader.name}`)}
              <LoaderIcon name={loader.name} size="xs" />
            {/each}
            <span>{getServerDisplayName(server, locale)}</span>
            <span class="font-mono font-mono-trim text-[0.625rem] tabular-nums opacity-80">
              {matchCount}
            </span>
          </button>
        </li>
      {/each}
    {:else}
      {#each servers as server (server.id)}
        {const active = $derived(server.id === activeServerId)}
        {const loaders = $derived(getServerLoaders(server))}
        <li class="shrink-0">
          <button
            type="button"
            aria-current={active ? "page" : undefined}
            onclick={() => onSelect(server.id)}
            class={[
              "touch-target-compact group relative flex min-h-8 shrink-0 cursor-pointer items-center gap-2 rounded-t-md border border-b-0 px-3 text-xs whitespace-nowrap transition-colors",
              active
                ? "z-10 border-border bg-background font-semibold text-foreground"
                : "border-transparent bg-transparent font-normal text-muted-foreground hover:bg-background/60 hover:text-foreground",
            ].join(" ")}
          >
            <span>{getServerDisplayName(server, locale)}</span>
            <span
              class={[
                "inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem]",
                active ? "bg-muted text-foreground" : "bg-muted/80 text-muted-foreground",
              ].join(" ")}
            >
              {#each loaders as loader (`${loader.kind}:${loader.name}`)}
                <LoaderIcon name={loader.name} size="xs" />
              {/each}
              {server.mcVersion}
            </span>
          </button>
        </li>
      {/each}
    {/if}
  </ul>
</nav>
