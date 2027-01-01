<script lang="ts">
  import type {
    CompanionArmModel,
    CompanionBehavior,
    CompanionSize,
    CompanionSkinPreset,
  } from "../../../domain/userSettings.js";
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
  } from "../../companion/assets.js";
  import { companionState } from "../../companion/state.svelte.js";
  import { Button } from "../../shadcn/lib/button.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "../settings/SettingsRow.svelte";

  let { store }: { store: CatalogStore } = $props();

  let skinFileInputRef = $state<HTMLInputElement | null>(null);
  let animFileInputRef = $state<HTMLInputElement | null>(null);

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
            {skinLabel(store.locale, store.settings.companionSkinPreset)}
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="naifen" label={skinLabel(store.locale, "naifen")} />
          <Select.Item value="steve" label={skinLabel(store.locale, "steve")} />
          <Select.Item value="alex" label={skinLabel(store.locale, "alex")} />
        </Select.Content>
      </Select.Root>
    </SettingsRow>

    <SettingsRow
      label={t(store.locale, "settings.companionCustomSkin")}
      description={t(store.locale, "settings.companionCustomSkinHelp")}
      badge={companionState.customSkinDataUrl && companionState.detectedArmModel
      ? detectedArmLabel(store.locale, companionState.detectedArmModel)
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
            {armLabel(store.locale, store.settings.companionArmModel)}
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="auto" label={armLabel(store.locale, "auto")} />
          <Select.Item value="classic" label={armLabel(store.locale, "classic")} />
          <Select.Item value="slim" label={armLabel(store.locale, "slim")} />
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
            {sizeLabel(store.locale, store.settings.companionSize)}
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="small" label={sizeLabel(store.locale, "small")} />
          <Select.Item value="medium" label={sizeLabel(store.locale, "medium")} />
          <Select.Item value="large" label={sizeLabel(store.locale, "large")} />
          <Select.Item value="xlarge" label={sizeLabel(store.locale, "xlarge")} />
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
            {behaviorLabel(store.locale, store.settings.companionBehavior)}
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="active" label={behaviorLabel(store.locale, "active")} />
          <Select.Item value="calm" label={behaviorLabel(store.locale, "calm")} />
          <Select.Item value="still" label={behaviorLabel(store.locale, "still")} />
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
