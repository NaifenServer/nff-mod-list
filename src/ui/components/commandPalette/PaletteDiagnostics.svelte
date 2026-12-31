<script lang="ts">
  import { AlertCircle } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { formatQueryDiagnostic } from "../../../domain/query/diagnostics.js";
  import type { QueryDiagnostic } from "../../../domain/query/types.js";

  interface Props {
    diagnostic: QueryDiagnostic;
    extraErrorCount: number;
    locale: Locale;
    pulse: boolean;
    onJump: () => void;
  }

  let { diagnostic, extraErrorCount, locale, pulse, onJump }: Props = $props();
</script>

<!-- Compact single-line diagnostic strip (only on live hard syntax errors) -->
<div
  id="command-palette-diagnostic"
  role="status"
  aria-live="polite"
  class={`commandPaletteDiag shrink-0 border-b select-none${pulse ? " commandPaletteDiagPulse" : ""}`}
>
  <button
    type="button"
    onclick={onJump}
    class="touch-target-compact flex w-full items-center justify-between gap-2 px-3.5 py-1.5 text-left text-[0.6875rem] cursor-pointer"
  >
    <span class="flex min-w-0 items-center gap-1.5">
      <AlertCircle class="size-3.5 shrink-0" aria-hidden="true" />
      <span class="truncate font-medium">
        {formatQueryDiagnostic(diagnostic, locale)}
      </span>
    </span>
    {#if extraErrorCount > 0}
      <span
        class="shrink-0 rounded border border-destructive/35 px-1 py-0 font-mono font-mono-trim text-[0.625rem]"
      >
        +{extraErrorCount}
      </span>
    {/if}
  </button>
</div>
