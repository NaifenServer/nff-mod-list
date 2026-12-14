<script lang="ts">
  import {
    ArrowUpDown,
    Check,
    Copy,
    Download,
    ExternalLink,
    FileText,
    Filter,
    Monitor,
    Moon,
    RotateCcw,
    Search,
    Server,
    Settings,
    Sun,
  } from "@lucide/svelte";
  import { Command, Dialog } from "bits-ui";
  import { tick } from "svelte";
  import { getBestModLink } from "../../domain/catalog.js";
  import { type ModItem, SIDE_FACET_ORDER } from "../../domain/schema.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { getCopy } from "../shared/i18n.js";

  let {
    open = $bindable(false),
    store,
    onOpenSettings,
  }: {
    open: boolean;
    store: CatalogStore;
    onOpenSettings: () => void;
  } = $props();

  let searchValue = $state("");
  let commandInputEl = $state<HTMLInputElement | null>(null);

  const t = $derived(getCopy(store.language));
  const isEn = $derived(store.language === "en");

  $effect(() => {
    if (open) {
      searchValue = "";
      void tick().then(() => {
        commandInputEl?.focus();
      });
    }
  });

  function closeAnd(fn: () => void): void {
    fn();
    open = false;
  }

  function openModBestLink(mod: ModItem): void {
    const best = getBestModLink(mod);
    window.open(best.url, "_blank", "noopener,noreferrer");
    open = false;
  }
</script>

<Dialog.Root bind:open>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
    <Dialog.Content
      class="fixed left-1/2 top-[12vh] z-50 w-[min(640px,92vw)] -translate-x-1/2 overflow-hidden rounded-xl border bg-popover text-popover-foreground shadow-lg focus:outline-none"
    >
      <Dialog.Title class="sr-only">{t.commandPalette}</Dialog.Title>
      <Dialog.Description class="sr-only">
        {
          isEn
          ? "Switch servers, toggle side or category filters, run quick actions, or open mod links."
          : "快速切换服务器、应用端侧或分类筛选、执行快捷操作或跳转模组外链。"
        }
      </Dialog.Description>

      <Command.Root label={t.commandPalette} loop={true} class="flex flex-col">
        <div class="flex items-center gap-2.5 border-b px-3.5 py-2.5">
          <Search class="size-4 shrink-0 text-muted-foreground" />
          <Command.Input
            bind:ref={commandInputEl}
            bind:value={searchValue}
            placeholder={isEn
            ? "Search commands, servers, filters, or mods (Enter opens best link)..."
            : "搜索命令、服务器、筛选条件或模组（回车打开最佳外链）..."}
            class="flex-1 bg-transparent text-sm text-foreground placeholder:text-muted-foreground focus:outline-none"
          />
          <kbd
            class="rounded border bg-muted px-1.5 py-0.5 font-mono text-[10px] text-muted-foreground"
          >
            Esc
          </kbd>
        </div>

        <Command.List class="max-h-[420px] overflow-y-auto p-1.5">
          <Command.Empty class="py-10 text-center text-xs text-muted-foreground">
            {
              isEn ? "No matching commands, servers, or mods." : "没有匹配的命令、服务器或模组。"
            }
          </Command.Empty>

          <!-- Servers -->
          <Command.Group value="servers">
            <Command.GroupHeading
              class="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground"
            >
              {isEn ? "Switch Server" : "切换服务器"}
            </Command.GroupHeading>
            <Command.GroupItems class="space-y-0.5">
              {#each store.servers as srv (srv.id)}
                {@const active = store.activeServer?.id === srv.id}
                <Command.Item
                  value={`server:${srv.id}:${srv.name}`}
                  keywords={[srv.name, srv.id, srv.loader, srv.mcVersion]}
                  onSelect={() => closeAnd(() => store.selectServer(srv.id))}
                  class="flex items-center justify-between gap-3 rounded-md px-2.5 py-2 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                >
                  <div class="flex min-w-0 items-center gap-2">
                    <Server class="size-3.5 shrink-0" />
                    <span class="truncate font-medium text-foreground">{srv.name}</span>
                    <span class="truncate text-[11px] text-muted-foreground">
                      {srv.loader} / MC {srv.mcVersion}
                    </span>
                  </div>
                  <div class="flex shrink-0 items-center gap-2">
                    <span class="font-mono text-[11px]">{srv.mods.length}</span>
                    {#if active}
                      <Check class="size-3.5 text-primary" />
                    {/if}
                  </div>
                </Command.Item>
              {/each}
            </Command.GroupItems>
          </Command.Group>

          <Command.Separator class="my-1.5 h-px bg-border" />

          <!-- Side Filters -->
          <Command.Group value="sides">
            <Command.GroupHeading
              class="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground"
            >
              {isEn ? "Side Filters" : "端侧筛选"}
            </Command.GroupHeading>
            <Command.GroupItems class="space-y-0.5">
              {#each SIDE_FACET_ORDER as side (side)}
                {@const active = store.sideFilters.includes(side)}
                {@const label = t.sideTagLabels[side]}
                <Command.Item
                  value={`side:${side}:${label}`}
                  keywords={["side", "端侧", label, side]}
                  onSelect={() => closeAnd(() => store.toggleSideFilter(side))}
                  class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                >
                  <span class="flex items-center gap-2">
                    <Filter class="size-3.5 shrink-0" />
                    <span class="text-foreground">{label}</span>
                  </span>
                  <span class="flex items-center gap-2">
                    <span class="font-mono text-[11px]">{store.sideCounts[side]}</span>
                    {#if active}
                      <Check class="size-3.5 text-primary" />
                    {/if}
                  </span>
                </Command.Item>
              {/each}

              {#if store.sideFilters.length > 0}
                <Command.Item
                  value="side:clear"
                  keywords={["clear side", "清除端侧", "all"]}
                  onSelect={() => closeAnd(() => store.clearSideFilters())}
                  class="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                >
                  <RotateCcw class="size-3.5 shrink-0" />
                  <span>{isEn ? "Clear side filters" : "清除端侧筛选"}</span>
                </Command.Item>
              {/if}
            </Command.GroupItems>
          </Command.Group>

          {#if store.availableCategories.length > 0}
            <Command.Separator class="my-1.5 h-px bg-border" />

            <!-- Category Filters -->
            <Command.Group value="categories">
              <Command.GroupHeading
                class="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground"
              >
                {isEn ? "Category Filters" : "分类筛选"}
              </Command.GroupHeading>
              <Command.GroupItems class="space-y-0.5">
                {#each store.availableCategories as cat (cat.name)}
                  {@const active = store.categoryFilters.includes(cat.name)}
                  <Command.Item
                    value={`cat:${cat.name}`}
                    keywords={["category", "分类", cat.name]}
                    onSelect={() => closeAnd(() => store.toggleCategoryFilter(cat.name))}
                    class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                  >
                    <span class="flex items-center gap-2">
                      <Filter class="size-3.5 shrink-0" />
                      <span class="text-foreground">{cat.name}</span>
                    </span>
                    <span class="flex items-center gap-2">
                      <span class="font-mono text-[11px]">{cat.count}</span>
                      {#if active}
                        <Check class="size-3.5 text-primary" />
                      {/if}
                    </span>
                  </Command.Item>
                {/each}

                {#if store.categoryFilters.length > 0}
                  <Command.Item
                    value="cat:clear"
                    keywords={["clear category", "清除分类"]}
                    onSelect={() => closeAnd(() => store.clearCategoryFilters())}
                    class="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                  >
                    <RotateCcw class="size-3.5 shrink-0" />
                    <span>{isEn ? "Clear category filters" : "清除分类筛选"}</span>
                  </Command.Item>
                {/if}
              </Command.GroupItems>
            </Command.Group>
          {/if}

          <Command.Separator class="my-1.5 h-px bg-border" />

          <!-- Quick Actions -->
          <Command.Group value="actions">
            <Command.GroupHeading
              class="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground"
            >
              {isEn ? "Quick Actions" : "快捷操作"}
            </Command.GroupHeading>
            <Command.GroupItems class="space-y-0.5">
              <Command.Item
                value="action:sort-name"
                keywords={["sort", "name", "排序", "名称"]}
                onSelect={() => closeAnd(() => store.toggleSort("name"))}
                class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
              >
                <span class="flex items-center gap-2">
                  <ArrowUpDown class="size-3.5 shrink-0" />
                  <span class="text-foreground">
                    {isEn ? "Sort by Name" : "切换按名称排序"}
                  </span>
                </span>
                {#if store.sortBy === "name"}
                  <span class="font-mono text-[11px]">{store.sortDir}</span>
                {/if}
              </Command.Item>

              <Command.Item
                value="action:sort-side"
                keywords={["sort", "side", "排序", "端侧"]}
                onSelect={() => closeAnd(() => store.toggleSort("side"))}
                class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
              >
                <span class="flex items-center gap-2">
                  <ArrowUpDown class="size-3.5 shrink-0" />
                  <span class="text-foreground">
                    {isEn ? "Sort by Side" : "切换按端侧排序"}
                  </span>
                </span>
                {#if store.sortBy === "side"}
                  <span class="font-mono text-[11px]">{store.sortDir}</span>
                {/if}
              </Command.Item>

              <Command.Item
                value="action:reset-filters"
                keywords={["reset", "clear", "重置", "清空筛选"]}
                onSelect={() => closeAnd(() => store.resetFilters())}
                class="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
              >
                <RotateCcw class="size-3.5 shrink-0" />
                <span class="text-foreground">{t.resetFilters}</span>
              </Command.Item>

              {#if store.activeServer?.port != null}
                <Command.Item
                  value={`action:copy-port:${store.activeServer.port}`}
                  keywords={["copy port", "port", "复制端口", String(store.activeServer.port)]}
                  onSelect={() => closeAnd(() => void store.copyServerPort())}
                  class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                >
                  <span class="flex items-center gap-2">
                    <Copy class="size-3.5 shrink-0" />
                    <span class="text-foreground">{t.copyPortTip}</span>
                  </span>
                  <span class="font-mono text-[11px]">{store.activeServer.port}</span>
                </Command.Item>
              {/if}

              <Command.Item
                value="action:export-txt"
                keywords={["export", "txt", "导出", "文本"]}
                disabled={store.filteredMods.length === 0}
                onSelect={() => closeAnd(() => store.exportFiltered("text"))}
                class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:opacity-40 cursor-pointer"
              >
                <span class="flex items-center gap-2">
                  <Download class="size-3.5 shrink-0" />
                  <span class="text-foreground">{t.exportTextTip}</span>
                </span>
                <span class="font-mono text-[11px]">{store.filteredMods.length}</span>
              </Command.Item>

              <Command.Item
                value="action:export-markdown"
                keywords={["export", "markdown", "md", "导出"]}
                disabled={store.filteredMods.length === 0}
                onSelect={() => closeAnd(() => store.exportFiltered("markdown"))}
                class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground data-[disabled]:opacity-40 cursor-pointer"
              >
                <span class="flex items-center gap-2">
                  <FileText class="size-3.5 shrink-0" />
                  <span class="text-foreground">{t.exportMarkdownTip}</span>
                </span>
                <span class="font-mono text-[11px]">{store.filteredMods.length}</span>
              </Command.Item>

              <Command.Item
                value="action:open-settings"
                keywords={["settings", "preferences", "layout", "language", "设置", "网页设置", "布局", "语言"]}
                onSelect={() => closeAnd(onOpenSettings)}
                class="flex items-center gap-2 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
              >
                <Settings class="size-3.5 shrink-0" />
                <span class="text-foreground">{t.settings}</span>
              </Command.Item>

              <Command.Item
                value="action:cycle-theme"
                keywords={["theme", "dark", "light", "主题", "深色", "浅色"]}
                onSelect={() => closeAnd(() => store.cycleTheme())}
                class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
              >
                <span class="flex items-center gap-2">
                  {#if store.theme === "light"}
                    <Sun class="size-3.5 shrink-0" />
                  {:else if store.theme === "dark"}
                    <Moon class="size-3.5 shrink-0" />
                  {:else}
                    <Monitor class="size-3.5 shrink-0" />
                  {/if}
                  <span class="text-foreground">
                    {isEn ? "Cycle Appearance Theme" : "切换外观主题"}
                  </span>
                </span>
                <span class="text-[11px]">{t.themeLabels[store.theme]}</span>
              </Command.Item>
            </Command.GroupItems>
          </Command.Group>

          {#if store.activeServer && store.activeServer.mods.length > 0}
            <Command.Separator class="my-1.5 h-px bg-border" />

            <!-- Mods in Active Server -->
            <Command.Group value="mods">
              <Command.GroupHeading
                class="px-2.5 py-1.5 text-[11px] font-medium text-muted-foreground"
              >
                {
                  isEn
                  ? `${store.activeServer.name} Mods (Enter opens link)`
                  : `${store.activeServer.name} 模组（回车打开最佳外链）`
                }
              </Command.GroupHeading>
              <Command.GroupItems class="space-y-0.5">
                {#each store.activeServer.mods as mod (mod.id)}
                  {@const best = getBestModLink(mod)}
                  <Command.Item
                    value={`mod:${mod.id}:${mod.nameZh ?? mod.nameEn}:${mod.nameEn}`}
                    keywords={[
                      mod.nameZh ?? "",
                      mod.nameEn,
                      mod.modId,
                      mod.filename,
                      ...mod.categories,
                    ]}
                    onSelect={() => openModBestLink(mod)}
                    class="flex items-center justify-between gap-3 rounded-md px-2.5 py-1.5 text-xs text-muted-foreground data-[selected]:bg-accent data-[selected]:text-accent-foreground cursor-pointer"
                  >
                    <div class="flex min-w-0 items-center gap-2">
                      <span class="truncate font-medium text-foreground">
                        {mod.nameZh ?? mod.nameEn}
                      </span>
                      {#if mod.nameZh}
                        <span class="truncate text-[11px] text-muted-foreground">
                          {mod.nameEn}
                        </span>
                      {/if}
                      <span class="shrink-0 font-mono text-[10.5px]">v{mod.version}</span>
                    </div>
                    <span class="inline-flex shrink-0 items-center gap-1 text-[11px]">
                      <span>{best.label}</span>
                      <ExternalLink class="size-3 opacity-75" />
                    </span>
                  </Command.Item>
                {/each}
              </Command.GroupItems>
            </Command.Group>
          {/if}
        </Command.List>
      </Command.Root>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
