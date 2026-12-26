<script lang="ts">
  import type { DescriptionLines, TranslatedDescMode } from "../../../domain/userSettings.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "./SettingsRow.svelte";

  let { store, compact }: { store: CatalogStore; compact: boolean } = $props();
</script>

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
    description={store.settings.translatedDesc === "hover"
    ? t(store.locale, "settings.translatedDescHoverHelp")
    : t(store.locale, "settings.translatedDescHelp")}
    {compact}
  >
    <Select.Root
      type="single"
      value={store.settings.translatedDesc}
      onValueChange={(v) => {
        store.updateSettings({ translatedDesc: v as TranslatedDescMode });
      }}
    >
      <Select.Trigger
        size={compact ? "sm" : "default"}
        class="w-32"
        aria-label={t(store.locale, "settings.translatedDesc")}
      >
        <span>
          {
            store.settings.translatedDesc === "off"
            ? t(store.locale, "settings.translatedOff")
            : store.settings.translatedDesc === "always"
              ? t(store.locale, "settings.translatedAlways")
              : t(store.locale, "settings.translatedHover")
          }
        </span>
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="always" label={t(store.locale, "settings.translatedAlways")} />
        <Select.Item value="hover" label={t(store.locale, "settings.translatedHover")} />
        <Select.Item value="off" label={t(store.locale, "settings.translatedOff")} />
      </Select.Content>
    </Select.Root>
  </SettingsRow>
</div>
