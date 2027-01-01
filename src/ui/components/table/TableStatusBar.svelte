<script lang="ts">
  import { Settings, Terminal } from "@lucide/svelte";
  import type { ServerCatalog } from "../../../domain/catalogSchema.js";
  import type { Locale } from "../../../domain/locale.js";
  import { isHybridServer } from "../../../domain/serverConfig.js";
  import { formatSyncTime } from "../../../i18n/format.js";
  import { t, tp } from "../../../i18n/messages.js";
  import ExpandableIconButton from "../ExpandableIconButton.svelte";
  import ExpandableIconGroup from "../ExpandableIconGroup.svelte";

  let {
    server,
    filteredCount,
    filteredModCount,
    filteredPluginCount,
    locale,
    filterMode = false,
    filterTotalCount,
    matchedServerCount,
    onOpenSettings,
    onOpenCommandPalette,
    onPrefetchSettings,
    onPrefetchCommandPalette,
  }: {
    server: ServerCatalog | null;
    filteredCount: number;
    filteredModCount: number;
    filteredPluginCount: number;
    locale: Locale;
    filterMode?: boolean;
    filterTotalCount?: number;
    matchedServerCount?: number;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
    onPrefetchSettings?: () => void;
    onPrefetchCommandPalette?: () => void;
  } = $props();

  const hybrid = $derived(server ? isHybridServer(server) : false);
</script>

<footer
  data-companion-surface="ledge"
  class="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border bg-muted/60 px-3 py-1 text-[0.6875rem] text-muted-foreground select-none"
>
  <ExpandableIconGroup class="table-desktop-only shrink-0 gap-1.5">
    <ExpandableIconButton
      label={t(locale, "settings.open")}
      size="xs"
      onclick={onOpenSettings}
      onPrefetch={onPrefetchSettings}
    >
      <Settings class="size-3" aria-hidden="true" />
    </ExpandableIconButton>
    {#if onOpenCommandPalette}
      <ExpandableIconButton
        label={t(locale, "palette.title")}
        size="xs"
        onclick={onOpenCommandPalette}
        onPrefetch={onPrefetchCommandPalette}
      >
        <Terminal class="size-3" aria-hidden="true" />
      </ExpandableIconButton>
    {/if}
  </ExpandableIconGroup>

  <div class="flex min-w-0 flex-wrap items-center gap-y-1">
    {#if filterMode}
      <div class="flex items-center gap-1.5 whitespace-nowrap tabular-nums">
        <span>
          {
            t(locale, "filterView.statusSummary", {
              shown: filteredCount,
              total: filterTotalCount ?? filteredCount,
              serversText: tp(locale, "filterView.serversCount", matchedServerCount ?? 0),
            })
          }
        </span>
      </div>
    {:else if server}
      <div class="flex items-center gap-1.5 pr-3 whitespace-nowrap tabular-nums">
        {#if hybrid}
          <span>
            {
              t(locale, "table.shownHybrid", {
                shown: filteredCount,
                total: server.mods.length,
                modsText: tp(locale, "table.hybridModsCount", filteredModCount),
                pluginsText: tp(locale, "table.hybridPluginsCount", filteredPluginCount),
              })
            }
          </span>
        {:else}
          <span>
            {
              tp(locale, "table.shownMods", filteredCount, {
                shown: filteredCount,
                total: server.mods.length,
              })
            }
          </span>
        {/if}
      </div>

      <div class="flex items-center gap-1.5 whitespace-nowrap sm:border-l sm:border-border sm:pl-3">
        <time datetime={server.lastSyncedAt}>
          {t(locale, "header.lastSynced", { time: formatSyncTime(server.lastSyncedAt, locale) })}
        </time>
      </div>
    {/if}
  </div>
</footer>
