<script lang="ts">
  import { tick } from "svelte";
  import { PAGE_VIEW_IDS, type PageView, type ThemeMode } from "../../../domain/appearance.js";
  import type {
    DescriptionLines,
    MotionMode,
    PlatformLinksVisibility,
    TranslatedDescMode,
  } from "../../../domain/userSettings.js";
  import { t, translateTheme } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { companionState } from "../../companion/state.svelte.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import {
    deleteUnitShortcutLabel,
    paletteShortcutLabel,
    undoRedoShortcutLabel,
  } from "../../shared/shortcutLabels.js";
  import { attachDialogLightDismiss } from "../../views/minecraft/dialogLightDismiss.js";
  import type { McOptionsSectionId } from "../../views/minecraft/types.js";
  import McOptionsCompanionPanel from "./McOptionsCompanionPanel.svelte";
  import McScrollBox from "./McScrollBox.svelte";

  let {
    open = $bindable(false),
    section = $bindable<McOptionsSectionId>("general"),
    store,
    onOpenExport,
  }: {
    open: boolean;
    section?: McOptionsSectionId;
    store: CatalogStore;
    onOpenExport: (format: "text" | "markdown") => void;
  } = $props();

  let dialogEl = $state<HTMLDialogElement | null>(null);
  let navEl = $state<HTMLDivElement | null>(null);
  const isMac = isMacPlatform();
  const locale = $derived(store.locale);
  const settings = $derived(store.settings);

  const sections: readonly { id: McOptionsSectionId; labelKey: Parameters<typeof t>[1] }[] = [
    { id: "general", labelKey: "settings.navGeneral" },
    { id: "appearance", labelKey: "settings.navAppearance" },
    { id: "display", labelKey: "settings.navDisplay" },
    { id: "companion", labelKey: "settings.navCompanion" },
    { id: "shortcuts", labelKey: "settings.navShortcuts" },
  ];

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    return attachDialogLightDismiss(dialog);
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  });

  function cycle<T>(list: readonly T[], current: T): T {
    const idx = list.indexOf(current);
    return list[(idx + 1) % list.length];
  }

  function handleNavKeydown(event: KeyboardEvent): void {
    const idx = sections.findIndex((s) => s.id === section);
    let nextIdx = -1;
    if (event.key === "ArrowRight") {
      nextIdx = (idx + 1) % sections.length;
    } else if (event.key === "ArrowLeft") {
      nextIdx = (idx - 1 + sections.length) % sections.length;
    } else if (event.key === "Home") {
      nextIdx = 0;
    } else if (event.key === "End") {
      nextIdx = sections.length - 1;
    }
    if (nextIdx < 0) return;
    event.preventDefault();
    const nextId = sections[nextIdx].id;
    section = nextId;
    void tick().then(() => {
      navEl?.querySelector<HTMLButtonElement>(`#mc-opt-tab-${nextId}`)?.focus();
    });
  }

  function viewLabel(view: PageView): string {
    if (view === "minecraft") return t(locale, "view.minecraftLabel");
    if (view === "table") return t(locale, "view.tableLabel");
    return t(locale, "view.listLabel");
  }

  function motionLabel(mode: MotionMode): string {
    if (mode === "standard") return t(locale, "settings.motionStandard");
    if (mode === "reduce") return t(locale, "settings.motionReduce");
    return t(locale, "settings.motionSystem");
  }

  function descLinesLabel(lines: DescriptionLines): string {
    if (lines === "1-line") return t(locale, "settings.descOneLine");
    if (lines === "hidden") return t(locale, "settings.descHidden");
    return t(locale, "settings.descTwoLines");
  }

  function translatedDescLabel(mode: TranslatedDescMode): string {
    if (mode === "hover") return t(locale, "settings.translatedHover");
    if (mode === "off") return t(locale, "settings.translatedOff");
    return t(locale, "settings.translatedAlways");
  }

  function platformLinksLabel(mode: PlatformLinksVisibility): string {
    if (mode === "always") return t(locale, "settings.linksAlways");
    if (mode === "hidden") return t(locale, "settings.linksHidden");
    return t(locale, "settings.linksOnHover");
  }

  function toggleBool(
    key:
      | "keyboardShortcuts"
      | "showModIcons"
      | "showSecondaryName"
      | "showMissingZhBadge"
      | "showVersion"
      | "showSideBadges"
      | "showCategories"
      | "showFilenames"
      | "showSearchFallbacks",
  ): void {
    store.updateSettings({ [key]: !settings[key] });
  }
</script>

<dialog
  bind:this={dialogEl}
  closedby="any"
  aria-labelledby="mc-opt-title"
  onclose={() => {
    if (open) open = false;
  }}
  class="mc-dialog mc-dialog-fullscreen mc-dirt-outer"
>
  <div class="mc-opt-header">
    <h1 id="mc-opt-title" class="mc-shadow mc-opt-title">
      {t(locale, "minecraft.optionsTitle")}
    </h1>
    <div
      bind:this={navEl}
      class="mc-opt-nav-row"
      role="tablist"
      aria-label={t(locale, "minecraft.optionsTitle")}
    >
      {#each sections as sec (sec.id)}
        <button
          type="button"
          role="tab"
          id={`mc-opt-tab-${sec.id}`}
          aria-selected={section === sec.id}
          aria-controls="mc-opt-panel"
          tabindex={section === sec.id ? 0 : -1}
          class={["mc-btn mc-opt-nav-btn", section === sec.id ? "mc-btn-active" : "mc-btn-dark"].join(" ")}
          onclick={() => {
            section = sec.id;
          }}
          onkeydown={handleNavKeydown}
        >
          {t(locale, sec.labelKey)}
        </button>
      {/each}
    </div>
  </div>

  <McScrollBox
    id="mc-opt-panel"
    role="tabpanel"
    ariaLabelledby={`mc-opt-tab-${section}`}
    class="mc-opt-body mc-dirt-recessed"
    viewportClass="mc-opt-body-inner"
  >
    {#if section === "general"}
      <div class="mc-opt-grid">
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.setLocale(locale === "zh-CN" ? "en" : "zh-CN");
          }}
        >
          <span>{t(locale, "settings.language")}</span>
          <span class="mc-opt-accent">
            {t(locale, locale === "zh-CN" ? "language.zhCN" : "language.en")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("keyboardShortcuts")}
        >
          <span>{t(locale, "settings.shortcuts")}</span>
          <span class={settings.keyboardShortcuts ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.keyboardShortcuts ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            section = "shortcuts";
          }}
        >
          <span>{t(locale, "settings.showShortcuts")}</span>
          <span class="mc-opt-accent">{t(locale, "settings.navShortcuts")}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            open = false;
            onOpenExport("text");
          }}
        >
          <span>{t(locale, "export.textButton")}</span>
          <span class="mc-opt-accent">{t(locale, "minecraft.exportPlainText")}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            open = false;
            onOpenExport("markdown");
          }}
        >
          <span>{t(locale, "export.markdownButton")}</span>
          <span class="mc-opt-accent">{t(locale, "minecraft.exportMarkdown")}</span>
        </button>
      </div>
    {:else if section === "appearance"}
      <div class="mc-opt-grid">
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.setTheme(
              cycle(["auto", "light", "dark"] as readonly ThemeMode[], store.theme),
            );
          }}
        >
          <span>{t(locale, "settings.subTheme")}</span>
          <span class="mc-opt-accent">{translateTheme(store.theme, locale)}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            const next = cycle(PAGE_VIEW_IDS, store.view);
            if (next !== "minecraft") open = false;
            store.setView(next);
          }}
        >
          <span>{t(locale, "minecraft.optCurrentView")}</span>
          <span class="mc-opt-accent">{viewLabel(store.view)}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({
              motionMode: cycle(["system", "standard", "reduce"] as const, settings.motionMode),
            });
          }}
        >
          <span>{t(locale, "settings.motionMode")}</span>
          <span class="mc-opt-accent">{motionLabel(settings.motionMode)}</span>
        </button>
      </div>
    {:else if section === "display"}
      <div class="mc-opt-grid">
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({
              listDensity: settings.listDensity === "comfortable" ? "compact" : "comfortable",
            });
          }}
        >
          <span>{t(locale, "settings.density")}</span>
          <span class="mc-opt-accent">
            {
              t(
                locale,
                settings.listDensity === "comfortable"
                  ? "settings.densityComfortable"
                  : "settings.densityCompact",
              )
            }
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showModIcons")}
        >
          <span>{t(locale, "settings.showModIcons")}</span>
          <span class={settings.showModIcons ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showModIcons ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showSecondaryName")}
        >
          <span>{t(locale, "settings.showSecondaryName")}</span>
          <span class={settings.showSecondaryName ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showSecondaryName ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showMissingZhBadge")}
        >
          <span>{t(locale, "settings.showMissingZhBadge")}</span>
          <span class={settings.showMissingZhBadge ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showMissingZhBadge ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({
              descriptionLines: cycle(
                ["2-lines", "1-line", "hidden"] as const,
                settings.descriptionLines,
              ),
            });
          }}
        >
          <span>{t(locale, "settings.descriptionLines")}</span>
          <span class="mc-opt-accent">{descLinesLabel(settings.descriptionLines)}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({
              translatedDesc: cycle(["always", "hover", "off"] as const, settings.translatedDesc),
            });
          }}
        >
          <span>{t(locale, "settings.translatedDesc")}</span>
          <span class="mc-opt-accent">{translatedDescLabel(settings.translatedDesc)}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showVersion")}
        >
          <span>{t(locale, "settings.showVersion")}</span>
          <span class={settings.showVersion ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showVersion ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showSideBadges")}
        >
          <span>{t(locale, "settings.showSideBadges")}</span>
          <span class={settings.showSideBadges ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showSideBadges ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showCategories")}
        >
          <span>{t(locale, "settings.showCategories")}</span>
          <span class={settings.showCategories ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showCategories ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => toggleBool("showFilenames")}
        >
          <span>{t(locale, "settings.showFilenames")}</span>
          <span class={settings.showFilenames ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showFilenames ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({
              platformLinksVisibility: cycle(
                ["always", "hover", "hidden"] as const,
                settings.platformLinksVisibility,
              ),
            });
          }}
        >
          <span>{t(locale, "settings.platformLinks")}</span>
          <span class="mc-opt-accent">{platformLinksLabel(settings.platformLinksVisibility)}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          disabled={settings.platformLinksVisibility === "hidden"}
          onclick={() => toggleBool("showSearchFallbacks")}
        >
          <span>{t(locale, "settings.showSearchFallbacks")}</span>
          <span class={settings.showSearchFallbacks ? "mc-opt-on" : "mc-opt-off"}>
            {t(locale, settings.showSearchFallbacks ? "minecraft.optOn" : "minecraft.optOff")}
          </span>
        </button>
      </div>
    {:else if section === "companion"}
      <McOptionsCompanionPanel {store} />
    {:else}
      <h2 class="mc-opt-section-title">{t(locale, "settings.subKeybindingsGlobal")}</h2>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutPalette")}</span>
        <span class="mc-opt-key-cap">{paletteShortcutLabel(isMac)}</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutSearch")}</span>
        <span class="mc-opt-key-cap">/</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutEsc")}</span>
        <span class="mc-opt-key-cap">Esc</span>
      </div>

      <h2 class="mc-opt-section-title mc-opt-section-spaced">
        {t(locale, "settings.subKeybindingsPalette")}
      </h2>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutHintColon")}</span>
        <span class="mc-opt-key-cap">:</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutTabFill")}</span>
        <span class="mc-opt-key-cap">Tab</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutArrows")}</span>
        <span class="mc-opt-key-cap">↑ / ↓</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutEnter")}</span>
        <span class="mc-opt-key-cap">Enter</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutDeleteUnit")}</span>
        <span class="mc-opt-key-cap">{deleteUnitShortcutLabel(isMac)}</span>
      </div>
      <div class="mc-opt-key-row">
        <span>{t(locale, "settings.shortcutUndoRedo")}</span>
        <span class="mc-opt-key-cap">{undoRedoShortcutLabel(isMac)}</span>
      </div>
    {/if}
  </McScrollBox>

  <div class="mc-dialog-footer">
    <button
      type="button"
      class="mc-btn mc-opt-footer-btn"
      onclick={() => {
        open = false;
        store.resetSettings();
        companionState.reset();
        store.showToast(t(locale, "minecraft.optResetDone"));
      }}
    >
      {t(locale, "settings.resetButton")}
    </button>
    <button
      type="button"
      class="mc-btn mc-opt-footer-btn"
      onclick={() => {
        open = false;
      }}
    >
      {t(locale, "minecraft.done")}
    </button>
  </div>
</dialog>
