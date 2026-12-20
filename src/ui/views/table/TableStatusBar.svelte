<script lang="ts">
  import { Settings2, Terminal } from "@lucide/svelte";
  import { isHybridServer } from "../../../domain/catalog.js";
  import type { Locale, ServerCatalog } from "../../../domain/schema.js";
  import { t } from "../../../i18n/index.js";
  import { formatSyncTime } from "../../../state/catalog.svelte.js";
  import ExpandableIconButton from "./ExpandableIconButton.svelte";
  import ExpandableIconGroup from "./ExpandableIconGroup.svelte";

  let {
    server,
    filteredCount,
    filteredModCount,
    filteredPluginCount,
    locale,
    onOpenSettings,
    onOpenCommandPalette,
  }: {
    server: ServerCatalog | null;
    filteredCount: number;
    filteredModCount: number;
    filteredPluginCount: number;
    locale: Locale;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
  } = $props();

  const hybrid = $derived(server ? isHybridServer(server) : false);
</script>

<footer class="flex min-h-9 shrink-0 flex-wrap items-center justify-between gap-x-3 gap-y-1 border-t border-border bg-muted/60 px-3 py-1 text-[0.6875rem] text-muted-foreground">
  <ExpandableIconGroup class="shrink-0 gap-1.5">
    <ExpandableIconButton label={t(locale, "settings.open")} size="xs" onclick={onOpenSettings}>
      <Settings2 class="size-3" aria-hidden="true" />
    </ExpandableIconButton>
    {#if onOpenCommandPalette}
      <ExpandableIconButton
        label={t(locale, "palette.title")}
        size="xs"
        onclick={onOpenCommandPalette}
      >
        <Terminal class="size-3" aria-hidden="true" />
      </ExpandableIconButton>
    {/if}
  </ExpandableIconGroup>

  <div class="flex min-w-0 flex-wrap items-center gap-y-1">
    {#if server}
      <div class="flex items-center gap-1.5 pr-3 whitespace-nowrap">
        <span>{t(locale, "table.shownPrefix")}</span>
        <span class="font-mono font-medium text-foreground">
          {filteredCount}/{server.mods.length}
        </span>
        {#if hybrid}
          <span class="font-mono text-muted-foreground">
            {
              t(locale, "table.hybridUnit", { mods: filteredModCount, plugins: filteredPluginCount })
            }
          </span>
        {:else}
          <span>{t(locale, "table.modsUnit")}</span>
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
