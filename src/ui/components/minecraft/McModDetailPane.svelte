<script lang="ts">
  import { Search } from "@lucide/svelte";
  import { tick } from "svelte";
  import type { ModItem, ServerCatalog } from "../../../domain/catalogSchema.js";
  import { normalizeCategoryKey } from "../../../domain/categories.js";
  import {
    getModDisplayNames,
    getServerDisplayName,
    hasModLocalizedZhName,
  } from "../../../domain/localize/catalog.js";
  import { getModSearchFallbacks } from "../../../domain/localize/catalog.js";
  import { formatSyncTime } from "../../../i18n/format.js";
  import { t, translateCategory } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    computeServerPresence,
    formatSingleModMarkdown,
    resolveServerBlockIcon,
  } from "../../views/minecraft/state.js";
  import type { McDetailTab } from "../../views/minecraft/types.js";
  import BilingualText from "../BilingualText.svelte";
  import ModDescription from "../ModDescription.svelte";
  import PlatformIcon from "../PlatformIcon.svelte";
  import McModIcon from "./McModIcon.svelte";
  import McPixelIcon from "./McPixelIcon.svelte";
  import McScrollBox from "./McScrollBox.svelte";
  import McSideBadge from "./McSideBadge.svelte";

  let {
    store,
    activeServer,
    mod,
    activeTab,
    onChangeTab,
    onJumpServer,
    onBackToList,
    modPosition = 0,
    modTotal = 0,
    onStepMod,
  }: {
    store: CatalogStore;
    activeServer: ServerCatalog | null;
    mod: ModItem | null;
    activeTab: McDetailTab;
    onChangeTab: (tab: McDetailTab) => void;
    onJumpServer: (serverId: string) => void;
    onBackToList?: () => void;
    modPosition?: number;
    modTotal?: number;
    onStepMod?: (delta: number) => void;
  } = $props();

  let tabListEl = $state<HTMLDivElement | null>(null);

  const locale = $derived(store.locale);
  const settings = $derived(store.settings);
  const names = $derived(mod ? getModDisplayNames(mod, locale) : null);
  const isPlugin = $derived(mod?.kind === "plugin");
  const missingZh = $derived(
    Boolean(mod) &&
      locale === "zh-CN" &&
      settings.showMissingZhBadge &&
      mod !== null &&
      !hasModLocalizedZhName(mod),
  );

  const platformItems = $derived.by(() => {
    if (!mod) return [];
    const fallbacks = getModSearchFallbacks(mod);
    const all = [
      {
        key: "modrinth" as const,
        label: "Modrinth",
        direct: mod.links.modrinth,
        fallback: fallbacks.modrinth,
      },
      {
        key: "curseforge" as const,
        label: "CurseForge",
        direct: mod.links.curseforge,
        fallback: fallbacks.curseforge,
      },
      {
        key: "mcmod" as const,
        label: t(locale, "platform.mcmod"),
        direct: mod.links.mcmod,
        fallback: fallbacks.mcmod,
      },
    ];
    return all.filter((item) => Boolean(item.direct) || settings.showSearchFallbacks);
  });

  const presence = $derived(
    mod && activeServer ? computeServerPresence(mod, store.servers, activeServer.id) : [],
  );
  const installedCount = $derived(presence.filter((entry) => entry.installed).length);

  const tabs: readonly McDetailTab[] = ["overview", "files", "servers"];

  function handleTabKeydown(event: KeyboardEvent): void {
    const idx = tabs.indexOf(activeTab);
    let next: McDetailTab | null = null;
    if (event.key === "ArrowRight") {
      next = tabs[(idx + 1) % tabs.length];
    } else if (event.key === "ArrowLeft") {
      next = tabs[(idx - 1 + tabs.length) % tabs.length];
    } else if (event.key === "Home") {
      next = tabs[0];
    } else if (event.key === "End") {
      next = tabs[tabs.length - 1];
    }
    if (!next) return;
    event.preventDefault();
    onChangeTab(next);
    void tick().then(() => {
      tabListEl?.querySelector<HTMLButtonElement>(`#mc-tab-${next}`)?.focus();
    });
  }

  async function copyText(
    text: string,
    successKey: "minecraft.filenameCopied" | "minecraft.markdownCopied",
  ): Promise<void> {
    try {
      await navigator.clipboard.writeText(text);
      store.showToast(t(locale, successKey));
    } catch {
      store.showToast(t(locale, "toast.clipboardUnavailable"), "error");
    }
  }
</script>

{#snippet platformLinksBar()}
  {#each platformItems as item (item.key)}
    {@const isDirect = Boolean(item.direct)}
    {@const href = item.direct ?? item.fallback}
    {@const tip = isDirect
    ? t(locale, "platform.openTooltip", { platform: item.label })
    : t(locale, "platform.searchTooltip", { platform: item.label })}
    <a
      {href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={tip}
      data-tooltip={tip}
      data-tooltip-side="bottom"
      class={[
        "mc-btn mc-platform-btn",
        isDirect ? `mc-btn-platform-${item.key}` : "mc-btn-dark mc-btn-fallback",
      ].join(" ")}
    >
      <PlatformIcon platform={item.key} size="xs" />
      <span>{item.label}</span>
      {#if !isDirect}
        <span class="mc-platform-fallback-mark" aria-hidden="true">
          <Search class="mc-platform-fallback-icon" />
        </span>
      {/if}
    </a>
  {/each}
{/snippet}

<main class="mc-right-detail mc-dirt-mid">
  {#if mod && names && activeServer}
    {#if onBackToList}
      <div class="mc-detail-back-bar">
        <button type="button" class="mc-btn mc-btn-sm" onclick={onBackToList}>
          ← {t(locale, "minecraft.backToList")}
        </button>
        {#if modTotal > 0}
          <div class="mc-detail-stepper">
            <span class="mc-detail-stepper-count tabular-nums">{modPosition} / {modTotal}</span>
            <button
              type="button"
              class="mc-btn mc-btn-icon mc-btn-dark"
              disabled={modTotal <= 1}
              aria-label={t(locale, "minecraft.prevMod")}
              onclick={() => onStepMod?.(-1)}
            >
              ◀
            </button>
            <button
              type="button"
              class="mc-btn mc-btn-icon mc-btn-dark"
              disabled={modTotal <= 1}
              aria-label={t(locale, "minecraft.nextMod")}
              onclick={() => onStepMod?.(1)}
            >
              ▶
            </button>
          </div>
        {/if}
      </div>
    {/if}
    <div data-companion-surface="ledge" class="mc-detail-head">
      {#if settings.showModIcons}
        <McModIcon
          iconUrl={mod.iconUrl}
          name={names.primary}
          seed={mod.modId || mod.id}
          size={54}
        />
      {/if}
      <div class="mc-detail-head-body">
        <div class="mc-detail-title-row">
          <h2 class="mc-shadow mc-detail-title">
            <BilingualText text={names.primary} {locale} mode="heading" />
          </h2>
          {#if !isPlugin && settings.showSideBadges}
            <McSideBadge
              side={mod.side}
              activeSides={store.sideFilters}
              {locale}
              onToggleSide={(side) => store.toggleSideFilter(side)}
            />
          {/if}
          {#if missingZh}
            <span class="mc-badge mc-badge-unknown mc-detail-badge">
              {t(locale, "mod.missingZhBadge")}
            </span>
          {/if}
        </div>
        {#if (settings.showSecondaryName && names.secondary) || settings.showVersion}
          <div class="mc-detail-sub">
            {#if settings.showSecondaryName && names.secondary}
              <span>{names.secondary}</span>
            {/if}
            {#if settings.showSecondaryName && names.secondary && settings.showVersion}
              <span> · </span>
            {/if}
            {#if settings.showVersion}
              <span class="mc-detail-ver">v{mod.version}</span>
            {/if}
          </div>
        {/if}
      </div>
    </div>

    {#if settings.platformLinksVisibility !== "hidden" && platformItems.length > 0}
      <div class="mc-action-3col mc-action-top">
        {@render platformLinksBar()}
      </div>
    {/if}

    <div class="mc-tabs-wrap">
      <div bind:this={tabListEl} class="mc-tab-bar" role="tablist" aria-label={names.primary}>
        <button
          type="button"
          role="tab"
          id="mc-tab-overview"
          aria-selected={activeTab === "overview"}
          aria-controls="mc-tabpanel-overview"
          tabindex={activeTab === "overview" ? 0 : -1}
          class={["mc-tab-btn", activeTab === "overview" ? "mc-tab-active" : ""].join(" ")}
          onclick={() => {
            onChangeTab("overview");
          }}
          onkeydown={handleTabKeydown}
        >
          {t(locale, "minecraft.tabOverview")}
        </button>
        <button
          type="button"
          role="tab"
          id="mc-tab-files"
          aria-selected={activeTab === "files"}
          aria-controls="mc-tabpanel-files"
          tabindex={activeTab === "files" ? 0 : -1}
          class={["mc-tab-btn", activeTab === "files" ? "mc-tab-active" : ""].join(" ")}
          onclick={() => {
            onChangeTab("files");
          }}
          onkeydown={handleTabKeydown}
        >
          {t(locale, "minecraft.tabFiles")}
        </button>
        <button
          type="button"
          role="tab"
          id="mc-tab-servers"
          aria-selected={activeTab === "servers"}
          aria-controls="mc-tabpanel-servers"
          tabindex={activeTab === "servers" ? 0 : -1}
          class={["mc-tab-btn", activeTab === "servers" ? "mc-tab-active" : ""].join(" ")}
          onclick={() => {
            onChangeTab("servers");
          }}
          onkeydown={handleTabKeydown}
        >
          {
            t(locale, "minecraft.tabServers", {
              installed: installedCount,
              total: store.servers.length,
            })
          }
        </button>
      </div>

      <McScrollBox
        role="tabpanel"
        id={`mc-tabpanel-${activeTab}`}
        ariaLabelledby={`mc-tab-${activeTab}`}
        companionSurface="ledge"
        companionScroll
        class="mc-tab-body mc-dirt-recessed"
        viewportClass="mc-tab-body-inner"
      >
        {#if activeTab === "overview"}
          {#if settings.platformLinksVisibility !== "hidden" && platformItems.length > 0}
            <div class="mc-action-overview">
              {@render platformLinksBar()}
            </div>
          {/if}
          {#if settings.descriptionLines !== "hidden"}
            <div data-companion-surface="ledge" class="mc-overview-desc">
              <ModDescription
                {mod}
                {locale}
                mode={settings.translatedDesc}
                lines={settings.descriptionLines === "1-line" ? 1 : undefined}
                fallback={t(locale, "table.noDescription")}
              />
            </div>
          {/if}
          {#if settings.showCategories && mod.categories.length > 0}
            <div data-companion-surface="ledge" class="mc-overview-cats">
              {#each mod.categories as rawCat (rawCat)}
                {@const catId = normalizeCategoryKey(rawCat)}
                {@const active = store.categoryFilters.includes(catId)}
                <button
                  type="button"
                  data-companion-target="badge"
                  aria-pressed={active}
                  class={["mc-cat-chip", active ? "mc-chip-active" : ""].join(" ")}
                  onclick={() => {
                    store.toggleCategoryFilter(catId);
                  }}
                >
                  # {translateCategory(rawCat, locale)}
                </button>
              {/each}
            </div>
          {/if}
          {#if settings.showFilenames}
            <code data-companion-surface="ledge" class="mc-overview-filename font-mono-multiline">{
              mod.filename
            }</code>
          {/if}
        {:else if activeTab === "files"}
          <dl class="mc-spec-list">
            <div data-companion-surface="row" class="mc-spec-row">
              <dt class="mc-spec-key">{t(locale, "minecraft.fieldFilename")}</dt>
              <dd class="mc-spec-val font-mono-multiline mc-spec-file">{mod.filename}</dd>
            </div>
            <div data-companion-surface="row" class="mc-spec-row">
              <dt class="mc-spec-key">{t(locale, "minecraft.fieldVersion")}</dt>
              <dd class="mc-spec-val mc-spec-ver">{mod.version}</dd>
            </div>
            <div data-companion-surface="row" class="mc-spec-row">
              <dt class="mc-spec-key">{t(locale, "minecraft.fieldSide")}</dt>
              <dd class="mc-spec-val">
                {#if isPlugin}
                  <span class="mc-spec-note">{t(locale, "list.serverOnlyNote")}</span>
                {:else}
                  <McSideBadge
                    side={mod.side}
                    activeSides={store.sideFilters}
                    {locale}
                    onToggleSide={(side) => store.toggleSideFilter(side)}
                  />
                {/if}
              </dd>
            </div>
            <div data-companion-surface="row" class="mc-spec-row">
              <dt class="mc-spec-key">{t(locale, "minecraft.fieldLoader")}</dt>
              <dd class="mc-spec-val">{mod.loader ?? activeServer.loader}</dd>
            </div>
            <div data-companion-surface="row" class="mc-spec-row">
              <dt class="mc-spec-key">{t(locale, "minecraft.fieldSynced")}</dt>
              <dd class="mc-spec-val">
                <time datetime={activeServer.lastSyncedAt}>
                  {formatSyncTime(activeServer.lastSyncedAt, locale)}
                </time>
              </dd>
            </div>
          </dl>
          <div class="mc-spec-actions">
            <button
              type="button"
              data-companion-surface="ledge"
              class="mc-btn mc-btn-sm"
              onclick={() => void copyText(mod.filename, "minecraft.filenameCopied")}
            >
              {t(locale, "minecraft.copyFilename")}
            </button>
            <button
              type="button"
              data-companion-surface="ledge"
              class="mc-btn mc-btn-sm"
              onclick={() =>
              void copyText(formatSingleModMarkdown(mod, locale), "minecraft.markdownCopied")}
            >
              {t(locale, "minecraft.copyMarkdown")}
            </button>
          </div>
        {:else}
          <ul class="mc-srv-presence-list">
            {#each presence as entry (entry.server.id)}
              <li data-companion-surface="row" class="mc-srv-presence-row">
                <div class="mc-srv-presence-main">
                  <McPixelIcon kind={resolveServerBlockIcon(entry.server)} size={24} />
                  <div class="mc-srv-presence-text">
                    <div
                      class={[
                        "mc-srv-presence-name",
                        entry.installed ? "" : "mc-srv-presence-missing",
                      ].join(" ")}
                    >
                      {getServerDisplayName(entry.server, locale)}
                      {#if entry.isCurrent}
                        <span class="mc-srv-current-tag">
                          {t(locale, "minecraft.currentServerTag")}
                        </span>
                      {/if}
                    </div>
                    <div class="mc-srv-presence-meta">
                      {entry.server.loader} · MC {entry.server.mcVersion}
                      {#if entry.installedMod}
                        <span> · </span>
                        <span class="mc-detail-ver">v{entry.installedMod.version}</span>
                      {/if}
                    </div>
                  </div>
                </div>
                {#if entry.installed}
                  {#if entry.isCurrent}
                    <span data-companion-target="badge" class="mc-badge mc-badge-installed">
                      {t(locale, "minecraft.installed")}
                    </span>
                  {:else}
                    <button
                      type="button"
                      class="mc-btn mc-btn-xs"
                      onclick={() => {
                        onJumpServer(entry.server.id);
                      }}
                    >
                      {t(locale, "minecraft.switchToServer")}
                    </button>
                  {/if}
                {:else}
                  <span class="mc-srv-not-installed">
                    {t(locale, "minecraft.notInstalled")}
                  </span>
                {/if}
              </li>
            {/each}
          </ul>
        {/if}
      </McScrollBox>
    </div>
  {:else}
    <div class="mc-no-selection">
      {t(locale, "minecraft.noSelection")}
    </div>
  {/if}
</main>
