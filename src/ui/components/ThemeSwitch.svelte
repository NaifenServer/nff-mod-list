<script lang="ts">
  import { Monitor, Moon, Sun } from "@lucide/svelte";
  import type { ThemeMode } from "../../domain/schema.js";
  import { Button } from "../shadcn/button/index.js";

  let {
    theme,
    onCycle,
  }: {
    theme: ThemeMode;
    onCycle: () => void;
  } = $props();

  const labels: Record<ThemeMode, string> = {
    auto: "跟随系统",
    light: "浅色模式",
    dark: "深色模式",
  };

  const tooltip = $derived(labels[theme]);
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
