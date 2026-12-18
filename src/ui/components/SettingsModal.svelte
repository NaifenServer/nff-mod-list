<script lang="ts">
  import {
    Check,
    Keyboard,
    Languages,
    ListFilter,
    Maximize2,
    Monitor,
    Moon,
    Palette,
    RotateCcw,
    Search,
    Settings,
    Sun,
    X,
  } from "@lucide/svelte";
  import { onDestroy, tick } from "svelte";
  import {
    SUPPORTED_LOCALES,
    type DescriptionLines,
    type ListDensity,
    type Locale,
    type MotionMode,
    type PlatformLinksVisibility,
    type ThemeMode,
  } from "../../domain/schema.js";
  import { t, translateTheme, type MessageKey } from "../../i18n/index.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { Badge } from "../shadcn/badge/index.js";
  import { Button } from "../shadcn/button/index.js";
  import * as Dialog from "../shadcn/dialog/index.js";
  import { Input } from "../shadcn/input/index.js";
  import * as Select from "../shadcn/select/index.js";
  import { Switch } from "../shadcn/switch/index.js";
  import { isMacPlatform } from "../shared/platform.js";
  import { PAGE_LAYOUTS } from "../layouts/registry.js";
  import LayoutPreviewGraphic, { type LayoutPreviewId } from "./LayoutPreviewGraphic.svelte";
  import ThemePreviewGraphic from "./ThemePreviewGraphic.svelte";

  type SectionId = "general" | "appearance" | "display" | "shortcuts";
  type TransitionPhase = "modal" | "exiting-modal" | "entering-modal" | "dock" | "exiting-dock";

  let {
    open = $bindable(false),
    previewDockOpen = $bindable(false),
    store,
  }: {
    open: boolean;
    previewDockOpen?: boolean;
    store: CatalogStore;
  } = $props();

  let activeSection = $state<SectionId>("general");
  let searchQuery = $state("");
  let phase = $state<TransitionPhase>("modal");
  let previewButtonRef = $state<HTMLButtonElement | null>(null);
  let backButtonRef = $state<HTMLButtonElement | null>(null);
  let phaseTimer: ReturnType<typeof setTimeout> | undefined;
  const isMac = isMacPlatform();

  const themeOptions: readonly ThemeMode[] = ["auto", "light", "dark"];
  const languageLabelKeys: Record<Locale, MessageKey> = {
    en: "language.en",
    "zh-CN": "language.zhCN",
  };

  interface NavItem {
    id: SectionId;
    label: string;
    keywords: string;
  }

  const navItems = $derived<NavItem[]>([
    {
      id: "general",
      label: t(store.locale, "settings.navGeneral"),
      keywords: "language locale shortcuts reset 语言 快捷键 重置",
    },
    {
      id: "appearance",
      label: t(store.locale, "settings.navAppearance"),
      keywords:
        "theme light dark follow system layout list data table pixel inventory motion animations 主题 布局 列表 表格 像素 动画",
    },
    {
      id: "display",
      label: t(store.locale, "settings.navDisplay"),
      keywords:
        "preview mod display secondary name missing zh description translate machine density row icons version side badges categories jar filenames platform links fallback 预览 副名称 简介 翻译 密度 图标 版本 端侧 分类 文件名 外链",
    },
    {
      id: "shortcuts",
      label: t(store.locale, "settings.navShortcuts"),
      keywords: "keyboard shortcuts command palette colon tab enter esc 快捷键 命令面板",
    },
  ]);

  const normalizedQuery = $derived(searchQuery.trim().toLowerCase());
  const filteredNavItems = $derived(
    normalizedQuery.length === 0
      ? navItems
      : navItems.filter(
          (item) =>
            item.label.toLowerCase().includes(normalizedQuery) ||
            item.keywords.toLowerCase().includes(normalizedQuery),
        ),
  );

  $effect(() => {
    if (
      normalizedQuery.length > 0 &&
      filteredNavItems.length > 0 &&
      !filteredNavItems.some((item) => item.id === activeSection)
    ) {
      activeSection = filteredNavItems[0].id;
    }
  });

  function clearPhaseTimer(): void {
    if (phaseTimer) {
      clearTimeout(phaseTimer);
      phaseTimer = undefined;
    }
  }

  onDestroy(() => clearPhaseTimer());

  $effect(() => {
    if (!open) {
      clearPhaseTimer();
      previewDockOpen = false;
      phase = "modal";
    }
  });

  const currentNavItem = $derived(
    navItems.find((item) => item.id === activeSection) ?? navItems[0],
  );

  const layoutCards = $derived.by<
    Array<{
      id: LayoutPreviewId;
      label: string;
      desc: string;
      comingSoon?: boolean;
    }>
  >(() => {
    const registered = PAGE_LAYOUTS.map((opt) => ({
      id: opt.id as LayoutPreviewId,
      label: t(store.locale, opt.labelKey),
      desc: t(store.locale, opt.descKey),
    }));
    const registeredIds = new Set(registered.map((item) => item.id));
    const upcoming: Array<{
      id: LayoutPreviewId;
      label: string;
      desc: string;
      comingSoon: boolean;
    }> = [
      {
        id: "table",
        label: t(store.locale, "layout.tableLabel"),
        desc: t(store.locale, "layout.tableDesc"),
        comingSoon: true,
      },
      {
        id: "pixel",
        label: t(store.locale, "layout.pixelLabel"),
        desc: t(store.locale, "layout.pixelDesc"),
        comingSoon: true,
      },
    ];
    return [...registered, ...upcoming.filter((item) => !registeredIds.has(item.id))];
  });

  function shouldSkipAnimation(): boolean {
    if (store.prefs.motionMode === "reduce") return true;
    if (store.prefs.motionMode === "standard") return false;
    return (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    );
  }

  function enterPreviewDock(): void {
    clearPhaseTimer();
    if (shouldSkipAnimation()) {
      previewDockOpen = true;
      phase = "dock";
      void tick().then(() => backButtonRef?.focus());
      return;
    }
    phase = "exiting-modal";
    phaseTimer = setTimeout(() => {
      phaseTimer = undefined;
      previewDockOpen = true;
      phase = "dock";
      void tick().then(() => backButtonRef?.focus());
    }, 170);
  }

  function exitPreviewDock(): void {
    clearPhaseTimer();
    previewDockOpen = false;
    if (shouldSkipAnimation()) {
      phase = "modal";
      void tick().then(() => previewButtonRef?.focus());
      return;
    }
    phase = "exiting-dock";
    phaseTimer = setTimeout(() => {
      phase = "entering-modal";
      void tick().then(() => previewButtonRef?.focus());
      phaseTimer = setTimeout(() => {
        phaseTimer = undefined;
        phase = "modal";
      }, 300);
    }, 180);
  }

  function closeCompletely(): void {
    clearPhaseTimer();
    previewDockOpen = false;
    phase = "modal";
    open = false;
  }

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (!open || !previewDockOpen) return;
    if (event.key === "Escape") {
      if (document.querySelector('[data-slot="select-content"]')) return;
      event.preventDefault();
      exitPreviewDock();
    }
  }

  const modalAnimClass = $derived(
    phase === "exiting-modal"
      ? "settingsModalOut pointer-events-none"
      : phase === "entering-modal"
        ? "settingsModalIn"
        : "",
  );

  const dockAnimClass = $derived(
    phase === "exiting-dock" ? "settingsDockOut pointer-events-none" : "settingsDockIn",
  );

  const showModalSurface = $derived(
    open && (phase === "modal" || phase === "exiting-modal" || phase === "entering-modal"),
  );
  const showDockSurface = $derived(open && (phase === "dock" || phase === "exiting-dock"));
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#snippet previewSplitGlyph()}
  <svg
    viewBox="0 0 18 14"
    class="size-4 shrink-0 text-muted-foreground"
    fill="none"
    aria-hidden="true"
  >
    <rect
      x="0.75"
      y="0.75"
      width="16.5"
      height="12.5"
      rx="2.25"
      stroke="currentColor"
      stroke-width="1.2"
    />
    <rect
      x="2.25"
      y="2.25"
      width="13.5"
      height="5.2"
      rx="1"
      fill="currentColor"
      fill-opacity="0.18"
      class="previewSplitTop"
    />
    <rect
      x="2.25"
      y="8.7"
      width="13.5"
      height="3.05"
      rx="1"
      fill="currentColor"
      class="previewSplitBottom"
    />
  </svg>
{/snippet}

{#snippet modDisplayNamingControls(compact: boolean)}
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showSecondaryName")}
      </span>
      <Switch
        checked={store.prefs.showSecondaryName}
        onCheckedChange={(v) => store.updatePreferences({ showSecondaryName: v })}
        aria-label={t(store.locale, "settings.showSecondaryName")}
      />
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showMissingZh")}
      </span>
      <Switch
        checked={store.prefs.showMissingZhBadge}
        onCheckedChange={(v) => store.updatePreferences({ showMissingZhBadge: v })}
        aria-label={t(store.locale, "settings.showMissingZh")}
      />
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.descriptionLines")}
      </span>
      <Select.Root
        type="single"
        value={store.prefs.descriptionLines}
        onValueChange={(v) => store.updatePreferences({ descriptionLines: v as DescriptionLines })}
      >
        <Select.Trigger
          size={compact ? "sm" : "default"}
          class="w-32"
          aria-label={t(store.locale, "settings.descriptionLines")}
        >
          <span>
            {
              store.prefs.descriptionLines === "1-line"
              ? t(store.locale, "settings.descOneLine")
              : store.prefs.descriptionLines === "hidden"
                ? t(store.locale, "settings.descHidden")
                : t(store.locale, "settings.descTwoLines")
            }
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="2-lines" label={t(store.locale, "settings.descTwoLines")} />
          <Select.Item value="1-line" label={t(store.locale, "settings.descOneLine")} />
          <Select.Item value="hidden" label={t(store.locale, "settings.descHidden")} />
        </Select.Content>
      </Select.Root>
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5 opacity-55", compact ? "py-2" : "py-3"].join(" ")}>
      <div class="min-w-0 space-y-0.5">
        <div class="flex items-center gap-1.5 text-xs font-medium text-foreground">
          <span class="truncate">{t(store.locale, "settings.translatedDesc")}</span>
          <Badge variant="muted">{t(store.locale, "settings.comingSoon")}</Badge>
        </div>
        {#if !compact}
          <p class="text-[0.6875rem] text-muted-foreground">
            {t(store.locale, "settings.translatedDescHelp")}
          </p>
        {/if}
      </div>
      <Select.Root type="single" disabled={true} value="hover">
        <Select.Trigger size={compact ? "sm" : "default"} class="w-32" disabled>
          <span>{t(store.locale, "settings.translatedHover")}</span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="hover" label={t(store.locale, "settings.translatedHover")} />
        </Select.Content>
      </Select.Root>
    </div>
  </div>
{/snippet}

{#snippet modDisplayElementControls(compact: boolean)}
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.density")}
      </span>
      <Select.Root
        type="single"
        value={store.prefs.listDensity}
        onValueChange={(v) => store.updatePreferences({ listDensity: v as ListDensity })}
      >
        <Select.Trigger
          size={compact ? "sm" : "default"}
          class="w-32"
          aria-label={t(store.locale, "settings.density")}
        >
          <span>
            {
              store.prefs.listDensity === "compact"
              ? t(store.locale, "settings.densityCompact")
              : t(store.locale, "settings.densityComfortable")
            }
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="comfortable" label={t(store.locale, "settings.densityComfortable")} />
          <Select.Item value="compact" label={t(store.locale, "settings.densityCompact")} />
        </Select.Content>
      </Select.Root>
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showModIcons")}
      </span>
      <Switch
        checked={store.prefs.showModIcons}
        onCheckedChange={(v) => store.updatePreferences({ showModIcons: v })}
        aria-label={t(store.locale, "settings.showModIcons")}
      />
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showVersion")}
      </span>
      <Switch
        checked={store.prefs.showVersion}
        onCheckedChange={(v) => store.updatePreferences({ showVersion: v })}
        aria-label={t(store.locale, "settings.showVersion")}
      />
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showSideBadges")}
      </span>
      <Switch
        checked={store.prefs.showSideBadges}
        onCheckedChange={(v) => store.updatePreferences({ showSideBadges: v })}
        aria-label={t(store.locale, "settings.showSideBadges")}
      />
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showCategories")}
      </span>
      <Switch
        checked={store.prefs.showCategories}
        onCheckedChange={(v) => store.updatePreferences({ showCategories: v })}
        aria-label={t(store.locale, "settings.showCategories")}
      />
    </div>

    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showFilenames")}
      </span>
      <Switch
        checked={store.prefs.showFilenames}
        onCheckedChange={(v) => store.updatePreferences({ showFilenames: v })}
        aria-label={t(store.locale, "settings.showFilenames")}
      />
    </div>
  </div>
{/snippet}

{#snippet modDisplayLinkControls(compact: boolean)}
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <div class={["flex items-center justify-between gap-3 px-3.5", compact ? "py-2" : "py-3"].join(" ")}>
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.platformLinks")}
      </span>
      <Select.Root
        type="single"
        value={store.prefs.platformLinksVisibility}
        onValueChange={(v) =>
        store.updatePreferences({ platformLinksVisibility: v as PlatformLinksVisibility })}
      >
        <Select.Trigger
          size={compact ? "sm" : "default"}
          class="w-32"
          aria-label={t(store.locale, "settings.platformLinks")}
        >
          <span>
            {
              store.prefs.platformLinksVisibility === "always"
              ? t(store.locale, "settings.linksAlways")
              : store.prefs.platformLinksVisibility === "hidden"
                ? t(store.locale, "settings.linksHidden")
                : t(store.locale, "settings.linksOnHover")
            }
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="hover" label={t(store.locale, "settings.linksOnHover")} />
          <Select.Item value="always" label={t(store.locale, "settings.linksAlways")} />
          <Select.Item value="hidden" label={t(store.locale, "settings.linksHidden")} />
        </Select.Content>
      </Select.Root>
    </div>

    <div
      class={[
        "flex items-center justify-between gap-3 px-3.5",
        compact ? "py-2" : "py-3",
        store.prefs.platformLinksVisibility === "hidden" ? "opacity-55" : "",
      ].join(" ")}
    >
      <span class="text-xs font-medium text-foreground">
        {t(store.locale, "settings.showFallbacks")}
      </span>
      <Switch
        disabled={store.prefs.platformLinksVisibility === "hidden"}
        checked={store.prefs.showSearchFallbacks}
        onCheckedChange={(v) => store.updatePreferences({ showSearchFallbacks: v })}
        aria-label={t(store.locale, "settings.showFallbacks")}
      />
    </div>
  </div>
{/snippet}

{#if showModalSurface}
  <Dialog.Root
    {open}
    onOpenChange={(next) => {
      if (!next) closeCompletely();
    }}
  >
    <Dialog.Content
      closeLabel={t(store.locale, "settings.close")}
      class={[
        "w-[min(960px,94vw)] h-[min(680px,86dvh)] flex flex-col md:flex-row p-0 gap-0",
        modalAnimClass,
      ].join(" ")}
    >
      <aside class="flex w-full shrink-0 flex-col border-b bg-card/40 md:w-60 md:border-r md:border-b-0">
        <div class="p-3 pb-2">
          <search class="relative">
            <Search
              class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <Input
              type="search"
              bind:value={searchQuery}
              placeholder={t(store.locale, "settings.searchPlaceholder")}
              aria-label={t(store.locale, "settings.searchPlaceholder")}
              class="pl-8"
            />
          </search>
        </div>

        <nav
          aria-label={t(store.locale, "settings.title")}
          class="flex flex-1 flex-row gap-2 overflow-x-auto overflow-y-auto overscroll-contain px-3 py-2 md:flex-col"
        >
          {#if filteredNavItems.length > 0}
            <div class="space-y-1">
              <div class="px-2 py-1 text-[0.6875rem] font-semibold text-muted-foreground">
                {t(store.locale, "settings.groupPreferences")}
              </div>
              <ul class="flex flex-row gap-1 md:flex-col md:gap-0.5">
                {#each filteredNavItems as item (item.id)}
                  {@const active = activeSection === item.id}
                  <li>
                    <button
                      type="button"
                      onclick={() => (activeSection = item.id)}
                      aria-current={active ? "page" : undefined}
                      class={[
                        "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs whitespace-nowrap transition-colors cursor-pointer",
                        active
                          ? "bg-accent font-medium text-accent-foreground"
                          : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                      ].join(" ")}
                    >
                      {#if item.id === "general"}
                        <Settings class="size-3.5 shrink-0" aria-hidden="true" />
                      {:else if item.id === "appearance"}
                        <Palette class="size-3.5 shrink-0" aria-hidden="true" />
                      {:else if item.id === "display"}
                        <ListFilter class="size-3.5 shrink-0" aria-hidden="true" />
                      {:else}
                        <Keyboard class="size-3.5 shrink-0" aria-hidden="true" />
                      {/if}
                      <span class="truncate">{item.label}</span>
                    </button>
                  </li>
                {/each}
              </ul>
            </div>
          {:else}
            <p class="px-2 py-4 text-xs text-muted-foreground">
              {t(store.locale, "settings.searchEmpty")}
            </p>
          {/if}
        </nav>
      </aside>

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-6 md:px-9 md:py-7">
          <header class="mb-5 pr-8">
            <Dialog.Title class="text-lg font-semibold tracking-tight">
              {currentNavItem.label}
            </Dialog.Title>
            <Dialog.Description class="sr-only">
              {t(store.locale, "settings.description")}
            </Dialog.Description>
          </header>

          <div class="space-y-5">
            {#if activeSection === "general"}
              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subLanguage")}
                </h3>
                <div class="rounded-xl border bg-card/50 px-4 py-3">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span class="text-xs font-medium text-foreground">
                      {t(store.locale, "settings.language")}
                    </span>
                    <Select.Root
                      type="single"
                      value={store.locale}
                      onValueChange={(v) => store.setLocale(v as Locale)}
                    >
                      <Select.Trigger
                        class="w-full sm:w-44"
                        aria-label={t(store.locale, "settings.language")}
                      >
                        <Languages class="size-3.5 text-muted-foreground" aria-hidden="true" />
                        <span>{t(store.locale, languageLabelKeys[store.locale])}</span>
                      </Select.Trigger>
                      <Select.Content>
                        {#each SUPPORTED_LOCALES as lang (lang)}
                          <Select.Item
                            value={lang}
                            label={t(store.locale, languageLabelKeys[lang])}
                          />
                        {/each}
                      </Select.Content>
                    </Select.Root>
                  </div>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subFeatures")}
                </h3>
                <div class="rounded-xl border bg-card/50 px-4 py-3">
                  <div class="flex items-center justify-between gap-4">
                    <div class="space-y-1">
                      <div class="text-xs font-medium text-foreground">
                        {t(store.locale, "settings.shortcuts")}
                      </div>
                      <button
                        type="button"
                        onclick={() => (activeSection = "shortcuts")}
                        class="text-[0.6875rem] font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground cursor-pointer"
                      >
                        {t(store.locale, "settings.showShortcuts")}
                      </button>
                    </div>
                    <Switch
                      checked={store.prefs.keyboardShortcuts}
                      onCheckedChange={(v) => store.updatePreferences({ keyboardShortcuts: v })}
                      aria-label={t(store.locale, "settings.shortcuts")}
                    />
                  </div>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subReset")}
                </h3>
                <div class="rounded-xl border bg-card/50 px-4 py-3">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div class="min-w-0 space-y-0.5">
                      <div class="text-xs font-medium text-foreground">
                        {t(store.locale, "settings.resetTitle")}
                      </div>
                      <p class="text-[0.6875rem] text-muted-foreground">
                        {t(store.locale, "settings.resetDesc")}
                      </p>
                    </div>
                    <Button
                      variant="destructive"
                      size="sm"
                      onclick={() => store.resetPreferences()}
                    >
                      <RotateCcw aria-hidden="true" />
                      <span>{t(store.locale, "settings.resetButton")}</span>
                    </Button>
                  </div>
                </div>
              </section>
            {:else if activeSection === "appearance"}
              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subTheme")}
                </h3>
                <div class="rounded-xl border bg-card/50 p-4">
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {#each themeOptions as mode (mode)}
                      {@const active = store.theme === mode}
                      <button
                        type="button"
                        onclick={() => store.setTheme(mode)}
                        aria-pressed={active}
                        class={[
                          "flex flex-col gap-2.5 rounded-lg border p-2.5 text-left transition-colors cursor-pointer",
                          active
                            ? "border-primary bg-accent/60 shadow-xs"
                            : "border-border bg-background/60 hover:bg-muted/50",
                        ].join(" ")}
                      >
                        <ThemePreviewGraphic {mode} splitStyle="vertical" />
                        <div class="flex items-center justify-between gap-2 text-xs font-medium">
                          <span class="flex items-center gap-1.5">
                            {#if mode === "light"}
                              <Sun class="size-3.5 text-muted-foreground" aria-hidden="true" />
                            {:else if mode === "dark"}
                              <Moon class="size-3.5 text-muted-foreground" aria-hidden="true" />
                            {:else}
                              <Monitor class="size-3.5 text-muted-foreground" aria-hidden="true" />
                            {/if}
                            <span>{translateTheme(mode, store.locale)}</span>
                          </span>
                          {#if active}
                            <Check class="size-3.5 text-primary" aria-hidden="true" />
                          {/if}
                        </div>
                      </button>
                    {/each}
                  </div>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subLayout")}
                </h3>
                <div class="rounded-xl border bg-card/50 p-4">
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {#each layoutCards as card (card.id)}
                      {@const active = store.layout === card.id}
                      <button
                        type="button"
                        disabled={card.comingSoon}
                        onclick={() =>
                        !card.comingSoon &&
                        card.id === "default" &&
                        store.setLayout(card.id)}
                        aria-pressed={active}
                        class={[
                          "flex flex-col gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
                          card.comingSoon
                            ? "border-border bg-background/35 opacity-55 cursor-not-allowed"
                            : active
                              ? "border-primary bg-accent/60 shadow-xs cursor-pointer"
                              : "border-border bg-background/60 hover:bg-muted/50 cursor-pointer",
                        ].join(" ")}
                      >
                        <div class={card.comingSoon ? "grayscale-[0.35]" : ""}>
                          <LayoutPreviewGraphic layoutId={card.id} />
                        </div>
                        <div class="space-y-1">
                          <div class="flex items-center justify-between gap-1.5">
                            <span class="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                              <span>{card.label}</span>
                              {#if card.comingSoon}
                                <Badge variant="muted">{
                                  t(store.locale, "settings.comingSoon")
                                }</Badge>
                              {/if}
                            </span>
                            {#if active}
                              <Check class="size-3.5 shrink-0 text-primary" aria-hidden="true" />
                            {/if}
                          </div>
                          <p class="text-[0.6875rem] leading-snug text-muted-foreground">
                            {card.desc}
                          </p>
                        </div>
                      </button>
                    {/each}
                  </div>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subMotion")}
                </h3>
                <div class="rounded-xl border bg-card/50 px-4 py-3">
                  <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <span class="text-xs font-medium text-foreground">
                      {t(store.locale, "settings.motion")}
                    </span>
                    <Select.Root
                      type="single"
                      value={store.prefs.motionMode}
                      onValueChange={(v) => store.updatePreferences({ motionMode: v as MotionMode })}
                    >
                      <Select.Trigger
                        class="w-full sm:w-44"
                        aria-label={t(store.locale, "settings.motion")}
                      >
                        <span>
                          {
                            store.prefs.motionMode === "reduce"
                            ? t(store.locale, "settings.motionReduce")
                            : store.prefs.motionMode === "standard"
                              ? t(store.locale, "settings.motionStandard")
                              : t(store.locale, "settings.motionSystem")
                          }
                        </span>
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item
                          value="system"
                          label={t(store.locale, "settings.motionSystem")}
                        />
                        <Select.Item
                          value="reduce"
                          label={t(store.locale, "settings.motionReduce")}
                        />
                        <Select.Item
                          value="standard"
                          label={t(store.locale, "settings.motionStandard")}
                        />
                      </Select.Content>
                    </Select.Root>
                  </div>
                </div>
              </section>
            {:else if activeSection === "display"}
              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subNamingDesc")}
                </h3>
                {@render modDisplayNamingControls(false)}
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subEntryElements")}
                </h3>
                {@render modDisplayElementControls(false)}
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subPlatformLinks")}
                </h3>
                {@render modDisplayLinkControls(false)}
              </section>
            {:else if activeSection === "shortcuts"}
              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subKeybindingsGlobal")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutPalette")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      {isMac ? "⌘K" : "Ctrl K"}
                    </kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutSearch")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      /
                    </kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutEsc")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      Esc
                    </kbd>
                  </div>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subKeybindingsPalette")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutHintColon")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      :
                    </kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutTabFill")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      Tab
                    </kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutArrows")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      ↑ / ↓
                    </kbd>
                  </div>
                  <div class="flex items-center justify-between gap-4 px-4 py-3">
                    <span class="text-xs text-foreground">
                      {t(store.locale, "settings.shortcutEnter")}
                    </span>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      Enter
                    </kbd>
                  </div>
                </div>
              </section>
            {/if}
          </div>
        </div>

        {#if activeSection === "display"}
          <div class="flex shrink-0 items-center justify-end border-t bg-card/70 px-6 py-2.5 md:px-9">
            <Button
              bind:ref={previewButtonRef}
              variant="outline"
              size="sm"
              onclick={enterPreviewDock}
              class="previewSplitHint"
            >
              {@render previewSplitGlyph()}
              <span>{t(store.locale, "settings.preview")}</span>
            </Button>
          </div>
        {/if}
      </div>
    </Dialog.Content>
  </Dialog.Root>
{/if}

{#if showDockSurface}
  <div
    role="dialog"
    aria-label={t(store.locale, "settings.navDisplay")}
    class={[
      "fixed inset-x-0 bottom-0 z-50 flex h-[34dvh] min-h-[220px] max-h-[340px] w-full flex-col border-t bg-background shadow-2xl",
      dockAnimClass,
    ].join(" ")}
  >
    <div class="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5 lg:px-8">
      <div class="flex items-center gap-2">
        <ListFilter class="size-4 text-muted-foreground" aria-hidden="true" />
        <h2 class="text-sm font-semibold">{t(store.locale, "settings.navDisplay")}</h2>
      </div>
      <div class="flex items-center gap-1.5">
        <Button
          bind:ref={backButtonRef}
          variant="outline"
          size="sm"
          onclick={exitPreviewDock}
        >
          <Maximize2 class="size-3.5" aria-hidden="true" />
          <span>{t(store.locale, "settings.back")}</span>
        </Button>
        <Button
          variant="ghost"
          size="icon-sm"
          onclick={closeCompletely}
          aria-label={t(store.locale, "settings.close")}
        >
          <X aria-hidden="true" />
        </Button>
      </div>
    </div>

    <div class="mx-auto w-full max-w-6xl flex-1 overflow-y-auto overscroll-contain px-4 py-3 lg:px-8">
      <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
        <div class="settingsDockColIn space-y-1.5" style="animation-delay: 20ms;">
          <h3 class="text-[0.6875rem] font-semibold text-muted-foreground">
            {t(store.locale, "settings.subNamingDesc")}
          </h3>
          {@render modDisplayNamingControls(true)}
        </div>
        <div class="settingsDockColIn space-y-1.5" style="animation-delay: 65ms;">
          <h3 class="text-[0.6875rem] font-semibold text-muted-foreground">
            {t(store.locale, "settings.subEntryElements")}
          </h3>
          {@render modDisplayElementControls(true)}
        </div>
        <div class="settingsDockColIn space-y-1.5" style="animation-delay: 110ms;">
          <h3 class="text-[0.6875rem] font-semibold text-muted-foreground">
            {t(store.locale, "settings.subPlatformLinks")}
          </h3>
          {@render modDisplayLinkControls(true)}
        </div>
      </div>
    </div>
  </div>
{/if}
