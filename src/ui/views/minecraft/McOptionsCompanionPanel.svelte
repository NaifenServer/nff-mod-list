<script lang="ts">
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    armLabel,
    behaviorLabel,
    detectedArmLabel,
    exportCompanionAnimationPack,
    importCompanionAnimationPack,
    sizeLabel,
    skinLabel,
    uploadCompanionSkin,
  } from "../../companion/assets/index.js";
  import { companionState } from "../../companion/state.svelte.js";

  let { store }: { store: CatalogStore } = $props();

  let skinFileInputRef = $state<HTMLInputElement | null>(null);
  let animFileInputRef = $state<HTMLInputElement | null>(null);

  const locale = $derived(store.locale);
  const settings = $derived(store.settings);
  const enabled = $derived(settings.companionEnabled);

  function cycle<T>(list: readonly T[], current: T): T {
    const idx = list.indexOf(current);
    return list[(idx + 1) % list.length];
  }

  function toggleBool(
    key:
      | "companionEnabled"
      | "companionShowEmotes"
      | "companionShowShadow"
      | "companionDraggable"
      | "companionLookAtCursor"
      | "companionScrollReact",
  ): void {
    store.updateSettings({ [key]: !settings[key] });
  }

  async function handleSkinUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    await uploadCompanionSkin(file, companionState, store);
  }

  async function handleAnimUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    await importCompanionAnimationPack(file, companionState, store);
  }

  function handleExportAnimPack(): void {
    exportCompanionAnimationPack(store);
  }
</script>

<div class="mc-opt-grid">
  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    onclick={() => toggleBool("companionEnabled")}
  >
    <span>{t(locale, "settings.companionEnabled")}</span>
    <span class={enabled ? "mc-opt-on" : "mc-opt-off"}>
      {t(locale, enabled ? "minecraft.optOn" : "minecraft.optOff")}
    </span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => {
      companionState.clearCustomSkin();
      store.updateSettings({
        companionSkinPreset: cycle(
          ["naifen", "steve", "alex"] as const,
          settings.companionSkinPreset,
        ),
      });
    }}
  >
    <span>{t(locale, "settings.companionPreset")}</span>
    <span class="mc-opt-accent">{skinLabel(locale, settings.companionSkinPreset)}</span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => {
      store.updateSettings({
        companionArmModel: cycle(
          ["auto", "classic", "slim"] as const,
          settings.companionArmModel,
        ),
      });
    }}
  >
    <span>{t(locale, "settings.companionArms")}</span>
    <span class="mc-opt-accent">{armLabel(locale, settings.companionArmModel)}</span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => {
      store.updateSettings({
        companionSize: cycle(
          ["small", "medium", "large", "xlarge"] as const,
          settings.companionSize,
        ),
      });
    }}
  >
    <span>{t(locale, "settings.companionSize")}</span>
    <span class="mc-opt-accent">{sizeLabel(locale, settings.companionSize)}</span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => {
      store.updateSettings({
        companionBehavior: cycle(
          ["active", "calm", "still"] as const,
          settings.companionBehavior,
        ),
      });
    }}
  >
    <span>{t(locale, "settings.companionBehavior")}</span>
    <span class="mc-opt-accent">{behaviorLabel(locale, settings.companionBehavior)}</span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => toggleBool("companionShowEmotes")}
  >
    <span>{t(locale, "settings.companionShowEmotes")}</span>
    <span class={settings.companionShowEmotes ? "mc-opt-on" : "mc-opt-off"}>
      {t(locale, settings.companionShowEmotes ? "minecraft.optOn" : "minecraft.optOff")}
    </span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => toggleBool("companionShowShadow")}
  >
    <span>{t(locale, "settings.companionShowShadow")}</span>
    <span class={settings.companionShowShadow ? "mc-opt-on" : "mc-opt-off"}>
      {t(locale, settings.companionShowShadow ? "minecraft.optOn" : "minecraft.optOff")}
    </span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => toggleBool("companionDraggable")}
  >
    <span>{t(locale, "settings.companionDraggable")}</span>
    <span class={settings.companionDraggable ? "mc-opt-on" : "mc-opt-off"}>
      {t(locale, settings.companionDraggable ? "minecraft.optOn" : "minecraft.optOff")}
    </span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => toggleBool("companionLookAtCursor")}
  >
    <span>{t(locale, "settings.companionLookAtCursor")}</span>
    <span class={settings.companionLookAtCursor ? "mc-opt-on" : "mc-opt-off"}>
      {t(locale, settings.companionLookAtCursor ? "minecraft.optOn" : "minecraft.optOff")}
    </span>
  </button>

  <button
    type="button"
    class="mc-btn mc-opt-cycle-btn"
    disabled={!enabled}
    onclick={() => toggleBool("companionScrollReact")}
  >
    <span>{t(locale, "settings.companionScrollReact")}</span>
    <span class={settings.companionScrollReact ? "mc-opt-on" : "mc-opt-off"}>
      {t(locale, settings.companionScrollReact ? "minecraft.optOn" : "minecraft.optOff")}
    </span>
  </button>
</div>

<div class="mc-opt-action-row">
  <div class="mc-opt-action-label">
    <span>{t(locale, "settings.companionCustomSkin")}</span>
    {#if companionState.customSkinDataUrl && companionState.detectedArmModel}
      <span class="mc-opt-accent mc-opt-detected">
        {detectedArmLabel(locale, companionState.detectedArmModel)}
      </span>
    {/if}
  </div>
  <div class="mc-opt-action-btns">
    <input
      bind:this={skinFileInputRef}
      type="file"
      accept="image/png"
      class="mc-hidden-input"
      onchange={handleSkinUpload}
    />
    <button
      type="button"
      class="mc-btn mc-opt-action-btn"
      disabled={!enabled}
      onclick={() => {
        skinFileInputRef?.click();
      }}
    >
      {t(locale, "settings.companionUploadSkin")}
    </button>
    {#if companionState.customSkinDataUrl}
      <button
        type="button"
        class="mc-btn mc-opt-action-btn"
        disabled={!enabled}
        onclick={() => {
          companionState.clearCustomSkin();
          store.showToast(t(locale, "companion.skinReset"));
        }}
      >
        {t(locale, "settings.companionResetSkin")}
      </button>
    {/if}
  </div>
</div>

<div class="mc-opt-action-row">
  <div class="mc-opt-action-label">
    <span>{t(locale, "settings.companionAnimPack")}</span>
  </div>
  <div class="mc-opt-action-btns">
    <input
      bind:this={animFileInputRef}
      type="file"
      accept=".json, application/json"
      class="mc-hidden-input"
      onchange={handleAnimUpload}
    />
    <button
      type="button"
      class="mc-btn mc-opt-action-btn"
      disabled={!enabled}
      onclick={() => {
        animFileInputRef?.click();
      }}
    >
      {t(locale, "settings.companionUploadAnim")}
    </button>
    <button
      type="button"
      class="mc-btn mc-opt-action-btn"
      disabled={!enabled}
      onclick={handleExportAnimPack}
    >
      {t(locale, "settings.companionExportAnim")}
    </button>
    {#if companionState.customAnimClips}
      <button
        type="button"
        class="mc-btn mc-opt-action-btn"
        disabled={!enabled}
        onclick={() => {
          companionState.clearCustomAnimPack();
          store.showToast(t(locale, "companion.animReset"));
        }}
      >
        {t(locale, "settings.companionResetAnim")}
      </button>
    {/if}
  </div>
</div>
