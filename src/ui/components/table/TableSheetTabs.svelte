<script lang="ts">
  import { Filter, X } from "@lucide/svelte";
  import type { ServerCatalog } from "../../../domain/catalogSchema.js";
  import type { Locale } from "../../../domain/locale.js";
  import { getServerDisplayName } from "../../../domain/localize/names.js";
  import { getServerLoaders } from "../../../domain/serverConfig.js";
  import { t } from "../../../i18n/messages.js";
  import LoaderIcon from "../LoaderIcon.svelte";

  let {
    servers,
    activeServerId,
    locale,
    hasActiveFilterView = false,
    filterViewActive = false,
    filterMatchCount = 0,
    filterTotalCount = 0,
    onSelect,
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
    onSelect: (serverId: string) => void;
    onOpenFilterView?: () => void;
    onPrefetchFilterView?: () => void;
    onClearFilterView?: () => void;
  } = $props();
</script>

<nav
  data-companion-surface="ledge"
  aria-label={t(locale, "table.sheetTabsAriaLabel")}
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

    {#each servers as server (server.id)}
      {@const active = !filterViewActive && server.id === activeServerId}
      {@const loaders = getServerLoaders(server)}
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
  </ul>
</nav>
