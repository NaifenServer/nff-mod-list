<script lang="ts">
  import type {
    CompanionArmModel,
    CompanionBehavior,
    CompanionSize,
    CompanionSkinPreset,
  } from "../../../domain/userSettings.js";
  import { type MessageKey, t, tp } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    compileAnimationPack,
    filterPlayableAnimations,
    MAX_ANIMATION_FILE_BYTES,
    serializeDefaultAnimationPack,
  } from "../../companion/animation/compiler.js";
  import { parseUploadedSkinFile } from "../../companion/skin/canvas.js";
  import { companionState } from "../../companion/state.svelte.js";
  import { Button } from "../../shadcn/lib/button.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "../settings/SettingsRow.svelte";

  let { store }: { store: CatalogStore } = $props();

  let skinFileInputRef = $state<HTMLInputElement | null>(null);
  let animFileInputRef = $state<HTMLInputElement | null>(null);

  const skinPresetLabelKeys: Record<CompanionSkinPreset, MessageKey> = {
    naifen: "settings.companionPresetNaifen",
    steve: "settings.companionPresetSteve",
    alex: "settings.companionPresetAlex",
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
    const persisted = companionState.setCustomSkin(result.dataUrl, result.detectedModel);
    if (!persisted) {
      store.showToast(t(store.locale, "companion.skinSaveFailed"), "error");
      return;
    }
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
    if (file.size > MAX_ANIMATION_FILE_BYTES) {
      store.showToast(t(store.locale, "companion.animErrorTooLarge"), "error");
      return;
    }
    try {
      const text = await file.text();
      const parsed: unknown = JSON.parse(text);
      const imported = filterPlayableAnimations(compileAnimationPack(parsed));
      const uniqueClips = new Set(Object.values(imported));
      if (uniqueClips.size === 0) {
        store.showToast(t(store.locale, "companion.animErrorInvalid"), "error");
        return;
      }
      companionState.setCustomAnimPack(imported);
      store.showToast(
        tp(store.locale, "companion.animLoaded", uniqueClips.size, { name: file.name }),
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
</script>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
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
  <h3 class="text-xs font-medium text-foreground select-none">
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
          <Select.Item value="naifen" label={t(store.locale, "settings.companionPresetNaifen")} />
          <Select.Item value="steve" label={t(store.locale, "settings.companionPresetSteve")} />
          <Select.Item value="alex" label={t(store.locale, "settings.companionPresetAlex")} />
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
          <Select.Item value="auto" label={t(store.locale, "settings.companionArmsAuto")} />
          <Select.Item value="classic" label={t(store.locale, "settings.companionArmsClassic")} />
          <Select.Item value="slim" label={t(store.locale, "settings.companionArmsSlim")} />
        </Select.Content>
      </Select.Root>
    </SettingsRow>
  </div>
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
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
        onValueChange={(v) => store.updateSettings({ companionSize: v as CompanionSize })}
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
          <Select.Item value="small" label={t(store.locale, "settings.companionSizeSmall")} />
          <Select.Item value="medium" label={t(store.locale, "settings.companionSizeMedium")} />
          <Select.Item value="large" label={t(store.locale, "settings.companionSizeLarge")} />
          <Select.Item value="xlarge" label={t(store.locale, "settings.companionSizeXlarge")} />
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
  <h3 class="text-xs font-medium text-foreground select-none">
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
          <Select.Item value="calm" label={t(store.locale, "settings.companionBehaviorCalm")} />
          <Select.Item value="still" label={t(store.locale, "settings.companionBehaviorStill")} />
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
  <h3 class="text-xs font-medium text-foreground select-none">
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
