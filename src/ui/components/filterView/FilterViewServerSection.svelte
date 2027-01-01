<script lang="ts">
  import { ArrowUpRight, Boxes, ChevronDown, ChevronRight, Plug } from "@lucide/svelte";
  import type { ServerModGroup } from "../../../domain/crossServer.js";
  import type { Locale } from "../../../domain/locale.js";
  import { getServerDisplayName } from "../../../domain/localize/catalog.js";
  import { getServerLoaders, isHybridServer } from "../../../domain/serverConfig.js";
  import type { SideTag } from "../../../domain/side.js";
  import { t } from "../../../i18n/messages.js";
  import { hasLoaderIcon } from "../../shared/loaderIcons.js";
  import BilingualText from "../BilingualText.svelte";
  import LoaderIcon from "../LoaderIcon.svelte";
  import ModRow from "../ModRow.svelte";
  import RollingNumber from "../RollingNumber.svelte";

  let {
    group,
    collapsed,
    locale,
    selectedSides,
    selectedCategories,
    onToggleCollapse,
    onSelectServer,
    onToggleSide,
    onToggleCategory,
  }: {
    group: ServerModGroup;
    collapsed: boolean;
    locale: Locale;
    selectedSides: readonly SideTag[];
    selectedCategories: readonly string[];
    onToggleCollapse: () => void;
    onSelectServer: () => void;
    onToggleSide: (side: SideTag) => void;
    onToggleCategory: (category: string) => void;
  } = $props();

  const modEntries = $derived(group.entries.filter((e) => e.mod.kind !== "plugin"));
  const pluginEntries = $derived(group.entries.filter((e) => e.mod.kind === "plugin"));
  const hybrid = $derived(isHybridServer(group.server) || pluginEntries.length > 0);
  const loaders = $derived(getServerLoaders(group.server));
  const modLoader = $derived(
    loaders.find((l) => l.kind === "mod")?.name ?? t(locale, "export.kindMod"),
  );
  const pluginLoader = $derived(
    loaders.find((l) => l.kind === "plugin")?.name ?? t(locale, "export.kindPlugin"),
  );
</script>

<section data-companion-surface="ledge" class="rounded-xl border bg-card shadow-xs overflow-hidden">
  <div
    class={[
      "flex items-center justify-between gap-3 px-4 py-2.5 select-none",
      !collapsed ? "border-b" : "",
    ].join(" ")}
  >
    <button
      type="button"
      aria-expanded={!collapsed}
      onclick={onToggleCollapse}
      class="flex min-w-0 flex-1 items-center gap-2 text-left cursor-pointer"
    >
      {#if collapsed}
        <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      {:else}
        <ChevronDown class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
      {/if}
      <h3 class="truncate text-sm font-semibold text-foreground">
        <BilingualText text={getServerDisplayName(group.server, locale)} {locale} mode="heading" />
      </h3>
      <span class="inline-flex min-w-0 items-center gap-1 text-xs text-muted-foreground">
        <LoaderIcon name={group.server.loader} size="xs" />
        <span class="truncate">{group.server.loader} · MC {group.server.mcVersion}</span>
      </span>
    </button>

    <button
      type="button"
      onclick={onSelectServer}
      class="inline-flex shrink-0 items-center gap-1 rounded-md px-2 py-1 text-[0.6875rem] font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-foreground cursor-pointer"
    >
      <span>{t(locale, "filterView.openServer")}</span>
      <ArrowUpRight class="size-3" aria-hidden="true" />
    </button>
  </div>

  {#if !collapsed}
    {#if hybrid}
      {#if modEntries.length > 0}
        <div class="flex items-center gap-1.5 border-b border-sky-500/15 bg-sky-500/[0.07] px-4 py-1.5 text-[0.6875rem] font-medium text-sky-700 dark:text-sky-300 select-none">
          {#if hasLoaderIcon(modLoader)}
            <LoaderIcon name={modLoader} size="md" />
          {:else}
            <Boxes class="size-3.5 shrink-0" aria-hidden="true" />
          {/if}
          <span>{t(locale, "list.modsSection", { loader: modLoader })}</span>
          <RollingNumber
            value={modEntries.length}
            class="font-mono text-[0.625rem] opacity-80"
          />
        </div>
        {#each modEntries as entry, idx (entry.key)}
          <div class={idx > 0 ? "border-t" : ""}>
            <ModRow
              mod={entry.mod}
              {locale}
              {selectedSides}
              {selectedCategories}
              {onToggleSide}
              {onToggleCategory}
            />
          </div>
        {/each}
      {/if}

      {#if pluginEntries.length > 0}
        <div
          class={[
            "flex items-center gap-1.5 border-b border-violet-500/15 bg-violet-500/[0.07] px-4 py-1.5 text-[0.6875rem] font-medium text-violet-700 dark:text-violet-300 select-none",
            modEntries.length > 0 ? "border-t" : "",
          ].join(" ")}
        >
          {#if hasLoaderIcon(pluginLoader)}
            <LoaderIcon name={pluginLoader} size="md" />
          {:else}
            <Plug class="size-3.5 shrink-0" aria-hidden="true" />
          {/if}
          <span>{t(locale, "list.pluginsSection", { loader: pluginLoader })}</span>
          <RollingNumber
            value={pluginEntries.length}
            class="font-mono text-[0.625rem] opacity-80"
          />
        </div>
        {#each pluginEntries as entry, idx (entry.key)}
          <div class={idx > 0 ? "border-t border-violet-500/10" : ""}>
            <ModRow
              mod={entry.mod}
              {locale}
              hideSideBadge={true}
              {selectedSides}
              {selectedCategories}
              {onToggleSide}
              {onToggleCategory}
            />
          </div>
        {/each}
      {/if}
    {:else}
      {#each group.entries as entry, idx (entry.key)}
        <div class={idx > 0 ? "border-t" : ""}>
          <ModRow
            mod={entry.mod}
            {locale}
            {selectedSides}
            {selectedCategories}
            {onToggleSide}
            {onToggleCategory}
          />
        </div>
      {/each}
    {/if}
  {/if}
</section>
