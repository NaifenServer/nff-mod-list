<script lang="ts">
  import { tick } from "svelte";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { resetCompanionPreferences } from "../../companion/preferences.js";
  import { memoizeAsync, prefetchQuietly } from "../../shared/lazyPrefetch.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import {
    applyModDisplaySelectValue,
    isModDisplayControlDisabled,
    LANGUAGE_OPTIONS,
    MOD_DISPLAY_CONTROLS,
    MOTION_MODE_OPTIONS,
    nextModDisplaySelectValue,
    nextSettingsChoiceValue,
    nextViewId,
    resolveKeyboardShortcutsLabel,
    resolveLanguageLabel,
    resolveModDisplayControlLabel,
    resolveModDisplaySelectValueLabel,
    resolveMotionModeLabel,
    resolveOnOffLabel,
    resolveSettingsSectionLabel,
    resolveSettingsShortcuts,
    resolveViewLabel,
    SETTINGS_SECTIONS,
    toggleModDisplayControl,
    type SettingsSectionId,
  } from "../../shared/settingsCatalog.js";
  import { attachDialogLightDismiss } from "../../views/minecraft/dialogLightDismiss.js";
  import McScrollBox from "./McScrollBox.svelte";

  type McOptionsCompanionPanelComponent =
    typeof import("./McOptionsCompanionPanel.svelte").default;

  let {
    open = $bindable(false),
    section = $bindable<SettingsSectionId>("general"),
    store,
    ensureCompanionState,
    onLoadError,
    onOpenExport,
  }: {
    open: boolean;
    section?: SettingsSectionId;
    store: CatalogStore;
    ensureCompanionState?: () => Promise<void>;
    onLoadError?: (err: unknown) => void;
    onOpenExport: (format: "text" | "markdown") => void;
  } = $props();

  let dialogEl = $state<HTMLDialogElement | null>(null);
  let navEl = $state<HTMLDivElement | null>(null);
  let CompanionPanelComponent = $state<McOptionsCompanionPanelComponent | null>(null);
  const isMac = isMacPlatform();
  const locale = $derived(store.locale);
  const settings = $derived(store.settings);
  const shortcutSections = $derived(resolveSettingsShortcuts(locale, isMac));

  const ensureCompanionPanel = memoizeAsync(async () => {
    const [module] = await Promise.all([
      import("./McOptionsCompanionPanel.svelte"),
      ensureCompanionState?.() ?? Promise.resolve(),
    ]);
    CompanionPanelComponent = module.default;
  });

  function warmSection(id: SettingsSectionId): void {
    if (id === "companion") prefetchQuietly(ensureCompanionPanel);
  }

  const sections = SETTINGS_SECTIONS;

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

  $effect(() => {
    if (!open) return;
    if (section === "companion" && !CompanionPanelComponent) {
      void ensureCompanionPanel().catch((err) => onLoadError?.(err));
    }
  });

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
          onpointerenter={() => warmSection(sec.id)}
          onfocus={() => warmSection(sec.id)}
          onkeydown={handleNavKeydown}
        >
          {resolveSettingsSectionLabel(locale, sec.id)}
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
            store.setLocale(nextSettingsChoiceValue(LANGUAGE_OPTIONS, locale));
          }}
        >
          <span>{t(locale, "settings.language")}</span>
          <span class="mc-opt-accent">
            {resolveLanguageLabel(locale, locale)}
          </span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({ keyboardShortcuts: !settings.keyboardShortcuts });
          }}
        >
          <span>{resolveKeyboardShortcutsLabel(locale)}</span>
          <span class={settings.keyboardShortcuts ? "mc-opt-on" : "mc-opt-off"}>
            {resolveOnOffLabel(locale, settings.keyboardShortcuts)}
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
          <span class="mc-opt-accent">
            {resolveSettingsSectionLabel(locale, "shortcuts")}
          </span>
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
          disabled
        >
          <span>{t(locale, "settings.subTheme")}</span>
          <span class="mc-opt-accent">{t(locale, "minecraft.themeDarkOnly")}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            const next = nextViewId(store.view);
            if (next !== "minecraft") open = false;
            store.setView(next);
          }}
        >
          <span>{t(locale, "minecraft.optCurrentView")}</span>
          <span class="mc-opt-accent">{resolveViewLabel(locale, store.view)}</span>
        </button>
        <button
          type="button"
          class="mc-btn mc-opt-cycle-btn"
          onclick={() => {
            store.updateSettings({
              motionMode: nextSettingsChoiceValue(MOTION_MODE_OPTIONS, settings.motionMode),
            });
          }}
        >
          <span>{t(locale, "settings.motionMode")}</span>
          <span class="mc-opt-accent">
            {resolveMotionModeLabel(locale, settings.motionMode)}
          </span>
        </button>
      </div>
    {:else if section === "display"}
      <div class="mc-opt-grid">
        {#each MOD_DISPLAY_CONTROLS as control (control.id)}
          {@const disabled = isModDisplayControlDisabled(control, settings)}
          {#if control.kind === "toggle"}
            {@const checked = settings[control.setting]}
            <button
              type="button"
              class="mc-btn mc-opt-cycle-btn"
              {disabled}
              onclick={() => store.updateSettings(toggleModDisplayControl(control, settings))}
            >
              <span>{resolveModDisplayControlLabel(locale, control)}</span>
              <span class={checked ? "mc-opt-on" : "mc-opt-off"}>
                {resolveOnOffLabel(locale, checked)}
              </span>
            </button>
          {:else}
            <button
              type="button"
              class="mc-btn mc-opt-cycle-btn"
              {disabled}
              onclick={() =>
              store.updateSettings(
                applyModDisplaySelectValue(control, nextModDisplaySelectValue(control, settings)),
              )}
            >
              <span>{resolveModDisplayControlLabel(locale, control)}</span>
              <span class="mc-opt-accent">
                {resolveModDisplaySelectValueLabel(locale, control, settings)}
              </span>
            </button>
          {/if}
        {/each}
      </div>
    {:else if section === "companion"}
      {#if CompanionPanelComponent}
        <CompanionPanelComponent {store} />
      {/if}
    {:else}
      {#each shortcutSections as shortcutSection, index (shortcutSection.id)}
        <h2
          class={index === 0
          ? "mc-opt-section-title"
          : "mc-opt-section-title mc-opt-section-spaced"}
        >
          {shortcutSection.title}
        </h2>
        {#each shortcutSection.rows as row (row.id)}
          <div class="mc-opt-key-row">
            <span>{row.label}</span>
            <span class="mc-opt-key-cap">{row.keyLabel}</span>
          </div>
        {/each}
      {/each}
    {/if}
  </McScrollBox>

  <div class="mc-dialog-footer">
    <button
      type="button"
      class="mc-btn mc-opt-footer-btn"
      onclick={() => {
        open = false;
        store.resetSettings();
        resetCompanionPreferences();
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
