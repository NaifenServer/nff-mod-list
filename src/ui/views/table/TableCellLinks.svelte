<script lang="ts">
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import PlatformLinks from "../../components/PlatformLinks.svelte";

  let {
    mod,
    locale,
    showSearchFallbacks = true,
  }: {
    mod: ModItem;
    locale: Locale;
    showSearchFallbacks?: boolean;
  } = $props();
</script>

<PlatformLinks {mod} {locale} {showSearchFallbacks} compact />
