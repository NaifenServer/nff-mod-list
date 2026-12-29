<script lang="ts">
  import type {
    CompanionArmModel,
    CompanionBehavior,
    CompanionSize,
    CompanionSkinPreset,
  } from "../../../domain/userSettings.js";
  import { t, tp } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    compileAnimationPack,
    filterPlayableAnimations,
    MAX_ANIMATION_FILE_BYTES,
    serializeDefaultAnimationPack,
  } from "../../companion/animation/compiler.js";
  import { parseUploadedSkinFile } from "../../companion/skin/canvas.js";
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

  function skinLabel(preset: CompanionSkinPreset): string {
    if (preset === "steve") return t(locale, "settings.companionPresetSteve");
    if (preset === "alex") return t(locale, "settings.companionPresetAlex");
    return t(locale, "settings.companionPresetNaifen");
  }

  function armLabel(model: CompanionArmModel): string {
    if (model === "classic") return t(locale, "settings.companionArmsClassic");
    if (model === "slim") return t(locale, "settings.companionArmsSlim");
    return t(locale, "settings.companionArmsAuto");
  }

  function sizeLabel(size: CompanionSize): string {
    if (size === "small") return t(locale, "settings.companionSizeSmall");
    if (size === "large") return t(locale, "settings.companionSizeLarge");
    if (size === "xlarge") return t(locale, "settings.companionSizeXlarge");
    return t(locale, "settings.companionSizeMedium");
  }

  function behaviorLabel(behavior: CompanionBehavior): string {
    if (behavior === "calm") return t(locale, "settings.companionBehaviorCalm");
    if (behavior === "still") return t(locale, "settings.companionBehaviorStill");
    return t(locale, "settings.companionBehaviorActive");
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
    const result = await parseUploadedSkinFile(file);
    if (!result.ok) {
      if (result.reason === "too-large") {
        store.showToast(t(locale, "companion.skinErrorTooLarge"), "error");
      } else if (result.reason === "invalid-dimensions") {
        store.showToast(
          t(locale, "companion.skinErrorDimensions", {
            width: result.width ?? 0,
            height: result.height ?? 0,
          }),
          "error",
        );
      } else if (result.reason === "not-png") {
        store.showToast(t(locale, "companion.skinErrorNotPng"), "error");
      } else {
        store.showToast(t(locale, "companion.skinErrorDecode"), "error");
      }
      return;
    }
    const persisted = companionState.setCustomSkin(result.dataUrl, result.detectedModel);
    if (!persisted) {
      store.showToast(t(locale, "companion.skinSaveFailed"), "error");
      return;
    }
    const modelLabel = t(
      locale,
      result.detectedModel === "slim"
        ? "settings.companionArmsSlim"
        : "settings.companionArmsClassic",
    );
    store.showToast(t(locale, "companion.skinApplied", { name: file.name, model: modelLabel }));
  }

  async function handleAnimUpload(event: Event): Promise<void> {
    const input = event.currentTarget as HTMLInputElement;
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    if (file.size > MAX_ANIMATION_FILE_BYTES) {
      store.showToast(t(locale, "companion.animErrorTooLarge"), "error");
      return;
    }
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const imported = filterPlayableAnimations(compileAnimationPack(parsed));
      const uniqueClips = new Set(Object.values(imported));
      if (uniqueClips.size === 0) {
        store.showToast(t(locale, "companion.animErrorInvalid"), "error");
        return;
      }
      companionState.setCustomAnimPack(imported);
      store.showToast(
        tp(locale, "companion.animLoaded", uniqueClips.size, { name: file.name }),
      );
    } catch {
      store.showToast(t(locale, "companion.animErrorParse"), "error");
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
    store.showToast(t(locale, "companion.animExported"));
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
    <span class="mc-opt-accent">{skinLabel(settings.companionSkinPreset)}</span>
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
    <span class="mc-opt-accent">{armLabel(settings.companionArmModel)}</span>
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
    <span class="mc-opt-accent">{sizeLabel(settings.companionSize)}</span>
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
    <span class="mc-opt-accent">{behaviorLabel(settings.companionBehavior)}</span>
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
        {
          t(
            locale,
            companionState.detectedArmModel === "slim"
              ? "settings.companionDetectedSlim"
              : "settings.companionDetectedClassic",
          )
        }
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
