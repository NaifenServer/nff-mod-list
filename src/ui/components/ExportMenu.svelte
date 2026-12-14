<script lang="ts">
  import { Download, FileText } from "@lucide/svelte";
  import type { UiLanguage } from "../../domain/schema.js";
  import { Button } from "../shadcn/button/index.js";
  import { getCopy } from "../shared/i18n.js";

  let {
    onExport,
    count,
    language = "zh-CN",
  }: {
    onExport: (format: "markdown" | "text") => void;
    count: number;
    language?: UiLanguage;
  } = $props();

  const t = $derived(getCopy(language));
</script>

<div class="inline-flex items-center rounded-md border bg-background p-0.5 shadow-xs">
  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("text")}
    data-tooltip={t.exportTextTip}
    data-tooltip-side="bottom"
  >
    <Download />
    <span>{t.exportText}</span>
  </Button>

  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("markdown")}
    data-tooltip={t.exportMarkdownTip}
    data-tooltip-side="bottom"
  >
    <FileText />
    <span>{t.exportMarkdown}</span>
  </Button>
</div>
