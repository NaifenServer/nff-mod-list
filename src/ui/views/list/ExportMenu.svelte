<script lang="ts">
  import { Download, FileText } from "@lucide/svelte";
  import type { Locale } from "../../../i18n/locale.js";
  import { t } from "../../../i18n/messages.js";
  import { Button } from "../../shadcn/lib/button.js";

  let {
    onExport,
    count,
    locale,
  }: {
    onExport: (format: "markdown" | "text") => void;
    count: number;
    locale: Locale;
  } = $props();
</script>

<div class="inline-flex shrink-0 items-center rounded-md border bg-background p-0.5 shadow-xs">
  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    aria-label={t(locale, "export.textButton")}
    onclick={() => onExport("text")}
    class="export-menu-btn touch-target-compact px-2"
  >
    <Download aria-hidden="true" />
    <span class="export-menu-label">{t(locale, "export.textButton")}</span>
  </Button>

  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    aria-label={t(locale, "export.markdownButton")}
    onclick={() => onExport("markdown")}
    class="export-menu-btn touch-target-compact px-2"
  >
    <FileText aria-hidden="true" />
    <span class="export-menu-label">{t(locale, "export.markdownButton")}</span>
  </Button>
</div>
