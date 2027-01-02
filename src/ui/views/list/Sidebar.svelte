<script lang="ts">
  import { Check, CircleHelp, Filter, Menu, Settings, Terminal, X } from "@lucide/svelte";
  import { getServerDisplayName } from "../../../i18n/catalog.js";
  import { getServerLoaders, isHybridServer } from "../../../domain/shared/serverConfig.js";
  import { SIDE_FACET_ORDER } from "../../../domain/shared/side.js";
  import { t, translateSideTag } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { Badge, badgeVariants } from "../../shadcn/lib/badge.js";
  import { Button } from "../../shadcn/lib/button.js";
  import { Checkbox } from "../../shadcn/lib/checkbox.js";
  import { Separator } from "../../shadcn/lib/separator.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import { paletteShortcutLabel } from "../../shared/shortcutLabels.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import RollingNumber from "../../components/RollingNumber.svelte";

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
  let footerEl = $state<HTMLDivElement | null>(null);
  let paletteLabelEl = $state<HTMLSpanElement | null>(null);
  let settingsLabelEl = $state<HTMLSpanElement | null>(null);
  let footerFitsRow = $state(false);
  const isMac = isMacPlatform();
  const activeSidebarFilterCount = $derived(
    store.sideFilters.length + store.categoryFilters.length,
  );

  $effect(() => {
    const el = footerEl;
    const _locale = store.locale;
    const _drawer = mobileDrawerOpen;
    const _hasPalette = Boolean(onOpenCommandPalette);
    void _locale;
    void _drawer;
    if (!el) return;

    const measure = () => {
      const containerWidth = el.clientWidth;
      if (containerWidth <= 0) return;
      const settingsLabelW = settingsLabelEl?.getBoundingClientRect().width ?? 0;
      const settingsNeeded = Math.ceil(settingsLabelW) + 42;
      if (!_hasPalette) {
        footerFitsRow = true;
        return;
      }
      const paletteLabelW = paletteLabelEl?.getBoundingClientRect().width ?? 0;
      const paletteNeeded = Math.ceil(paletteLabelW) + 42;
      footerFitsRow = settingsNeeded + paletteNeeded + 6 <= containerWidth;
    };

    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    let cancelled = false;
    void document.fonts?.ready.then(() => {
      if (!cancelled) measure();
    });
    return () => {
      cancelled = true;
      ro.disconnect();
    };
  });
</script>

<svelte:window
  onkeydown={(e) => {
    if (e.key === "Escape" && mobileDrawerOpen) {
      mobileDrawerOpen = false;
    }
  }}
/>

<div class="sidebar-host relative z-30 shrink-0 lg:h-full lg:w-68">
  <!-- Mobile Top Header -->
  <div class="relative z-40 shrink-0 flex items-center justify-between gap-2 border-b bg-card px-3 sm:px-4 pt-[max(0.625rem,env(safe-area-inset-top))] pb-2.5 select-none lg:hidden">
    <div class="flex min-w-0 items-center gap-2">
      <Button
        variant="outline"
        size="icon-sm"
        onclick={() => (mobileDrawerOpen = !mobileDrawerOpen)}
        aria-label={t(store.locale, "sidebar.toggle")}
        aria-expanded={mobileDrawerOpen}
        aria-controls="sidebar-panel"
        class="touch-target relative shrink-0"
      >
        {#if mobileDrawerOpen}
          <X aria-hidden="true" />
        {:else}
          <Menu aria-hidden="true" />
        {/if}
        {#if !mobileDrawerOpen && activeSidebarFilterCount > 0}
          <Badge
            variant="default"
            aria-hidden="true"
            class="pointer-events-none absolute -top-1.5 -right-1.5 h-4 min-w-4 justify-center px-1 font-mono text-[0.625rem] leading-none"
          >
            {activeSidebarFilterCount}
          </Badge>
        {/if}
      </Button>
      <span class="truncate text-sm font-semibold">{t(store.locale, "app.title")}</span>
    </div>
    <div class="flex shrink-0 items-center gap-1.5">
      {#if onOpenCommandPalette}
        <Button
          variant="outline"
          size="icon-sm"
          onclick={onOpenCommandPalette}
          onpointerenter={onPrefetchCommandPalette}
          onfocus={onPrefetchCommandPalette}
          aria-label={t(store.locale, "palette.title")}
          data-tooltip={t(store.locale, "palette.title")}
          data-tooltip-side="bottom"
          class="touch-target-compact"
        >
          <Terminal aria-hidden="true" />
        </Button>
      {/if}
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
  </div>

  {#if mobileDrawerOpen}
    <div
      aria-hidden="true"
      onclick={() => (mobileDrawerOpen = false)}
      class="fixed inset-0 z-40 bg-background/60 backdrop-blur-[1px] lg:hidden"
    >
    </div>
  {/if}

  <!-- Left Persistent Sidebar / Full-Height Slide-In Mobile Drawer -->
  <aside
    id="sidebar-panel"
    data-companion-surface="wall"
    class={[
      "sidebar-shell border-r flex flex-col select-none lg:h-full lg:w-full",
      mobileDrawerOpen
        ? "sidebar-drawer-open fixed inset-y-0 left-0 z-50 flex h-dvh w-[min(20rem,84vw)] bg-card shadow-2xl lg:static lg:z-auto lg:h-full lg:w-full lg:bg-card/60 lg:shadow-none"
        : "hidden lg:flex lg:bg-card/60",
    ].join(" ")}
  >
    <div class="flex shrink-0 items-center justify-between gap-2 border-b pb-2.5 pt-[max(0px,env(safe-area-inset-top))] lg:hidden">
      <span class="truncate text-sm font-semibold">{t(store.locale, "app.title")}</span>
      <Button
        variant="ghost"
        size="icon-sm"
        onclick={() => (mobileDrawerOpen = false)}
        aria-label={t(store.locale, "sidebar.toggle")}
        class="touch-target-compact shrink-0"
      >
        <X aria-hidden="true" />
      </Button>
    </div>

    <div class="hidden lg:flex shrink-0 items-center justify-between gap-2">
      <h1 class="text-sm font-semibold tracking-tight">{t(store.locale, "app.title")}</h1>
    </div>

    <div class="sidebar-sections flex flex-col">
      <!-- Server List -->
      <section class="sidebar-section sidebar-section-servers flex flex-col">
        <h2 class="shrink-0 mb-1.5 px-1 text-[0.6875rem] font-medium text-muted-foreground">
          {t(store.locale, "sidebar.servers")}
        </h2>
        <ul class="sidebar-scroll space-y-1">
          {#if store.paletteQuery.trim().length > 0 || store.activeMode === "filter"}
            {const filterActive = $derived(store.activeMode === "filter")}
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
                  <ul
                    aria-label={t(store.locale, "filterView.matchedServersAria")}
                    class="space-y-1"
                  >
                    {#each store.filterViewServers as srv (srv.id)}
                      {const active = $derived(store.filterViewActiveServer?.id === srv.id)}
                      {const pinned = $derived(store.filterViewPinnedServerId === srv.id)}
                      {
                        const filterMatchCount = $derived(store.filterViewBaseServerMatchCounts[srv.id] ?? 0)
                      }
                      {const hybrid = $derived(isHybridServer(srv))}
                      {const loaders = $derived(getServerLoaders(srv))}
                      {
                        const modCount = $derived(srv.mods.filter((m) => m.kind !== "plugin").length)
                      }
                      {
                        const pluginCount = $derived(srv.mods.filter((m) => m.kind === "plugin").length)
                      }
                      {const total = $derived(Math.max(1, srv.mods.length))}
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
              {
                const active = $derived(store.activeMode === "server" && store.activeServer?.id === srv.id)
              }
              {const hybrid = $derived(isHybridServer(srv))}
              {const loaders = $derived(getServerLoaders(srv))}
              {const modCount = $derived(srv.mods.filter((m) => m.kind !== "plugin").length)}
              {const pluginCount = $derived(srv.mods.filter((m) => m.kind === "plugin").length)}
              {const total = $derived(Math.max(1, srv.mods.length))}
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

      <Separator class="shrink-0" />

      <!-- Side Requirement Multi-Select Checkboxes (Always 4 Rows) -->
      <section class="sidebar-section sidebar-section-side flex flex-col">
        <div class="shrink-0 mb-1.5 flex items-center justify-between px-1">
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
                  <dd class="text-muted-foreground">
                    {t(store.locale, "sidebar.sideHelpUnknown")}
                  </dd>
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
        <div class="sidebar-scroll space-y-0.5">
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
            {const count = $derived(store.sideCounts[side])}
            {const checked = $derived(store.sideFilters.includes(side))}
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
        <Separator class="shrink-0" />
        <!-- Category Multi-Select Pills -->
        <section class="sidebar-section sidebar-section-categories flex flex-col">
          <div class="shrink-0 mb-1.5 flex items-center justify-between px-1">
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
          <div class="sidebar-scroll">
            <div class="flex flex-wrap gap-1.5 py-0.5">
              {#each store.availableCategories as cat (cat.id)}
                {const active = $derived(store.categoryFilters.includes(cat.id))}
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
          </div>
        </section>
      {/if}
    </div>

    <!-- Sidebar Footer Triggers -->
    <div class="sidebar-footer shrink-0 border-t pt-2.5">
      <div
        bind:this={footerEl}
        data-footer-layout={footerFitsRow ? "row" : "stack"}
        class="sidebar-footer-actions"
      >
        {#if onOpenCommandPalette}
          <Button
            variant="outline"
            size="sm"
            onclick={() => {
              mobileDrawerOpen = false;
              onOpenCommandPalette();
            }}
            onpointerenter={onPrefetchCommandPalette}
            onfocus={onPrefetchCommandPalette}
            class="sidebar-footer-btn justify-start gap-1.5 px-2.5 font-normal text-muted-foreground shadow-none hover:text-accent-foreground"
          >
            <Terminal class="size-3.5 shrink-0" aria-hidden="true" />
            <span bind:this={paletteLabelEl} class="whitespace-nowrap">
              {t(store.locale, "palette.title")}
            </span>
            <kbd
              aria-hidden="true"
              class="sidebar-footer-shortcut ml-auto rounded border bg-muted px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-muted-foreground"
            >
              {paletteShortcutLabel(isMac)}
            </kbd>
          </Button>
        {/if}

        <Button
          variant="outline"
          size="sm"
          onclick={() => {
            mobileDrawerOpen = false;
            onOpenSettings();
          }}
          onpointerenter={onPrefetchSettings}
          onfocus={onPrefetchSettings}
          class="sidebar-footer-btn justify-start gap-1.5 px-2.5 font-normal text-muted-foreground shadow-none hover:text-accent-foreground"
        >
          <Settings class="size-3.5 shrink-0" aria-hidden="true" />
          <span bind:this={settingsLabelEl} class="whitespace-nowrap">
            {t(store.locale, "settings.open")}
          </span>
        </Button>
      </div>
    </div>
  </aside>
</div>
