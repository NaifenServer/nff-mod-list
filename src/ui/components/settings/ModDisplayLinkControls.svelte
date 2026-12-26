<script lang="ts">
  import type { PlatformLinksVisibility } from "../../../domain/userSettings.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import * as Select from "../../shadcn/lib/select.js";
  import { Switch } from "../../shadcn/lib/switch.js";
  import SettingsRow from "./SettingsRow.svelte";

  let { store, compact }: { store: CatalogStore; compact: boolean } = $props();
</script>

<div class="divide-y divide-border rounded-xl border bg-card/50">
  <SettingsRow label={t(store.locale, "settings.platformLinks")} {compact}>
    <Select.Root
      type="single"
      value={store.settings.platformLinksVisibility}
      onValueChange={(v) =>
      store.updateSettings({ platformLinksVisibility: v as PlatformLinksVisibility })}
    >
      <Select.Trigger
        size={compact ? "sm" : "default"}
        class="w-32"
        aria-label={t(store.locale, "settings.platformLinks")}
      >
        <span>
          {
            store.settings.platformLinksVisibility === "always"
            ? t(store.locale, "settings.linksAlways")
            : store.settings.platformLinksVisibility === "hidden"
              ? t(store.locale, "settings.linksHidden")
              : t(store.locale, "settings.linksOnHover")
          }
        </span>
      </Select.Trigger>
      <Select.Content>
        <Select.Item value="always" label={t(store.locale, "settings.linksAlways")} />
        <Select.Item value="hover" label={t(store.locale, "settings.linksOnHover")} />
        <Select.Item value="hidden" label={t(store.locale, "settings.linksHidden")} />
      </Select.Content>
    </Select.Root>
  </SettingsRow>

  <SettingsRow
    label={t(store.locale, "settings.showSearchFallbacks")}
    description={t(store.locale, "settings.showSearchFallbacksHelp")}
    {compact}
    dimmed={store.settings.platformLinksVisibility === "hidden"}
  >
    <Switch
      disabled={store.settings.platformLinksVisibility === "hidden"}
      checked={store.settings.showSearchFallbacks}
      onCheckedChange={(v) => store.updateSettings({ showSearchFallbacks: v })}
      aria-label={t(store.locale, "settings.showSearchFallbacks")}
    />
  </SettingsRow>
</div>
