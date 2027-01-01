<script lang="ts">
  import { Check, CircleHelp, Filter, Menu, Settings, Terminal, X } from "@lucide/svelte";
  import { getServerDisplayName } from "../../domain/localize/names.js";
  import { getServerLoaders, isHybridServer } from "../../domain/serverConfig.js";
  import { SIDE_FACET_ORDER } from "../../domain/side.js";
  import { t, translateSideTag } from "../../i18n/messages.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { badgeVariants } from "../shadcn/lib/badge.js";
  import { Button } from "../shadcn/lib/button.js";
  import { Checkbox } from "../shadcn/lib/checkbox.js";
  import { Separator } from "../shadcn/lib/separator.js";
  import { isMacPlatform } from "../shared/platform.js";
  import { paletteShortcutLabel } from "../shared/shortcutLabels.js";
  import LoaderIcon from "./LoaderIcon.svelte";
  import RollingNumber from "./RollingNumber.svelte";

  let {
    store,
    onOpenSettings,
    onOpenCommandPalette,
    onPrefetchSettings,
    onPrefetchCommandPalette,
    onPrefetchFilterView,
  }: {
    store: CatalogStore;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
    onPrefetchSettings?: () => void;
    onPrefetchCommandPalette?: () => void;
    onPrefetchFilterView?: () => void;
  } = $props();

  let mobileDrawerOpen = $state(false);
  const isMac = isMacPlatform();
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape" && mobileDrawerOpen) {
      mobileDrawerOpen = false;
    }
  }}
/>

<!-- Mobile Top Header -->
<div class="shrink-0 flex items-center justify-between border-b bg-card px-4 pt-[max(0.75rem,env(safe-area-inset-top))] pb-3 select-none lg:hidden">
  <div class="flex items-center gap-2">
    <Button
      variant="outline"
      size="icon-sm"
      onclick={() => (mobileDrawerOpen = !mobileDrawerOpen)}
      aria-label={t(store.locale, "sidebar.toggle")}
      aria-expanded={mobileDrawerOpen}
      aria-controls="sidebar-panel"
      class="touch-target"
    >
      {#if mobileDrawerOpen}
        <X aria-hidden="true" />
      {:else}
        <Menu aria-hidden="true" />
      {/if}
    </Button>
    <span class="text-sm font-semibold">{t(store.locale, "app.title")}</span>
  </div>
  <Button
    variant="outline"
    size="icon-sm"
    onclick={onOpenSettings}
    onpointerenter={onPrefetchSettings}
    onfocus={onPrefetchSettings}
    aria-label={t(store.locale, "settings.open")}
    data-tooltip={t(store.locale, "settings.open")}
    data-tooltip-side="bottom"
    class="touch-target-compact"
  >
    <Settings aria-hidden="true" />
  </Button>
</div>

<!-- Left Persistent Sidebar -->
<aside
  id="sidebar-panel"
  data-companion-surface="wall"
  class={[
    "w-full lg:w-68 lg:shrink-0 lg:h-full lg:overflow-y-auto border-b lg:border-b-0 lg:border-r bg-card/60 flex flex-col justify-between p-4 gap-5 select-none",
    mobileDrawerOpen ? "max-h-[55vh] overflow-y-auto" : "hidden lg:flex",
  ].join(" ")}
>
  <div class="space-y-5">
    <div class="hidden lg:flex items-center justify-between gap-2">
      <h1 class="text-sm font-semibold tracking-tight">{t(store.locale, "app.title")}</h1>
    </div>

    <!-- Server List -->
    <section class="space-y-1.5">
      <h2 class="px-1 text-[0.6875rem] font-medium text-muted-foreground">
        {t(store.locale, "sidebar.servers")}
      </h2>
      <ul class="space-y-1">
        {#if store.paletteQuery.trim().length > 0 || store.activeMode === "filter"}
          {@const filterActive = store.activeMode === "filter"}
          <li>
            <div
              class={[
                "flex items-center gap-1 rounded-lg border px-2 py-1.5 transition-colors",
                filterActive
                  ? "border-primary/40 bg-accent text-accent-foreground shadow-xs"
                  : "border-dashed bg-muted/40 hover:bg-muted/70",
              ].join(" ")}
            >
              <button
                type="button"
                aria-current={filterActive ? "true" : undefined}
                onclick={() => {
                  store.openFilterView();
                  mobileDrawerOpen = false;
                }}
                onpointerenter={onPrefetchFilterView}
                onfocus={onPrefetchFilterView}
                class="touch-target flex min-w-0 flex-1 items-center justify-between gap-2 px-1 py-0.5 text-left cursor-pointer"
              >
                <span class="flex min-w-0 items-center gap-1.5">
                  <Filter class="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                  <span class="truncate text-xs font-medium">
                    {t(store.locale, "filterView.title")}
                  </span>
                </span>
                <RollingNumber
                  value={store.filterViewResults.length}
                  live
                  class="font-mono text-[0.6875rem] text-muted-foreground"
                />
              </button>
              <button
                type="button"
                onclick={() => store.exitFilterView(true)}
                aria-label={t(store.locale, "filterView.clear")}
                data-tooltip={t(store.locale, "filterView.clear")}
                data-tooltip-side="right"
                class="touch-target-compact inline-flex min-h-6 min-w-6 shrink-0 items-center justify-center rounded text-muted-foreground hover:bg-background/80 hover:text-foreground cursor-pointer"
              >
                <X class="size-3" aria-hidden="true" />
              </button>
            </div>
          </li>
        {/if}

        {#if store.activeMode === "filter"}
          {#if store.filterViewServers.length > 0}
            <li class="pt-0.5">
              <div class="ml-2.5 space-y-1.5 border-l border-dashed border-primary/35 pl-2.5">
                <ul aria-label={t(store.locale, "filterView.matchedServersAria")} class="space-y-1">
                  {#each store.filterViewServers as srv (srv.id)}
                    {@const active = store.filterViewActiveServer?.id === srv.id}
                    {@const pinned = store.filterViewPinnedServerId === srv.id}
                    {@const filterMatchCount = store.filterViewBaseServerMatchCounts[srv.id] ?? 0}
                    {@const hybrid = isHybridServer(srv)}
                    {@const loaders = getServerLoaders(srv)}
                    {@const modCount = srv.mods.filter((m) => m.kind !== "plugin").length}
                    {@const pluginCount = srv.mods.filter((m) => m.kind === "plugin").length}
                    {@const total = Math.max(1, srv.mods.length)}
                    <li>
                      <button
                        type="button"
                        aria-pressed={active}
                        onclick={() => {
                          if (!pinned) store.toggleFilterViewServer(srv.id);
                          mobileDrawerOpen = false;
                        }}
                        class={[
                          "touch-target group w-full rounded-lg border px-2.5 py-2 text-left transition-colors cursor-pointer",
                          active
                            ? "border-primary/50 bg-primary/10 text-foreground shadow-xs"
                            : filterMatchCount === 0
                              ? "border-dashed border-border/75 bg-muted/20 opacity-50 hover:opacity-100 hover:border-primary/40 hover:bg-primary/5"
                              : "border-dashed border-border/75 bg-muted/20 hover:border-primary/40 hover:bg-primary/5",
                        ].join(" ")}
                      >
                        <div class="flex items-center justify-between gap-2">
                          <span class="flex min-w-0 items-center gap-1.5">
                            {#if active}
                              <Check class="size-3 shrink-0 text-primary" aria-hidden="true" />
                            {:else}
                              <Filter
                                class="size-3 shrink-0 text-muted-foreground/70 group-hover:text-primary"
                                aria-hidden="true"
                              />
                            {/if}
                            <span class="truncate text-xs font-medium">{
                              getServerDisplayName(srv, store.locale)
                            }</span>
                          </span>
                          <span
                            class="font-mono font-mono-trim text-[0.6875rem] text-muted-foreground"
                          >
                            {`${filterMatchCount}/${srv.mods.length}`}
                          </span>
                        </div>
                        <div class="mt-0.5 flex flex-wrap items-center gap-1 text-[0.6875rem] text-muted-foreground">
                          {#if hybrid}
                            {#each loaders as loader, idx (`${loader.kind}:${loader.name}`)}
                              {#if idx > 0}
                                <span class="text-muted-foreground">+</span>
                              {/if}
                              <span
                                class={[
                                  "inline-flex items-center gap-1 transition-colors duration-200",
                                  loader.kind === "plugin"
                                    ? active
                                      ? "font-medium text-violet-600 dark:text-violet-400"
                                      : "text-muted-foreground group-hover:text-violet-600 dark:group-hover:text-violet-400 group-focus-visible:text-violet-600 dark:group-focus-visible:text-violet-400"
                                    : active
                                      ? "font-medium text-sky-600 dark:text-sky-400"
                                      : "text-muted-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 group-focus-visible:text-sky-600 dark:group-focus-visible:text-sky-400",
                                ].join(" ")}
                              >
                                <LoaderIcon name={loader.name} size="xs" />
                                {loader.name}
                              </span>
                            {/each}
                          {:else}
                            <span class="inline-flex items-center gap-1">
                              <LoaderIcon name={srv.loader} size="xs" />
                              {srv.loader}
                            </span>
                          {/if}
                          <span>·</span>
                          <span class="font-mono font-mono-trim">{srv.mcVersion}</span>
                        </div>
                        {#if hybrid}
                          <div
                            class={[
                              "grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
                              active
                                ? "mt-1.5 grid-rows-[1fr] opacity-100"
                                : "mt-0 grid-rows-[0fr] opacity-0 group-hover:mt-1.5 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-focus-visible:mt-1.5 group-focus-visible:grid-rows-[1fr] group-focus-visible:opacity-100",
                            ].join(" ")}
                          >
                            <div class="overflow-hidden">
                              <div class="flex h-1 w-full overflow-hidden rounded-full bg-muted">
                                <div
                                  class="bg-sky-500/80"
                                  style={`width:${Math.round((modCount / total) * 100)}%`}
                                >
                                </div>
                                <div
                                  class="bg-violet-500/85"
                                  style={`width:${Math.round((pluginCount / total) * 100)}%`}
                                >
                                </div>
                              </div>
                            </div>
                          </div>
                        {/if}
                      </button>
                    </li>
                  {/each}
                </ul>
              </div>
            </li>
          {/if}
        {:else}
          {#each store.servers as srv (srv.id)}
            {@const active = store.activeMode === "server" && store.activeServer?.id === srv.id}
            {@const hybrid = isHybridServer(srv)}
            {@const loaders = getServerLoaders(srv)}
            {@const modCount = srv.mods.filter((m) => m.kind !== "plugin").length}
            {@const pluginCount = srv.mods.filter((m) => m.kind === "plugin").length}
            {@const total = Math.max(1, srv.mods.length)}
            <li>
              <button
                type="button"
                aria-current={active ? "true" : undefined}
                onclick={() => {
                  store.selectServer(srv.id);
                  mobileDrawerOpen = false;
                }}
                class={[
                  "touch-target group w-full rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer",
                  active
                    ? "border-primary/40 bg-accent text-accent-foreground shadow-xs"
                    : "border-transparent hover:bg-muted/60",
                ].join(" ")}
              >
                <div class="flex items-center justify-between gap-2">
                  <span class="truncate text-xs font-medium">{
                    getServerDisplayName(srv, store.locale)
                  }</span>
                  <span class="font-mono font-mono-trim text-[0.6875rem] text-muted-foreground">
                    {srv.mods.length}
                  </span>
                </div>
                <div class="mt-0.5 flex flex-wrap items-center gap-1 text-[0.6875rem] text-muted-foreground">
                  {#if hybrid}
                    {#each loaders as loader, idx (`${loader.kind}:${loader.name}`)}
                      {#if idx > 0}
                        <span class="text-muted-foreground">+</span>
                      {/if}
                      <span
                        class={[
                          "inline-flex items-center gap-1 transition-colors duration-200",
                          loader.kind === "plugin"
                            ? active
                              ? "font-medium text-violet-600 dark:text-violet-400"
                              : "text-muted-foreground group-hover:text-violet-600 dark:group-hover:text-violet-400 group-focus-visible:text-violet-600 dark:group-focus-visible:text-violet-400"
                            : active
                              ? "font-medium text-sky-600 dark:text-sky-400"
                              : "text-muted-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 group-focus-visible:text-sky-600 dark:group-focus-visible:text-sky-400",
                        ].join(" ")}
                      >
                        <LoaderIcon name={loader.name} size="xs" />
                        {loader.name}
                      </span>
                    {/each}
                  {:else}
                    <span class="inline-flex items-center gap-1">
                      <LoaderIcon name={srv.loader} size="xs" />
                      {srv.loader}
                    </span>
                  {/if}
                  <span>·</span>
                  <span class="font-mono font-mono-trim">{srv.mcVersion}</span>
                </div>
                {#if hybrid}
                  <div
                    class={[
                      "grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
                      active
                        ? "mt-1.5 grid-rows-[1fr] opacity-100"
                        : "mt-0 grid-rows-[0fr] opacity-0 group-hover:mt-1.5 group-hover:grid-rows-[1fr] group-hover:opacity-100 group-focus-visible:mt-1.5 group-focus-visible:grid-rows-[1fr] group-focus-visible:opacity-100",
                    ].join(" ")}
                  >
                    <div class="overflow-hidden">
                      <div class="flex h-1 w-full overflow-hidden rounded-full bg-muted">
                        <div
                          class="bg-sky-500/80"
                          style={`width:${Math.round((modCount / total) * 100)}%`}
                        >
                        </div>
                        <div
                          class="bg-violet-500/85"
                          style={`width:${Math.round((pluginCount / total) * 100)}%`}
                        >
                        </div>
                      </div>
                    </div>
                  </div>
                {/if}
              </button>
            </li>
          {/each}
        {/if}
      </ul>
    </section>

    <Separator />

    <!-- Side Requirement Multi-Select Checkboxes (Always 4 Rows) -->
    <section class="space-y-1.5">
      <div class="flex items-center justify-between px-1">
        <div class="flex items-center gap-1">
          <h2 class="text-[0.6875rem] font-medium text-muted-foreground">
            {t(store.locale, "sidebar.side")}
          </h2>
          <button
            type="button"
            popovertarget="side-help"
            popovertargetaction="show"
            {...({ interestfor: "side-help" } as Record<string, string>)}
            aria-label={t(store.locale, "sidebar.sideHelpLabel")}
            aria-expanded="false"
            class="touch-target-compact inline-flex min-h-6 min-w-6 items-center justify-center rounded text-muted-foreground hover:bg-muted hover:text-foreground cursor-pointer"
          >
            <CircleHelp class="size-3.5" aria-hidden="true" />
          </button>
          <div id="side-help" popover="hint" role="tooltip" class="toggletip">
            <dl class="space-y-1.5 text-left">
              <div>
                <dt class="font-semibold text-foreground">
                  {translateSideTag("server", store.locale)}
                </dt>
                <dd class="text-muted-foreground">{t(store.locale, "sidebar.sideHelpServer")}</dd>
              </div>
              <div>
                <dt class="font-semibold text-foreground">
                  {translateSideTag("client", store.locale)}
                </dt>
                <dd class="text-muted-foreground">{t(store.locale, "sidebar.sideHelpClient")}</dd>
              </div>
              <div>
                <dt class="font-semibold text-foreground">
                  {translateSideTag("unknown", store.locale)}
                </dt>
                <dd class="text-muted-foreground">{t(store.locale, "sidebar.sideHelpUnknown")}</dd>
              </div>
            </dl>
          </div>
        </div>
        {#if store.sideFilters.length > 0}
          <button
            type="button"
            onclick={() => store.clearSideFilters()}
            class="text-[0.6875rem] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {t(store.locale, "sidebar.clear")}
          </button>
        {/if}
      </div>
      <div class="space-y-0.5">
        <label
          class={[
            "touch-target flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors cursor-pointer select-none",
            store.sideFilters.length === 0
              ? "bg-secondary/70 font-medium text-secondary-foreground"
              : "text-foreground/85 hover:bg-muted/60",
          ].join(" ")}
        >
          <span class="flex items-center gap-2">
            <Checkbox
              checked={store.sideFilters.length === 0}
              onCheckedChange={() => store.clearSideFilters()}
            />
            <span>{t(store.locale, "sidebar.all")}</span>
          </span>
          <RollingNumber
            value={store.activeMode === "filter"
            ? store.filterViewPool.length
            : (store.activeServer?.mods.length ?? 0)}
            class="font-mono text-[0.6875rem] text-muted-foreground"
          />
        </label>

        {#each SIDE_FACET_ORDER as side (side)}
          {@const count = store.sideCounts[side]}
          {@const checked = store.sideFilters.includes(side)}
          <label
            class={[
              "touch-target flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors cursor-pointer select-none",
              checked
                ? "bg-secondary/70 font-medium text-secondary-foreground"
                : "text-foreground/85 hover:bg-muted/60",
              count === 0 ? "opacity-45" : "",
            ].join(" ")}
          >
            <span class="flex items-center gap-2">
              <Checkbox {checked} onCheckedChange={() => store.toggleSideFilter(side)} />
              <span>{translateSideTag(side, store.locale)}</span>
            </span>
            <RollingNumber
              value={count}
              class="font-mono text-[0.6875rem] text-muted-foreground"
            />
          </label>
        {/each}
      </div>
    </section>

    {#if store.availableCategories.length > 0}
      <Separator />
      <!-- Category Multi-Select Pills -->
      <section class="space-y-1.5">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-[0.6875rem] font-medium text-muted-foreground">
            {
              store.activeMode === "filter" || store.isActiveHybrid
              ? t(store.locale, "sidebar.categories")
              : t(store.locale, "sidebar.modCategories")
            }
          </h2>
          {#if store.categoryFilters.length > 0}
            <button
              type="button"
              onclick={() => store.clearCategoryFilters()}
              class="text-[0.6875rem] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {t(store.locale, "sidebar.clear")}
            </button>
          {/if}
        </div>
        <div class="flex flex-wrap gap-1.5">
          {#each store.availableCategories as cat (cat.id)}
            {@const active = store.categoryFilters.includes(cat.id)}
            <button
              type="button"
              onclick={() => store.toggleCategoryFilter(cat.id)}
              aria-pressed={active}
              data-companion-target="badge"
              class={[
                badgeVariants({ variant: active ? "default" : "outline" }),
                "touch-target-compact gap-1.5 cursor-pointer",
                active ? "" : "font-normal text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              <span>{cat.label}</span>
              <RollingNumber
                value={cat.count}
                class="font-mono text-[0.625rem] opacity-70"
              />
            </button>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  <!-- Sidebar Footer Triggers -->
  <div class="shrink-0 space-y-1.5 border-t pt-3">
    {#if onOpenCommandPalette}
      <button
        type="button"
        onclick={onOpenCommandPalette}
        onpointerenter={onPrefetchCommandPalette}
        onfocus={onPrefetchCommandPalette}
        class="touch-target flex w-full items-center justify-between gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
      >
        <span class="flex items-center gap-1.5">
          <Terminal class="size-3.5" aria-hidden="true" />
          <span>{t(store.locale, "palette.title")}</span>
        </span>
        <span class="flex shrink-0 items-center gap-1 [@media(pointer:coarse)]:hidden">
          <kbd
            aria-hidden="true"
            class="rounded border bg-muted px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-muted-foreground"
          >
            {paletteShortcutLabel(isMac)}
          </kbd>
        </span>
      </button>
    {/if}

    <button
      type="button"
      onclick={onOpenSettings}
      onpointerenter={onPrefetchSettings}
      onfocus={onPrefetchSettings}
      class="touch-target flex w-full items-center gap-2 rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer"
    >
      <Settings class="size-3.5" aria-hidden="true" />
      <span>{t(store.locale, "settings.open")}</span>
    </button>
  </div>
</aside>
