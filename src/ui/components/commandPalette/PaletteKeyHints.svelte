<script lang="ts">
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import type { PaletteKeyHint } from "../../commandPalette/types.js";

  interface Props {
    locale: Locale;
    hints: PaletteKeyHint[];
  }

  let { locale, hints }: Props = $props();
</script>

<!-- Dynamic Keyboard Controls Footer -->
<div class="commandPaletteFooter flex flex-wrap items-center justify-between gap-2 border-t bg-muted/35 px-3.5 py-2 text-[0.6875rem] text-muted-foreground select-none">
  <div class="flex flex-wrap items-center gap-x-3 gap-y-1">
    {#each hints as hint (hint.id)}
      <span class="commandPaletteHint inline-flex items-center gap-1">
        {#each hint.keys as k (k)}
          <kbd
            class="rounded border bg-background px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] text-foreground shadow-2xs [@media(pointer:coarse)]:hidden"
          >
            {k}
          </kbd>
        {/each}
        <span>{hint.label}</span>
      </span>
    {/each}
  </div>
  <span class="hidden sm:inline font-mono text-[0.625rem] opacity-70">
    {t(locale, "palette.booleanHint")}
  </span>
</div>
