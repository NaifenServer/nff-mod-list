<script lang="ts">
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { isMacPlatform } from "../../shared/platform.js";
  import { resolveSettingsShortcuts } from "../../shared/settingsCatalog.js";
  import SettingsRow from "./SettingsRow.svelte";

  let { store }: { store: CatalogStore } = $props();

  const isMac = isMacPlatform();
  const shortcutSections = $derived(resolveSettingsShortcuts(store.locale, isMac));
</script>

{#each shortcutSections as section (section.id)}
  <section class="space-y-2">
    <h3 class="text-xs font-medium text-foreground select-none">
      {section.title}
    </h3>
    <div class="divide-y divide-border rounded-xl border bg-card/50">
      {#each section.rows as row (row.id)}
        <SettingsRow label={row.label}>
          <kbd
            class="rounded border bg-muted px-2 py-0.5 font-mono font-mono-trim text-[0.6875rem] text-muted-foreground"
          >
            {row.keyLabel}
          </kbd>
        </SettingsRow>
      {/each}
    </div>
  </section>
{/each}
