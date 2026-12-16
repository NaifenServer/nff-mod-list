<script lang="ts">
  import { Download, FileText } from "@lucide/svelte";
  import type { Locale } from "../../domain/schema.js";
  import { t } from "../../i18n/index.js";
  import { Button } from "../shadcn/button/index.js";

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

<div class="inline-flex items-center rounded-md border bg-background p-0.5 shadow-xs">
  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("text")}
    data-tooltip={t(locale, "export.textTooltip")}
    data-tooltip-side="bottom"
  >
    <Download />
    <span>{t(locale, "export.textButton")}</span>
  </Button>

  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("markdown")}
    data-tooltip={t(locale, "export.markdownTooltip")}
    data-tooltip-side="bottom"
  >
    <FileText />
    <span>{t(locale, "export.markdownButton")}</span>
  </Button>
</div>
