<script lang="ts">
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import ModDisplayElementControls from "./ModDisplayElementControls.svelte";
  import ModDisplayLinkControls from "./ModDisplayLinkControls.svelte";
  import ModDisplayNamingControls from "./ModDisplayNamingControls.svelte";

  let { store }: { store: CatalogStore } = $props();
</script>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subNamingDesc")}
  </h3>
  <ModDisplayNamingControls {store} compact={false} />
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subRowElements")}
  </h3>
  <ModDisplayElementControls {store} compact={false} />
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {t(store.locale, "settings.subPlatformLinks")}
  </h3>
  <ModDisplayLinkControls {store} compact={false} />
</section>
