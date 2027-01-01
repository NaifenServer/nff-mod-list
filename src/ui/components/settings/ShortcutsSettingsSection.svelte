<script lang="ts">
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import {
    deleteUnitShortcutLabel,
    paletteShortcutLabel,
    undoRedoShortcutLabel,
  } from "../../shared/shortcutLabels.js";
  import SettingsRow from "./SettingsRow.svelte";

  let { store }: { store: CatalogStore } = $props();

  const isMac = isMacPlatform();
</script>

{#snippet shortcutRow(label: string, keyLabel: string)}
  <SettingsRow {label}>
    <kbd
      class="rounded border bg-muted px-2 py-0.5 font-mono font-mono-trim text-[0.6875rem] text-muted-foreground"
    >
      {keyLabel}
    </kbd>
  </SettingsRow>
{/snippet}

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subKeybindingsGlobal")}
  </h3>
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    {@render shortcutRow(t(store.locale, "settings.shortcutPalette"), paletteShortcutLabel(isMac))}
    {@render shortcutRow(t(store.locale, "settings.shortcutSearch"), "/")}
    {@render shortcutRow(t(store.locale, "settings.shortcutEsc"), "Esc")}
  </div>
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subKeybindingsPalette")}
  </h3>
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    {@render shortcutRow(t(store.locale, "settings.shortcutHintColon"), ":")}
    {@render shortcutRow(t(store.locale, "settings.shortcutTabFill"), "Tab")}
    {@render shortcutRow(t(store.locale, "settings.shortcutArrows"), "↑ / ↓")}
    {@render shortcutRow(t(store.locale, "settings.shortcutEnter"), "Enter")}
    {@render shortcutRow(
      t(store.locale, "settings.shortcutDeleteUnit"),
      deleteUnitShortcutLabel(isMac),
    )}
    {@render shortcutRow(
      t(store.locale, "settings.shortcutUndoRedo"),
      undoRedoShortcutLabel(isMac),
    )}
  </div>
</section>
