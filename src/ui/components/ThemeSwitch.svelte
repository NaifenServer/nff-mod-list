<script lang="ts">
  import { Monitor, Moon, Sun } from "@lucide/svelte";
  import type { Locale, ThemeMode } from "../../domain/schema.js";
  import { translateTheme } from "../../i18n/index.js";
  import { Button } from "../shadcn/button/index.js";

  let {
    theme,
    locale,
    onCycle,
  }: {
    theme: ThemeMode;
    locale: Locale;
    onCycle: () => void;
  } = $props();

  const tooltip = $derived(translateTheme(theme, locale));
</script>

<Button
  variant="outline"
  size="icon-sm"
  onclick={onCycle}
  aria-label={tooltip}
  data-tooltip={tooltip}
  data-tooltip-side="bottom"
>
  {#if theme === "light"}
    <Sun />
  {:else if theme === "dark"}
    <Moon />
  {:else}
    <Monitor />
  {/if}
</Button>
