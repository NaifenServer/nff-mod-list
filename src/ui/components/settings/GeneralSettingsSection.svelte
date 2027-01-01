<script lang="ts">
  import { Languages, RotateCcw } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import {
    LANGUAGE_OPTIONS,
    resolveKeyboardShortcutsLabel,
    resolveLanguageLabel,
    resolveSettingsChoiceLabel,
  } from "../../shared/settingsCatalog.js";
  import { resetCompanionPreferences } from "../../companion/preferences.js";
  import { Button } from "../../shadcn/lib/button.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "./SettingsRow.svelte";

  let { store, onShowShortcuts }: { store: CatalogStore; onShowShortcuts: () => void } = $props();
</script>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subLanguage")}
  </h3>
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <SettingsRow label={t(store.locale, "settings.language")}>
      <Select.Root
        type="single"
        value={store.locale}
        onValueChange={(v) => store.setLocale(v as Locale)}
      >
        <Select.Trigger class="w-32" aria-label={t(store.locale, "settings.language")}>
          <Languages class="size-3.5 text-muted-foreground" aria-hidden="true" />
          <span>{resolveLanguageLabel(store.locale, store.locale)}</span>
        </Select.Trigger>
        <Select.Content>
          {#each LANGUAGE_OPTIONS as option (option.value)}
            <Select.Item
              value={option.value}
              label={resolveSettingsChoiceLabel(store.locale, option)}
            />
          {/each}
        </Select.Content>
      </Select.Root>
    </SettingsRow>
  </div>
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subFeatures")}
  </h3>
  <div class="rounded-xl border bg-card/50 px-4 py-3">
    <div class="flex items-center justify-between gap-4">
      <div class="space-y-1 select-none">
        <div class="text-xs font-medium text-foreground">
          {resolveKeyboardShortcutsLabel(store.locale)}
        </div>
        <button
          type="button"
          onclick={onShowShortcuts}
          class="text-[0.6875rem] font-medium text-muted-foreground underline underline-offset-4 hover:text-foreground cursor-pointer select-none"
        >
          {t(store.locale, "settings.showShortcuts")}
        </button>
      </div>
      <Switch
        checked={store.settings.keyboardShortcuts}
        onCheckedChange={(v) => store.updateSettings({ keyboardShortcuts: v })}
        aria-label={resolveKeyboardShortcutsLabel(store.locale)}
      />
    </div>
  </div>
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subReset")}
  </h3>
  <div class="rounded-xl border bg-card/50 px-4 py-3">
    <div class="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
      <div class="min-w-0 space-y-0.5">
        <div class="text-xs font-medium text-foreground select-none">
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
          resetCompanionPreferences();
        }}
      >
        <RotateCcw aria-hidden="true" />
        <span>{t(store.locale, "settings.resetButton")}</span>
      </Button>
    </div>
  </div>
</section>
