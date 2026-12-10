<script lang="ts">
  import { Download, FileText } from "@lucide/svelte";
  import { Button } from "../shadcn/button/index.js";

  let {
    onExport,
    count,
  }: {
    onExport: (format: "markdown" | "text") => void;
    count: number;
  } = $props();
</script>

<div class="inline-flex items-center rounded-md border bg-background p-0.5 shadow-xs">
  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("text")}
    data-tooltip="导出TXT文本"
    data-tooltip-side="bottom"
  >
    <Download />
    <span>导出文本</span>
  </Button>

  <Button
    variant="ghost"
    size="xs"
    disabled={count === 0}
    onclick={() => onExport("markdown")}
    data-tooltip="导出Markdown文档"
    data-tooltip-side="bottom"
  >
    <FileText />
    <span>导出Markdown</span>
  </Button>
</div>
