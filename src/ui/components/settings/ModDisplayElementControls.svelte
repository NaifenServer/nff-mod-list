<script lang="ts">
  import type { ListDensity } from "../../../domain/userSettings.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "./SettingsRow.svelte";

  let { store, compact }: { store: CatalogStore; compact: boolean } = $props();
</script>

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
