<script lang="ts">
  import { ArrowUpDown, Check, Search } from "@lucide/svelte";
  import { onMount } from "svelte";
  import { createCatalogStore } from "./state/catalog.svelte.js";
  import ModVirtualList from "./ui/components/ModVirtualList.svelte";
  import ServerHeader from "./ui/components/ServerHeader.svelte";
  import Sidebar from "./ui/components/Sidebar.svelte";
  import { Button } from "./ui/shadcn/button/index.js";
  import { Input } from "./ui/shadcn/input/index.js";
  import { installDelegatedTooltips } from "./ui/shared/tooltip.js";

  const store = createCatalogStore();

  onMount(() => {
    installDelegatedTooltips(document.body);
    const cleanupTheme = store.initTheme();
    void store.load();
    return cleanupTheme;
  });
</script>

{#if store.loading}
  <div class="flex h-dvh items-center justify-center text-xs text-muted-foreground">
    正在加载模组目录...
  </div>
{:else if store.loadError}
  <div class="flex h-dvh items-center justify-center p-6 text-xs text-destructive">
    加载失败：{store.loadError}
  </div>
{:else}
  <div class="h-dvh overflow-hidden flex flex-col lg:flex-row">
    <Sidebar {store} />

    <main class="flex-1 min-w-0 min-h-0 flex flex-col overflow-hidden p-4 lg:p-6 gap-4">
      {#if store.activeServer}
        {@const srv = store.activeServer}

        <ServerHeader
          server={srv}
          filteredCount={store.filteredMods.length}
          onCopyPort={() => void store.copyServerPort()}
          onExport={(fmt) => store.exportFiltered(fmt)}
        />

        <!-- Search + Sort Toolbar -->
        <div class="shrink-0 flex flex-wrap items-center justify-between gap-2.5">
          <div class="relative flex-1 min-w-[220px]">
            <Search
              class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              bind:value={store.searchQuery}
              placeholder="搜索模组中文名、英文名、描述或文件名..."
              class="pl-8"
            />
          </div>

          <div class="flex items-center gap-1.5">
            <span class="text-xs text-muted-foreground">
              显示{store.filteredMods.length}/{srv.mods.length}
            </span>
            <Button
              variant={store.sortBy === "name" ? "secondary" : "outline"}
              size="sm"
              onclick={() => store.toggleSort("name")}
            >
              <ArrowUpDown />
              <span>名称</span>
            </Button>
            <Button
              variant={store.sortBy === "side" ? "secondary" : "outline"}
              size="sm"
              onclick={() => store.toggleSort("side")}
            >
              <ArrowUpDown />
              <span>端侧</span>
            </Button>
          </div>
        </div>

        <ModVirtualList
          mods={store.filteredMods}
          serverId={srv.id}
          onResetFilters={() => store.resetFilters()}
        />
      {/if}
    </main>
  </div>
{/if}

{#if store.toastMessage}
  <div
    class="fixed bottom-4 right-4 z-50 flex items-center gap-1.5 rounded-lg border bg-card px-3 py-2 text-xs font-medium text-foreground shadow-md"
    role="status"
  >
    <Check class="size-3.5 text-emerald-500" />
    <span>{store.toastMessage}</span>
  </div>
{/if}
