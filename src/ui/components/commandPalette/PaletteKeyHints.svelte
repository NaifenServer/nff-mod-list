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
<div class="commandPaletteFooter flex shrink-0 flex-nowrap items-center justify-between gap-2 border-t bg-muted/35 px-3 py-2 text-[0.6875rem] leading-4 text-muted-foreground select-none">
  <div class="commandPaletteHints flex min-w-0 items-center gap-x-2 overflow-x-auto whitespace-nowrap">
    {#each hints as hint (hint.id)}
      <span class="commandPaletteHint inline-flex shrink-0 items-center gap-1">
        {#each hint.keys as k (k)}
          <kbd
            class="rounded border bg-background px-1 py-0.5 font-mono font-mono-trim text-[0.625rem] text-foreground shadow-2xs [@media(pointer:coarse)]:hidden"
          >
            {k}
          </kbd>
        {/each}
        <span>{hint.label}</span>
      </span>
    {/each}
  </div>
  <span
    class="commandPaletteBooleanHint shrink-0 whitespace-nowrap font-mono text-[0.625rem] opacity-70"
  >
    {t(locale, "palette.booleanHint")}
  </span>
</div>
