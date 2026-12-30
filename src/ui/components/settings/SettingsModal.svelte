<script module lang="ts">
  export type SettingsSectionId = "general" | "appearance" | "display" | "companion" | "shortcuts";
</script>

<script lang="ts">
  import { onDestroy, tick } from "svelte";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { Button } from "../../shadcn/lib/button.js";
  import * as Dialog from "../../shadcn/lib/dialog.js";
  import { memoizeAsync, prefetchQuietly } from "../../shared/lazyPrefetch.js";
  import AppearanceSettingsSection from "./AppearanceSettingsSection.svelte";
  import DisplaySettingsSection from "./DisplaySettingsSection.svelte";
  import GeneralSettingsSection from "./GeneralSettingsSection.svelte";
  import SettingsNavigation, { type NavItem } from "./SettingsNavigation.svelte";
  import SettingsPreviewDock from "./SettingsPreviewDock.svelte";
  import ShortcutsSettingsSection from "./ShortcutsSettingsSection.svelte";

  type CompanionSettingsSectionComponent =
    typeof import("../companion/CompanionSettingsSection.svelte").default;
  type TransitionPhase = "modal" | "exiting-modal" | "entering-modal" | "dock" | "exiting-dock";

  let {
    open = $bindable(false),
    previewDockOpen = $bindable(false),
    store,
    ensureCompanionState,
    onPrefetchDataTableView,
    onPrefetchMinecraftView,
    onPrefetchCompanionOverlay,
    onLoadError,
  }: {
    open: boolean;
    previewDockOpen?: boolean;
    store: CatalogStore;
    ensureCompanionState?: () => Promise<void>;
    onPrefetchDataTableView?: () => void;
    onPrefetchMinecraftView?: () => void;
    onPrefetchCompanionOverlay?: () => void;
    onLoadError?: (err: unknown) => void;
  } = $props();

  let CompanionSettingsSectionComponent = $state<CompanionSettingsSectionComponent | null>(null);

  const ensureCompanionSettingsSection = memoizeAsync(async () => {
    const [module] = await Promise.all([
      import("../companion/CompanionSettingsSection.svelte"),
      ensureCompanionState?.() ?? Promise.resolve(),
    ]);
    CompanionSettingsSectionComponent = module.default;
  });

  function warmSection(section: SettingsSectionId): void {
    if (section === "companion") {
      prefetchQuietly(ensureCompanionSettingsSection);
      onPrefetchCompanionOverlay?.();
      return;
    }
    if (section === "appearance") {
      onPrefetchDataTableView?.();
      onPrefetchMinecraftView?.();
    }
  }

  let activeSection = $state<SettingsSectionId>("general");
  let searchQuery = $state("");
  let phase = $state<TransitionPhase>("modal");
  let modalReturnedFromDock = $state(false);
  let previewButtonRef = $state<HTMLButtonElement | null>(null);
  let backButtonRef = $state<HTMLButtonElement | null>(null);
  let phaseTimer: ReturnType<typeof setTimeout> | undefined;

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
        "theme light dark follow system view list data table minecraft dirt options motion 主题 视图 列表 表格 我的世界 泥土 选项 动画",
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
        "companion pet skin steve alex slim classic size scale shadow emote climb drag cursor scroll animation 桌面伙伴 宠物 皮肤 史蒂夫 艾莉克斯 纤细 经典 尺寸 大小 阴影 表情 攀爬 拖拽 光标 滚动 动画 naifen 奶粉",
    },
    {
      id: "shortcuts",
      label: t(store.locale, "settings.navShortcuts"),
      keywords: "keyboard shortcuts command palette colon tab enter esc backspace undo redo 快捷键 命令面板 退格 撤销 重做",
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

  export function openSection(section: SettingsSectionId): void {
    clearPhaseTimer();
    searchQuery = "";
    activeSection = section;
    previewDockOpen = false;
    phase = "modal";
    modalReturnedFromDock = false;
    open = true;
    if (section === "companion") {
      onPrefetchCompanionOverlay?.();
      void ensureCompanionSettingsSection().catch((err) => onLoadError?.(err));
    }
  }

  $effect(() => {
    if (!open) return;
    if (activeSection === "companion") {
      onPrefetchCompanionOverlay?.();
      if (!CompanionSettingsSectionComponent) {
        void ensureCompanionSettingsSection().catch((err) => onLoadError?.(err));
      }
      return;
    }
    if (activeSection === "appearance") {
      onPrefetchDataTableView?.();
      onPrefetchMinecraftView?.();
    }
  });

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
      <SettingsNavigation
        bind:searchQuery
        bind:activeSection
        locale={store.locale}
        {filteredNavItems}
        onPrefetchSection={warmSection}
      />

      <div class="flex min-h-0 flex-1 flex-col overflow-hidden">
        <div class="relative flex-1 overflow-x-hidden overflow-y-auto overscroll-contain p-6 md:px-9 md:py-7">
          <header class="mb-5 pr-8 select-none">
            <Dialog.Title class="text-lg font-semibold tracking-tight">
              {currentNavItem.label}
            </Dialog.Title>
            <Dialog.Description class="sr-only">
              {t(store.locale, "settings.description")}
            </Dialog.Description>
          </header>

          <div class="space-y-5">
            {#if activeSection === "general"}
              <GeneralSettingsSection
                {store}
                onShowShortcuts={() => (activeSection = "shortcuts")}
              />
            {:else if activeSection === "appearance"}
              <AppearanceSettingsSection
                locale={store.locale}
                theme={store.theme}
                view={store.view}
                motionMode={store.settings.motionMode}
                onSetTheme={(next) => store.setTheme(next)}
                onSetView={(next) => store.setView(next)}
                onMotionModeChange={(mode) => store.updateSettings({ motionMode: mode })}
                onPrefetchView={(viewId) => {
                  if (viewId === "table") onPrefetchDataTableView?.();
                  if (viewId === "minecraft") onPrefetchMinecraftView?.();
                }}
              />
            {:else if activeSection === "display"}
              <DisplaySettingsSection {store} />
            {:else if activeSection === "companion"}
              {#if CompanionSettingsSectionComponent}
                <CompanionSettingsSectionComponent {store} />
              {/if}
            {:else if activeSection === "shortcuts"}
              <ShortcutsSettingsSection {store} />
            {/if}
          </div>
        </div>

        {#if activeSection === "display"}
          <div class="flex shrink-0 items-center justify-end border-t bg-card/70 px-6 py-2.5 select-none md:px-9">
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
  <SettingsPreviewDock
    {store}
    {dockAnimClass}
    bind:backButtonRef
    onExit={exitPreviewDock}
    onClose={closeCompletely}
  />
{/if}
