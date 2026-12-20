<script lang="ts">
  import { getServerLoaders, isHybridServer } from "../../../domain/catalog.js";
  import { SIDE_FACET_ORDER, type Locale, type SideTag } from "../../../domain/schema.js";
  import { t, tp, translateSideTag } from "../../../i18n/index.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import { getServerPixelSprite } from "./pixelSprites.js";

  let { store, locale }: { store: CatalogStore; locale: Locale } = $props();

  const sideSwatch: Record<SideTag, string> = {
    server: "#55FF55",
    client: "#FF55FF",
    unknown: "#AAAAAA",
  };

  const hasAnyFilter = $derived(
    store.searchQuery.trim().length > 0 ||
      store.sideFilters.length > 0 ||
      store.categoryFilters.length > 0,
  );
</script>

<aside class="flex w-full min-w-0 max-h-[45dvh] shrink-0 flex-col gap-3 overflow-y-auto pr-1 lg:h-full lg:max-h-none lg:w-[290px] lg:overflow-visible lg:pr-0 xl:w-[320px]">
  <div class="mc-panel-dark px-3.5 py-2.5">
    <h1 class="mc-text-shadow text-[24px] leading-[28px] text-[#FFFF55]">
      {t(locale, "app.title")}
    </h1>
    <div class="mt-1 text-[12px] leading-[16px] text-[#AAAAAA]">
      {t(locale, "pixel.siteSubtitle")}
    </div>
  </div>

  <section class="mc-panel-dark flex min-h-0 flex-1 flex-col p-2.5">
    <div class="mb-2 flex items-center justify-between px-1">
      <h2 class="mc-text-shadow text-[12px] leading-[16px] text-white">
        {t(locale, "sidebar.servers")}
      </h2>
      <span class="text-[12px] leading-[16px] text-[#AAAAAA]">
        {store.servers.length}
      </span>
    </div>

    <ul class="mc-well-scroll min-h-0 flex-1 space-y-1.5 overflow-y-auto border-2 border-[#373737] bg-[#0D0A08] p-1.5">
      {#each store.servers as srv (srv.id)}
        {@const active = store.activeServer?.id === srv.id}
        {@const hybrid = isHybridServer(srv)}
        {@const loaders = getServerLoaders(srv)}
        {@const modCount = srv.mods.filter((m) => m.kind !== "plugin").length}
        {@const pluginCount = srv.mods.filter((m) => m.kind === "plugin").length}
        {@const total = Math.max(1, srv.mods.length)}
        {@const sprite = getServerPixelSprite(srv.id, hybrid)}
        <li>
          <button
            type="button"
            onclick={() => store.selectServer(srv.id)}
            aria-current={active ? "true" : undefined}
            class={[
              "mc-srv-row w-full cursor-pointer p-2 text-left transition-none",
              active ? "mc-srv-active" : "mc-srv-idle",
            ].join(" ")}
          >
            <div class="flex items-start gap-2.5">
              <div class="flex h-[36px] w-[36px] shrink-0 items-center justify-center border-2 border-[#373737] bg-[#1A1613]">
                <svg
                  viewBox="0 0 16 16"
                  width="28"
                  height="28"
                  shape-rendering="crispEdges"
                  aria-hidden="true"
                >
                  {#each sprite as r, i (`${r.x}:${r.y}:${i}`)}
                    <rect x={r.x} y={r.y} width={r.w} height="1" fill={r.fill} />
                  {/each}
                </svg>
              </div>

              <div class="min-w-0 flex-1">
                <div class="flex items-center justify-between gap-2">
                  <span
                    class={[
                      "mc-text-shadow truncate text-[12px] leading-[16px]",
                      active ? "text-[#FFFF55]" : "text-white",
                    ].join(" ")}
                  >
                    {srv.name}
                  </span>

                  <span class="flex shrink-0 items-end gap-[2px]" aria-hidden="true">
                    <span class="h-[4px] w-[2px] bg-[#55FF55]"></span>
                    <span class="h-[6px] w-[2px] bg-[#55FF55]"></span>
                    <span class="h-[8px] w-[2px] bg-[#55FF55]"></span>
                    <span class="h-[10px] w-[2px] bg-[#55FF55]"></span>
                    <span class="h-[12px] w-[2px] bg-[#55FF55]"></span>
                  </span>
                </div>

                <div class="mt-1 flex flex-wrap items-center gap-1.5 text-[12px] leading-[16px]">
                  {#if hybrid}
                    {#each loaders as loader, idx (`${loader.kind}:${loader.name}`)}
                      {#if idx > 0}
                        <span class="text-[#777777]">+</span>
                      {/if}
                      <span
                        class={[
                          "inline-flex items-center gap-1",
                          loader.kind === "plugin" ? "text-[#DF9EFF]" : "text-[#55FFFF]",
                        ].join(" ")}
                      >
                        <LoaderIcon name={loader.name} size="xs" />
                        {loader.name}
                      </span>
                    {/each}
                  {:else}
                    <span class="inline-flex items-center gap-1 text-[#9EF7FF]">
                      <LoaderIcon name={srv.loader} size="xs" />
                      {srv.loader}
                    </span>
                  {/if}
                  <span class="bg-[#252525] px-1 text-[#CCCCCC]">{srv.mcVersion}</span>
                </div>

                <div class="mt-1 flex items-center justify-between gap-2 text-[12px] leading-[16px] text-[#AAAAAA]">
                  {#if hybrid}
                    <span>
                      {tp(locale, "header.modsCount", modCount)} /
                      {tp(locale, "header.pluginsCount", pluginCount)}
                    </span>
                  {:else}
                    <span>{srv.mods.length}</span>
                  {/if}
                  <span class="text-[#FFFFFF]">{srv.mods.length}</span>
                </div>

                {#if hybrid}
                  <div class="mt-1.5 flex h-[4px] w-full bg-[#242424]">
                    <div
                      class="h-full bg-[#35CBD9]"
                      style={`width:${Math.round((modCount / total) * 100)}%`}
                    >
                    </div>
                    <div
                      class="h-full bg-[#A95AE0]"
                      style={`width:${Math.round((pluginCount / total) * 100)}%`}
                    >
                    </div>
                  </div>
                {/if}
              </div>
            </div>
          </button>
        </li>
      {/each}
    </ul>
  </section>

  <section class="mc-gui-panel shrink-0 p-3">
    <div class="mb-2 flex items-center justify-between gap-2">
      <h2 class="text-[12px] leading-[16px] text-[#3F3F3F]">{t(locale, "sidebar.side")}</h2>
      {#if store.sideFilters.length > 0}
        <button
          type="button"
          onclick={() => store.clearSideFilters()}
          class="mc-btn-mini px-2 py-0.5 text-[12px] leading-[14px] text-white"
        >
          {t(locale, "sidebar.clear")}
        </button>
      {/if}
    </div>

    <div class="space-y-1.5">
      <button
        type="button"
        onclick={() => store.clearSideFilters()}
        aria-pressed={store.sideFilters.length === 0}
        class={[
          "flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-[12px] leading-[16px]",
          store.sideFilters.length === 0 ? "mc-toggle-on text-[#FFFF55]" : "mc-toggle-off text-white",
        ].join(" ")}
      >
        <span class="flex items-center gap-2">
          <span class="inline-block h-[8px] w-[8px] border border-black bg-[#FFFFFF]"></span>
          <span class="mc-text-shadow">{t(locale, "sidebar.all")}</span>
        </span>
        <span class="mc-text-shadow">{store.activeServer?.mods.length ?? 0}</span>
      </button>

      {#each SIDE_FACET_ORDER as side (side)}
        {@const count = store.sideCounts[side]}
        {@const active = store.sideFilters.includes(side)}
        <button
          type="button"
          onclick={() => store.toggleSideFilter(side)}
          aria-pressed={active}
          class={[
            "flex w-full cursor-pointer items-center justify-between px-2.5 py-1.5 text-[12px] leading-[16px]",
            active ? "mc-toggle-on text-[#FFFF55]" : "mc-toggle-off text-white",
            count === 0 ? "opacity-55" : "",
          ].join(" ")}
        >
          <span class="flex items-center gap-2">
            <span
              class="inline-block h-[8px] w-[8px] border border-black"
              style={`background:${sideSwatch[side]};`}
            ></span>
            <span class="mc-text-shadow">{translateSideTag(side, locale)}</span>
          </span>
          <span class="mc-text-shadow">{count}</span>
        </button>
      {/each}
    </div>

    {#if hasAnyFilter}
      <button
        type="button"
        onclick={() => store.resetFilters()}
        class="mc-btn-mini mt-2.5 w-full py-1.5 text-[12px] leading-[16px] text-[#FFFF55]"
      >
        {t(locale, "list.resetFilters")}
      </button>
    {/if}
  </section>
</aside>

<style>
.mc-text-shadow {
  text-shadow: 2px 2px 0 #3f3f3f;
}

.mc-panel-dark {
  background: rgba(18, 13, 10, 0.88);
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #4a4039,
    inset -2px -2px 0 #140f0c;
}

.mc-gui-panel {
  background: #c6c6c6;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #ffffff,
    inset -2px -2px 0 #555555;
}

.mc-srv-row {
  border: 2px solid transparent;
}

.mc-srv-idle {
  background: rgba(255, 255, 255, 0.03);
}

.mc-srv-idle:hover,
.mc-srv-idle:focus-visible {
  background: rgba(107, 122, 196, 0.22);
  border-color: #555555;
  outline: none;
}

.mc-srv-active {
  background: #000000;
  border-color: #808080;
}

.mc-toggle-off {
  background: #6f6f6f;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #a8a8a8,
    inset -2px -2px 0 #484848;
}

.mc-toggle-off:hover,
.mc-toggle-off:focus-visible {
  background: #6b7ac4;
  box-shadow:
    inset 2px 2px 0 #9aa9f0,
    inset -2px -2px 0 #424f8f;
  outline: none;
}

.mc-toggle-on {
  background: #3d4d34;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #232d1e,
    inset -2px -2px 0 #6b885c;
}

.mc-toggle-on:hover,
.mc-toggle-on:focus-visible {
  outline: 2px solid #ffff55;
  outline-offset: -4px;
}

.mc-btn-mini {
  cursor: pointer;
  background: #6f6f6f;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #a8a8a8,
    inset -2px -2px 0 #484848;
  text-shadow: 2px 2px 0 #3f3f3f;
}

.mc-btn-mini:hover,
.mc-btn-mini:focus-visible {
  background: #6b7ac4;
  outline: none;
}

.mc-well-scroll::-webkit-scrollbar {
  width: 10px;
}

.mc-well-scroll::-webkit-scrollbar-track {
  background: #000000;
}

.mc-well-scroll::-webkit-scrollbar-thumb {
  background: #8b8b8b;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #c6c6c6,
    inset -2px -2px 0 #555555;
}
</style>
