<script lang="ts">
  import {
    Bot,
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
    type CompanionArmModel,
    type CompanionBehavior,
    type CompanionSize,
    type CompanionSkinPreset,
    type DescriptionLines,
    type ListDensity,
    type Locale,
    type MotionMode,
    type PageView,
    type PlatformLinksVisibility,
    type ThemeMode,
  } from "../../domain/schema.js";
  import { t, translateTheme, type MessageKey } from "../../i18n/index.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { compileAnimationPack, serializeDefaultAnimationPack } from "../companion/animation.js";
  import { parseUploadedSkinFile } from "../companion/skin.js";
  import { companionState } from "../companion/state.svelte.js";
  import { Badge } from "../shadcn/badge/index.js";
  import { Button } from "../shadcn/button/index.js";
  import * as Dialog from "../shadcn/dialog/index.js";
  import { Input } from "../shadcn/input/index.js";
  import * as Select from "../shadcn/select/index.js";
  import { Switch } from "../shadcn/switch/index.js";
  import { isMacPlatform } from "../shared/platform.js";
  import { PAGE_VIEWS } from "../views/registry.js";
  import SettingsRow from "./SettingsRow.svelte";
  import ThemePreviewGraphic from "./ThemePreviewGraphic.svelte";
  import ViewPreviewGraphic, { type ViewPreviewId } from "./ViewPreviewGraphic.svelte";

  type SectionId = "general" | "appearance" | "display" | "companion" | "shortcuts";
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
  let modalReturnedFromDock = $state(false);
  let previewButtonRef = $state<HTMLButtonElement | null>(null);
  let backButtonRef = $state<HTMLButtonElement | null>(null);
  let skinFileInputRef = $state<HTMLInputElement | null>(null);
  let animFileInputRef = $state<HTMLInputElement | null>(null);
  let phaseTimer: ReturnType<typeof setTimeout> | undefined;
  const isMac = isMacPlatform();

  const skinPresetLabelKeys: Record<CompanionSkinPreset, MessageKey> = {
    explorer: "settings.companionPresetExplorer",
    redstone: "settings.companionPresetRedstone",
    knight: "settings.companionPresetKnight",
  };

  const armModelLabelKeys: Record<CompanionArmModel, MessageKey> = {
    auto: "settings.companionArmsAuto",
    classic: "settings.companionArmsClassic",
    slim: "settings.companionArmsSlim",
  };

  const sizeLabelKeys: Record<CompanionSize, MessageKey> = {
    small: "settings.companionSizeSmall",
    medium: "settings.companionSizeMedium",
    large: "settings.companionSizeLarge",
    xlarge: "settings.companionSizeXlarge",
  };

  const behaviorLabelKeys: Record<CompanionBehavior, MessageKey> = {
    active: "settings.companionBehaviorActive",
    calm: "settings.companionBehaviorCalm",
    still: "settings.companionBehaviorStill",
  };

  async function handleSkinUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    const result = await parseUploadedSkinFile(file);
    if (!result.ok) {
      if (result.reason === "too-large") {
        store.showToast(t(store.locale, "companion.skinErrorTooLarge"), "error");
      } else if (result.reason === "invalid-dimensions") {
        store.showToast(
          t(store.locale, "companion.skinErrorDimensions", {
            width: result.width ?? 0,
            height: result.height ?? 0,
          }),
          "error",
        );
      } else if (result.reason === "not-png") {
        store.showToast(t(store.locale, "companion.skinErrorNotPng"), "error");
      } else {
        store.showToast(t(store.locale, "companion.skinErrorDecode"), "error");
      }
      return;
    }
    companionState.setCustomSkin(result.dataUrl, result.detectedModel);
    const modelLabel = t(
      store.locale,
      result.detectedModel === "slim"
        ? "settings.companionArmsSlim"
        : "settings.companionArmsClassic",
    );
    store.showToast(
      t(store.locale, "companion.skinApplied", { name: file.name, model: modelLabel }),
    );
  }

  async function handleAnimUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const imported = compileAnimationPack(parsed);
      const uniqueClips = new Set(Object.values(imported));
      if (uniqueClips.size === 0) {
        store.showToast(t(store.locale, "companion.animErrorInvalid"), "error");
        return;
      }
      companionState.setCustomAnimPack(file.name, imported);
      store.showToast(
        t(store.locale, "companion.animLoaded", { name: file.name, count: uniqueClips.size }),
      );
    } catch {
      store.showToast(t(store.locale, "companion.animErrorParse"), "error");
    }
  }

  function handleExportAnimPack(): void {
    const blob = new Blob([serializeDefaultAnimationPack()], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nff-companion.animation.json";
    document.body.appendChild(link);
    link.click();
    link.remove();
    URL.revokeObjectURL(url);
    store.showToast(t(store.locale, "companion.animExported"));
  }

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
        "theme light dark follow system view list data table pixel inventory motion 主题 视图 列表 表格 像素 动画",
    },
    {
      id: "display",
      label: t(store.locale, "settings.navDisplay"),
      keywords:
        "preview mod display secondary name missing zh description translate machine density row icons version side badges categories jar filenames platform links fallback 预览 副名称 简介 翻译 密度 图标 版本 端侧 分类 文件名 外链",
    },
    {
      id: "companion",
      label: t(store.locale, "settings.navCompanion"),
      keywords:
        "companion pet skin steve alex slim classic size scale shadow emote climb drag cursor scroll animation 桌面伙伴 宠物 皮肤 史蒂夫 艾莉克斯 纤细 经典 尺寸 大小 阴影 表情 攀爬 拖拽 光标 滚动 动画",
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
      modalReturnedFromDock = false;
    }
  });

  const currentNavItem = $derived(
    navItems.find((item) => item.id === activeSection) ?? navItems[0],
  );

  type ViewCard =
    | { id: PageView; label: string; desc: string; comingSoon?: false }
    | { id: ViewPreviewId; label: string; desc: string; comingSoon: true };

  const viewCards = $derived.by<ViewCard[]>(() => {
    const registered: ViewCard[] = PAGE_VIEWS.map((opt) => ({
      id: opt.id,
      label: t(store.locale, opt.labelKey),
      desc: t(store.locale, opt.descKey),
    }));
    const registeredIds = new Set(registered.map((item) => item.id));
    const upcoming: ViewCard[] = [
      {
        id: "pixel",
        label: t(store.locale, "view.pixelLabel"),
        desc: t(store.locale, "view.pixelDesc"),
        comingSoon: true,
      },
    ];
    return [...registered, ...upcoming.filter((item) => !registeredIds.has(item.id))];
  });

  function shouldSkipAnimation(): boolean {
    if (store.settings.motionMode === "reduce") return true;
    if (store.settings.motionMode === "standard") return false;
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
      modalReturnedFromDock = false;
      phase = "modal";
      void tick().then(() => previewButtonRef?.focus());
      return;
    }
    phase = "exiting-dock";
    phaseTimer = setTimeout(() => {
      modalReturnedFromDock = true;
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
    modalReturnedFromDock = false;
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
        : modalReturnedFromDock
          ? "settingsModalSettled"
          : "",
  );

  const dockAnimClass = $derived(
    phase === "exiting-dock" ? "settingsDockOut pointer-events-none" : "settingsDockIn",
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
    <SettingsRow label={t(store.locale, "settings.showSecondaryName")} {compact}>
      <Switch
        checked={store.settings.showSecondaryName}
        onCheckedChange={(v) => store.updateSettings({ showSecondaryName: v })}
        aria-label={t(store.locale, "settings.showSecondaryName")}
      />
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.showMissingZhBadge")} {compact}>
      <Switch
        checked={store.settings.showMissingZhBadge}
        onCheckedChange={(v) => store.updateSettings({ showMissingZhBadge: v })}
        aria-label={t(store.locale, "settings.showMissingZhBadge")}
      />
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.descriptionLines")} {compact}>
      <Select.Root
        type="single"
        value={store.settings.descriptionLines}
        onValueChange={(v) => store.updateSettings({ descriptionLines: v as DescriptionLines })}
      >
        <Select.Trigger
          size={compact ? "sm" : "default"}
          class="w-32"
          aria-label={t(store.locale, "settings.descriptionLines")}
        >
          <span>
            {
              store.settings.descriptionLines === "1-line"
              ? t(store.locale, "settings.descOneLine")
              : store.settings.descriptionLines === "hidden"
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
    </SettingsRow>

    <SettingsRow
      label={t(store.locale, "settings.translatedDesc")}
      badge={t(store.locale, "settings.comingSoon")}
      description={t(store.locale, "settings.translatedDescHelp")}
      {compact}
      dimmed
    >
      <Select.Root type="single" disabled={true} value="hover">
        <Select.Trigger size={compact ? "sm" : "default"} class="w-32" disabled>
          <span>{t(store.locale, "settings.translatedHover")}</span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="hover" label={t(store.locale, "settings.translatedHover")} />
        </Select.Content>
      </Select.Root>
    </SettingsRow>
  </div>
{/snippet}

{#snippet modDisplayElementControls(compact: boolean)}
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <SettingsRow label={t(store.locale, "settings.density")} {compact}>
      <Select.Root
        type="single"
        value={store.settings.listDensity}
        onValueChange={(v) => store.updateSettings({ listDensity: v as ListDensity })}
      >
        <Select.Trigger
          size={compact ? "sm" : "default"}
          class="w-32"
          aria-label={t(store.locale, "settings.density")}
        >
          <span>
            {
              store.settings.listDensity === "compact"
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
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.showModIcons")} {compact}>
      <Switch
        checked={store.settings.showModIcons}
        onCheckedChange={(v) => store.updateSettings({ showModIcons: v })}
        aria-label={t(store.locale, "settings.showModIcons")}
      />
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.showVersion")} {compact}>
      <Switch
        checked={store.settings.showVersion}
        onCheckedChange={(v) => store.updateSettings({ showVersion: v })}
        aria-label={t(store.locale, "settings.showVersion")}
      />
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.showSideBadges")} {compact}>
      <Switch
        checked={store.settings.showSideBadges}
        onCheckedChange={(v) => store.updateSettings({ showSideBadges: v })}
        aria-label={t(store.locale, "settings.showSideBadges")}
      />
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.showCategories")} {compact}>
      <Switch
        checked={store.settings.showCategories}
        onCheckedChange={(v) => store.updateSettings({ showCategories: v })}
        aria-label={t(store.locale, "settings.showCategories")}
      />
    </SettingsRow>

    <SettingsRow label={t(store.locale, "settings.showFilenames")} {compact}>
      <Switch
        checked={store.settings.showFilenames}
        onCheckedChange={(v) => store.updateSettings({ showFilenames: v })}
        aria-label={t(store.locale, "settings.showFilenames")}
      />
    </SettingsRow>
  </div>
{/snippet}

{#snippet modDisplayLinkControls(compact: boolean)}
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <SettingsRow label={t(store.locale, "settings.platformLinks")} {compact}>
      <Select.Root
        type="single"
        value={store.settings.platformLinksVisibility}
        onValueChange={(v) =>
        store.updateSettings({ platformLinksVisibility: v as PlatformLinksVisibility })}
      >
        <Select.Trigger
          size={compact ? "sm" : "default"}
          class="w-32"
          aria-label={t(store.locale, "settings.platformLinks")}
        >
          <span>
            {
              store.settings.platformLinksVisibility === "always"
              ? t(store.locale, "settings.linksAlways")
              : store.settings.platformLinksVisibility === "hidden"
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
    </SettingsRow>

    <SettingsRow
      label={t(store.locale, "settings.showSearchFallbacks")}
      description={t(store.locale, "settings.showSearchFallbacksHelp")}
      {compact}
      dimmed={store.settings.platformLinksVisibility === "hidden"}
    >
      <Switch
        disabled={store.settings.platformLinksVisibility === "hidden"}
        checked={store.settings.showSearchFallbacks}
        onCheckedChange={(v) => store.updateSettings({ showSearchFallbacks: v })}
        aria-label={t(store.locale, "settings.showSearchFallbacks")}
      />
    </SettingsRow>
  </div>
{/snippet}

{#if phase === "modal" || phase === "exiting-modal" || phase === "entering-modal"}
  <Dialog.Root
    {open}
    onOpenChange={(next) => {
      if (!next) closeCompletely();
    }}
  >
    <Dialog.Content
      closeLabel={t(store.locale, "settings.close")}
      overlayClass="dialogOverlay"
      class={[
        "dialogContent w-[min(960px,94vw)] h-[min(680px,86dvh)] flex flex-col md:flex-row p-0 gap-0",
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
                {t(store.locale, "settings.groupSettings")}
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
                      {:else if item.id === "companion"}
                        <Bot class="size-3.5 shrink-0" aria-hidden="true" />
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
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow label={t(store.locale, "settings.language")}>
                    <Select.Root
                      type="single"
                      value={store.locale}
                      onValueChange={(v) => store.setLocale(v as Locale)}
                    >
                      <Select.Trigger
                        class="w-32"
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
                  </SettingsRow>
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
                      checked={store.settings.keyboardShortcuts}
                      onCheckedChange={(v) => store.updateSettings({ keyboardShortcuts: v })}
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
                      onclick={() => {
                        store.resetSettings();
                        companionState.reset();
                      }}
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
                  {t(store.locale, "settings.subView")}
                </h3>
                <div class="rounded-xl border bg-card/50 p-4">
                  <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    {#each viewCards as card (card.id)}
                      {@const active = store.view === card.id}
                      <button
                        type="button"
                        disabled={card.comingSoon}
                        onclick={() => {
                          if (!card.comingSoon) store.setView(card.id);
                        }}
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
                          <ViewPreviewGraphic viewId={card.id} />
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
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow label={t(store.locale, "settings.motionMode")}>
                    <Select.Root
                      type="single"
                      value={store.settings.motionMode}
                      onValueChange={(v) => store.updateSettings({ motionMode: v as MotionMode })}
                    >
                      <Select.Trigger
                        class="w-32"
                        aria-label={t(store.locale, "settings.motionMode")}
                      >
                        <span>
                          {
                            store.settings.motionMode === "reduce"
                            ? t(store.locale, "settings.motionReduce")
                            : store.settings.motionMode === "standard"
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
                  </SettingsRow>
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
                  {t(store.locale, "settings.subRowElements")}
                </h3>
                {@render modDisplayElementControls(false)}
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subPlatformLinks")}
                </h3>
                {@render modDisplayLinkControls(false)}
              </section>
            {:else if activeSection === "companion"}
              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subCompanionGeneral")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow
                    label={t(store.locale, "settings.companionEnabled")}
                    description={t(store.locale, "settings.companionEnabledHelp")}
                  >
                    <Switch
                      checked={store.settings.companionEnabled}
                      onCheckedChange={(v) => store.updateSettings({ companionEnabled: v })}
                      aria-label={t(store.locale, "settings.companionEnabled")}
                    />
                  </SettingsRow>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subCompanionSkin")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow
                    label={t(store.locale, "settings.companionPreset")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Select.Root
                      type="single"
                      disabled={!store.settings.companionEnabled}
                      value={store.settings.companionSkinPreset}
                      onValueChange={(v) => {
                        companionState.clearCustomSkin();
                        store.updateSettings({ companionSkinPreset: v as CompanionSkinPreset });
                      }}
                    >
                      <Select.Trigger
                        class="w-36"
                        disabled={!store.settings.companionEnabled}
                        aria-label={t(store.locale, "settings.companionPreset")}
                      >
                        <span>
                          {t(store.locale, skinPresetLabelKeys[store.settings.companionSkinPreset])}
                        </span>
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item
                          value="explorer"
                          label={t(store.locale, "settings.companionPresetExplorer")}
                        />
                        <Select.Item
                          value="redstone"
                          label={t(store.locale, "settings.companionPresetRedstone")}
                        />
                        <Select.Item
                          value="knight"
                          label={t(store.locale, "settings.companionPresetKnight")}
                        />
                      </Select.Content>
                    </Select.Root>
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionCustomSkin")}
                    description={t(store.locale, "settings.companionCustomSkinHelp")}
                    badge={companionState.customSkinDataUrl && companionState.detectedArmModel
                    ? t(
                        store.locale,
                        companionState.detectedArmModel === "slim"
                          ? "settings.companionDetectedSlim"
                          : "settings.companionDetectedClassic",
                      )
                    : undefined}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <div class="flex items-center gap-1.5">
                      <input
                        bind:this={skinFileInputRef}
                        type="file"
                        accept="image/png"
                        class="hidden"
                        onchange={handleSkinUpload}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!store.settings.companionEnabled}
                        onclick={() => skinFileInputRef?.click()}
                      >
                        {t(store.locale, "settings.companionUploadSkin")}
                      </Button>
                      {#if companionState.customSkinDataUrl}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!store.settings.companionEnabled}
                          onclick={() => {
                            companionState.clearCustomSkin();
                            store.showToast(t(store.locale, "companion.skinReset"));
                          }}
                        >
                          {t(store.locale, "settings.companionResetSkin")}
                        </Button>
                      {/if}
                    </div>
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionArms")}
                    description={t(store.locale, "settings.companionArmsHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Select.Root
                      type="single"
                      disabled={!store.settings.companionEnabled}
                      value={store.settings.companionArmModel}
                      onValueChange={(v) =>
                      store.updateSettings({ companionArmModel: v as CompanionArmModel })}
                    >
                      <Select.Trigger
                        class="w-36"
                        disabled={!store.settings.companionEnabled}
                        aria-label={t(store.locale, "settings.companionArms")}
                      >
                        <span>
                          {t(store.locale, armModelLabelKeys[store.settings.companionArmModel])}
                        </span>
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item
                          value="auto"
                          label={t(store.locale, "settings.companionArmsAuto")}
                        />
                        <Select.Item
                          value="classic"
                          label={t(store.locale, "settings.companionArmsClassic")}
                        />
                        <Select.Item
                          value="slim"
                          label={t(store.locale, "settings.companionArmsSlim")}
                        />
                      </Select.Content>
                    </Select.Root>
                  </SettingsRow>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subCompanionDisplay")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow
                    label={t(store.locale, "settings.companionSize")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Select.Root
                      type="single"
                      disabled={!store.settings.companionEnabled}
                      value={store.settings.companionSize}
                      onValueChange={(v) =>
                      store.updateSettings({ companionSize: v as CompanionSize })}
                    >
                      <Select.Trigger
                        class="w-36"
                        disabled={!store.settings.companionEnabled}
                        aria-label={t(store.locale, "settings.companionSize")}
                      >
                        <span>
                          {t(store.locale, sizeLabelKeys[store.settings.companionSize])}
                        </span>
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item
                          value="small"
                          label={t(store.locale, "settings.companionSizeSmall")}
                        />
                        <Select.Item
                          value="medium"
                          label={t(store.locale, "settings.companionSizeMedium")}
                        />
                        <Select.Item
                          value="large"
                          label={t(store.locale, "settings.companionSizeLarge")}
                        />
                        <Select.Item
                          value="xlarge"
                          label={t(store.locale, "settings.companionSizeXlarge")}
                        />
                      </Select.Content>
                    </Select.Root>
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionShowEmotes")}
                    description={t(store.locale, "settings.companionShowEmotesHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Switch
                      disabled={!store.settings.companionEnabled}
                      checked={store.settings.companionShowEmotes}
                      onCheckedChange={(v) => store.updateSettings({ companionShowEmotes: v })}
                      aria-label={t(store.locale, "settings.companionShowEmotes")}
                    />
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionShowShadow")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Switch
                      disabled={!store.settings.companionEnabled}
                      checked={store.settings.companionShowShadow}
                      onCheckedChange={(v) => store.updateSettings({ companionShowShadow: v })}
                      aria-label={t(store.locale, "settings.companionShowShadow")}
                    />
                  </SettingsRow>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subCompanionBehavior")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow
                    label={t(store.locale, "settings.companionBehavior")}
                    description={t(store.locale, "settings.companionBehaviorHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Select.Root
                      type="single"
                      disabled={!store.settings.companionEnabled}
                      value={store.settings.companionBehavior}
                      onValueChange={(v) =>
                      store.updateSettings({ companionBehavior: v as CompanionBehavior })}
                    >
                      <Select.Trigger
                        class="w-40"
                        disabled={!store.settings.companionEnabled}
                        aria-label={t(store.locale, "settings.companionBehavior")}
                      >
                        <span>
                          {t(store.locale, behaviorLabelKeys[store.settings.companionBehavior])}
                        </span>
                      </Select.Trigger>
                      <Select.Content>
                        <Select.Item
                          value="active"
                          label={t(store.locale, "settings.companionBehaviorActive")}
                        />
                        <Select.Item
                          value="calm"
                          label={t(store.locale, "settings.companionBehaviorCalm")}
                        />
                        <Select.Item
                          value="still"
                          label={t(store.locale, "settings.companionBehaviorStill")}
                        />
                      </Select.Content>
                    </Select.Root>
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionDraggable")}
                    description={t(store.locale, "settings.companionDraggableHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Switch
                      disabled={!store.settings.companionEnabled}
                      checked={store.settings.companionDraggable}
                      onCheckedChange={(v) => store.updateSettings({ companionDraggable: v })}
                      aria-label={t(store.locale, "settings.companionDraggable")}
                    />
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionLookAtCursor")}
                    description={t(store.locale, "settings.companionLookAtCursorHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Switch
                      disabled={!store.settings.companionEnabled}
                      checked={store.settings.companionLookAtCursor}
                      onCheckedChange={(v) => store.updateSettings({ companionLookAtCursor: v })}
                      aria-label={t(store.locale, "settings.companionLookAtCursor")}
                    />
                  </SettingsRow>

                  <SettingsRow
                    label={t(store.locale, "settings.companionScrollReact")}
                    description={t(store.locale, "settings.companionScrollReactHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <Switch
                      disabled={!store.settings.companionEnabled}
                      checked={store.settings.companionScrollReact}
                      onCheckedChange={(v) => store.updateSettings({ companionScrollReact: v })}
                      aria-label={t(store.locale, "settings.companionScrollReact")}
                    />
                  </SettingsRow>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subCompanionAnimations")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow
                    label={t(store.locale, "settings.companionAnimPack")}
                    description={t(store.locale, "settings.companionAnimPackHelp")}
                    dimmed={!store.settings.companionEnabled}
                  >
                    <div class="flex items-center gap-1.5">
                      <input
                        bind:this={animFileInputRef}
                        type="file"
                        accept=".json, application/json"
                        class="hidden"
                        onchange={handleAnimUpload}
                      />
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!store.settings.companionEnabled}
                        onclick={() => animFileInputRef?.click()}
                      >
                        {t(store.locale, "settings.companionUploadAnim")}
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        disabled={!store.settings.companionEnabled}
                        onclick={handleExportAnimPack}
                      >
                        {t(store.locale, "settings.companionExportAnim")}
                      </Button>
                      {#if companionState.customAnimClips}
                        <Button
                          variant="ghost"
                          size="sm"
                          disabled={!store.settings.companionEnabled}
                          onclick={() => {
                            companionState.clearCustomAnimPack();
                            store.showToast(t(store.locale, "companion.animReset"));
                          }}
                        >
                          {t(store.locale, "settings.companionResetAnim")}
                        </Button>
                      {/if}
                    </div>
                  </SettingsRow>
                </div>
              </section>
            {:else if activeSection === "shortcuts"}
              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subKeybindingsGlobal")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow label={t(store.locale, "settings.shortcutPalette")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      {isMac ? "⌘K" : "Ctrl K"}
                    </kbd>
                  </SettingsRow>
                  <SettingsRow label={t(store.locale, "settings.shortcutSearch")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      /
                    </kbd>
                  </SettingsRow>
                  <SettingsRow label={t(store.locale, "settings.shortcutEsc")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      Esc
                    </kbd>
                  </SettingsRow>
                </div>
              </section>

              <section class="space-y-2">
                <h3 class="text-xs font-medium text-foreground">
                  {t(store.locale, "settings.subKeybindingsPalette")}
                </h3>
                <div class="divide-y divide-border rounded-xl border bg-card/50">
                  <SettingsRow label={t(store.locale, "settings.shortcutHintColon")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      :
                    </kbd>
                  </SettingsRow>
                  <SettingsRow label={t(store.locale, "settings.shortcutTabFill")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      Tab
                    </kbd>
                  </SettingsRow>
                  <SettingsRow label={t(store.locale, "settings.shortcutArrows")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      ↑ / ↓
                    </kbd>
                  </SettingsRow>
                  <SettingsRow label={t(store.locale, "settings.shortcutEnter")}>
                    <kbd
                      class="rounded border bg-muted px-2 py-0.5 font-mono text-[0.6875rem] text-muted-foreground"
                    >
                      Enter
                    </kbd>
                  </SettingsRow>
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
            {t(store.locale, "settings.subRowElements")}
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
