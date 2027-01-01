<script lang="ts">
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { resolveModDisplayGroupHeading } from "../../shared/settingsCatalog.js";
  import ModDisplayControlGroup from "./ModDisplayControlGroup.svelte";

  let { store }: { store: CatalogStore } = $props();
</script>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {resolveModDisplayGroupHeading(store.locale, "naming")}
  </h3>
  <ModDisplayControlGroup {store} group="naming" compact={false} />
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {resolveModDisplayGroupHeading(store.locale, "elements")}
  </h3>
  <ModDisplayControlGroup {store} group="elements" compact={false} />
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground select-none">
    {resolveModDisplayGroupHeading(store.locale, "links")}
  </h3>
  <ModDisplayControlGroup {store} group="links" compact={false} />
</section>
