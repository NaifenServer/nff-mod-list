<script lang="ts">
  import { Menu, Settings, Terminal, X } from "@lucide/svelte";
  import { getServerLoaders, isHybridServer } from "../../domain/catalog.js";
  import { SIDE_FACET_ORDER } from "../../domain/schema.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { Button } from "../shadcn/button/index.js";
  import { Checkbox } from "../shadcn/checkbox/index.js";
  import { Separator } from "../shadcn/separator/index.js";
  import { getCopy } from "../shared/i18n.js";

  let {
    store,
    onOpenSettings,
    onOpenCommandPalette,
  }: {
    store: CatalogStore;
    onOpenSettings: () => void;
    onOpenCommandPalette?: () => void;
  } = $props();

  let mobileDrawerOpen = $state(false);
  const t = $derived(getCopy(store.language));
  const isMac =
    typeof navigator !== "undefined" &&
    /mac|iphone|ipad|ipod/i.test(navigator.platform || navigator.userAgent);
</script>

<!-- Mobile Top Header -->
<div class="shrink-0 flex items-center justify-between border-b bg-card px-4 py-3 lg:hidden">
  <div class="flex items-center gap-2">
    <Button
      variant="outline"
      size="icon-sm"
      onclick={() => (mobileDrawerOpen = !mobileDrawerOpen)}
      aria-label={t.toggleSidebar}
    >
      {#if mobileDrawerOpen}
        <X />
      {:else}
        <Menu />
      {/if}
    </Button>
    <span class="text-sm font-semibold">{t.siteTitle}</span>
  </div>
  <Button
    variant="outline"
    size="icon-sm"
    onclick={onOpenSettings}
    aria-label={t.settings}
    data-tooltip={t.settings}
    data-tooltip-side="bottom"
  >
    <Settings />
  </Button>
</div>

<!-- Left Persistent Sidebar -->
<aside
  class={[
    "w-full lg:w-68 lg:shrink-0 lg:h-full lg:overflow-y-auto border-b lg:border-b-0 lg:border-r bg-card/60 flex flex-col justify-between p-4 gap-5",
    mobileDrawerOpen ? "max-h-[55vh] overflow-y-auto" : "hidden lg:flex",
  ].join(" ")}
>
  <div class="space-y-5">
    <div class="hidden lg:flex items-center justify-between gap-2">
      <h1 class="text-sm font-semibold tracking-tight">{t.siteTitle}</h1>
    </div>

    <!-- Server List -->
    <section class="space-y-1.5">
      <h2 class="px-1 text-[11px] font-medium text-muted-foreground">{t.serverList}</h2>
      <div class="space-y-1">
        {#each store.servers as srv (srv.id)}
          {@const active = store.activeServer?.id === srv.id}
          {@const hybrid = isHybridServer(srv)}
          {@const loaders = getServerLoaders(srv)}
          {@const modCount = srv.mods.filter((m) => m.kind !== "plugin").length}
          {@const pluginCount = srv.mods.filter((m) => m.kind === "plugin").length}
          {@const total = Math.max(1, srv.mods.length)}
          <button
            type="button"
            onclick={() => {
              store.selectServer(srv.id);
              mobileDrawerOpen = false;
            }}
            class={[
              "group w-full rounded-lg border px-3 py-2 text-left transition-colors cursor-pointer",
              active
                ? "border-primary/40 bg-accent text-accent-foreground shadow-xs"
                : "border-transparent hover:bg-muted/60",
            ].join(" ")}
          >
            <div class="flex items-center justify-between gap-2">
              <span class="truncate text-xs font-medium">{srv.name}</span>
              <span class="font-mono text-[11px] text-muted-foreground">{srv.mods.length}</span>
            </div>
            <div class="mt-0.5 flex flex-wrap items-center gap-1 text-[11px] text-muted-foreground">
              {#if hybrid}
                {#each loaders as loader, idx (`${loader.kind}:${loader.name}`)}
                  {#if idx > 0}
                    <span class="text-muted-foreground">+</span>
                  {/if}
                  <span
                    class={[
                      "transition-colors duration-200",
                      loader.kind === "plugin"
                        ? active
                          ? "font-medium text-violet-600 dark:text-violet-400"
                          : "text-muted-foreground group-hover:text-violet-600 dark:group-hover:text-violet-400 group-focus-visible:text-violet-600 dark:group-focus-visible:text-violet-400"
                        : active
                          ? "font-medium text-sky-600 dark:text-sky-400"
                          : "text-muted-foreground group-hover:text-sky-600 dark:group-hover:text-sky-400 group-focus-visible:text-sky-600 dark:group-focus-visible:text-sky-400",
                    ].join(" ")}
                  >
                    {loader.name}
                  </span>
                {/each}
              {:else}
                <span>{srv.loader}</span>
              {/if}
              <span>·</span>
              <span class="font-mono">{srv.mcVersion}</span>
            </div>
            {#if hybrid}
              <div
                class={[
                  "grid transition-[grid-template-rows,opacity,margin] duration-200 ease-out",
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
        {/each}
      </div>
    </section>

    <Separator />

    <!-- Side Requirement Multi-Select Checkboxes (Always 4 Rows) -->
    <section class="space-y-1.5">
      <div class="flex items-center justify-between px-1">
        <h2 class="text-[11px] font-medium text-muted-foreground">{t.sideTitle}</h2>
        {#if store.sideFilters.length > 0}
          <button
            type="button"
            onclick={() => store.clearSideFilters()}
            class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
          >
            {t.clear}
          </button>
        {/if}
      </div>
      <div class="space-y-0.5">
        <label
          class={[
            "flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors cursor-pointer select-none",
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
            <span>{t.all}</span>
          </span>
          <span class="font-mono text-[11px] text-muted-foreground">
            {store.activeServer?.mods.length ?? 0}
          </span>
        </label>

        {#each SIDE_FACET_ORDER as side (side)}
          {@const count = store.sideCounts[side]}
          {@const checked = store.sideFilters.includes(side)}
          <label
            class={[
              "flex items-center justify-between rounded-md px-2 py-1.5 text-xs transition-colors cursor-pointer select-none",
              checked
                ? "bg-secondary/70 font-medium text-secondary-foreground"
                : "text-foreground/85 hover:bg-muted/60",
              count === 0 ? "opacity-45" : "",
            ].join(" ")}
          >
            <span class="flex items-center gap-2">
              <Checkbox {checked} onCheckedChange={() => store.toggleSideFilter(side)} />
              <span>{t.sideTagLabels[side]}</span>
            </span>
            <span class="font-mono text-[11px] text-muted-foreground">{count}</span>
          </label>
        {/each}
      </div>
    </section>

    {#if store.availableCategories.length > 0}
      <Separator />
      <!-- Category Multi-Select Pills -->
      <section class="space-y-1.5">
        <div class="flex items-center justify-between px-1">
          <h2 class="text-[11px] font-medium text-muted-foreground">
            {store.isActiveHybrid ? t.categories : t.modCategories}
          </h2>
          {#if store.categoryFilters.length > 0}
            <button
              type="button"
              onclick={() => store.clearCategoryFilters()}
              class="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
            >
              {t.clear}
            </button>
          {/if}
        </div>
        <div class="flex flex-wrap gap-1.5">
          {#each store.availableCategories as cat (cat.name)}
            {@const active = store.categoryFilters.includes(cat.name)}
            <button
              type="button"
              onclick={() => store.toggleCategoryFilter(cat.name)}
              aria-pressed={active}
              class={[
                "inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] transition-colors cursor-pointer",
                active
                  ? "border-primary bg-primary text-primary-foreground"
                  : "bg-background text-muted-foreground hover:text-foreground",
              ].join(" ")}
            >
              <span>{cat.name}</span>
              <span class="font-mono text-[10px] opacity-70">{cat.count}</span>
            </button>
          {/each}
        </div>
      </section>
    {/if}
  </div>

  <!-- Webpage Footer Triggers -->
  <div class="shrink-0 space-y-1.5 border-t pt-3">
    {#if onOpenCommandPalette}
      <button
        type="button"
        onclick={onOpenCommandPalette}
        class="flex w-full items-center justify-between rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      >
        <span class="flex items-center gap-1.5">
          <Terminal class="size-3.5" />
          <span>{t.commandPalette}</span>
        </span>
        <span class="flex shrink-0 items-center gap-1">
          <kbd
            class="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
          >
            {isMac ? "⌘K" : "Ctrl K"}
          </kbd>
          <kbd
            class="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
          >
            /
          </kbd>
        </span>
      </button>
    {/if}

    <button
      type="button"
      onclick={onOpenSettings}
      class="flex w-full items-center justify-between rounded-md border bg-background px-2.5 py-1.5 text-xs text-muted-foreground transition-colors hover:bg-accent hover:text-accent-foreground cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
    >
      <span class="flex items-center gap-1.5">
        <Settings class="size-3.5" />
        <span>{t.settings}</span>
      </span>
      <span
        class="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
      >
        {t.themeShort[store.theme]}
      </span>
    </button>
  </div>
</aside>
