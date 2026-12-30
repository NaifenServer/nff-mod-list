<script lang="ts">
  import { Download, FileText } from "@lucide/svelte";
  import type { Locale } from "../../domain/locale.js";
  import { t } from "../../i18n/messages.js";
  import { Button } from "../shadcn/lib/button.js";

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

<div class="inline-flex max-w-full flex-wrap items-center rounded-md border bg-background p-0.5 shadow-xs">
  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("text")}
  >
    <Download aria-hidden="true" />
    <span>{t(locale, "export.textButton")}</span>
  </Button>

  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("markdown")}
  >
    <FileText aria-hidden="true" />
    <span>{t(locale, "export.markdownButton")}</span>
  </Button>
</div>
