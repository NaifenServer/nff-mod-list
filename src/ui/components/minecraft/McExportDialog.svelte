<script lang="ts">
  import {
    formatCrossServerExportMarkdown,
    formatCrossServerExportText,
  } from "../../../domain/crossServer.js";
  import { formatExportMarkdown, formatExportText } from "../../../domain/exportFormat.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { attachDialogLightDismiss } from "../../views/minecraft/dialogLightDismiss.js";
  import McScrollBox from "./McScrollBox.svelte";

  let {
    open = $bindable(false),
    format = "text",
    store,
  }: {
    open: boolean;
    format: "text" | "markdown";
    store: CatalogStore;
  } = $props();

  let dialogEl = $state<HTMLDialogElement | null>(null);
  const locale = $derived(store.locale);
  const server = $derived(store.activeServer);
  const isFilterMode = $derived(store.activeMode === "filter");
  const rows = $derived(store.filteredMods);
  const itemCount = $derived(isFilterMode ? store.filterViewResults.length : rows.length);

  const exportText = $derived.by(() => {
    const options = { includeMachineTranslation: store.settings.translatedDesc !== "off" };
    if (isFilterMode) {
      return format === "markdown"
        ? formatCrossServerExportMarkdown(
            store.filterViewResults,
            store.paletteQuery,
            locale,
            options,
          )
        : formatCrossServerExportText(store.filterViewResults, store.paletteQuery, locale, options);
    }
    if (!server) return "";
    return format === "markdown"
      ? formatExportMarkdown(server, rows, locale, options)
      : formatExportText(server, rows, locale, options);
  });

  const formatLabel = $derived(
    t(locale, format === "markdown" ? "minecraft.exportMarkdown" : "minecraft.exportPlainText"),
  );

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    return attachDialogLightDismiss(dialog);
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    if (open) {
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  });

  async function copyOutput(): Promise<void> {
    try {
      await navigator.clipboard.writeText(exportText);
      store.showToast(t(locale, "minecraft.exportCopied"));
    } catch {
      store.showToast(t(locale, "toast.clipboardUnavailable"), "error");
    }
  }
</script>

<dialog
  bind:this={dialogEl}
  closedby="any"
  aria-labelledby="mc-export-title"
  onclose={() => {
    if (open) open = false;
  }}
  class="mc-dialog mc-dialog-export"
>
  <div class="mc-export-box">
    <div class="mc-export-surface">
      <div class="mc-export-head">
        <h1 id="mc-export-title" class="mc-export-title">
          {t(locale, "minecraft.exportTitle", { format: formatLabel, count: itemCount })}
        </h1>
        <button
          type="button"
          class="mc-btn mc-btn-sm mc-export-close"
          onclick={() => {
            open = false;
          }}
        >
          {t(locale, "settings.close")}
        </button>
      </div>

      <McScrollBox compact class="mc-export-pre-box">
        <pre class="mc-export-pre">{exportText}</pre>
      </McScrollBox>
    </div>

    <div class="mc-export-footer">
      <button
        type="button"
        class="mc-btn mc-export-footer-btn"
        onclick={() => {
          store.exportFiltered(format);
        }}
      >
        {t(locale, "minecraft.exportDownload")}
      </button>
      <button
        type="button"
        class="mc-btn mc-export-footer-btn"
        onclick={() => void copyOutput()}
      >
        {t(locale, "minecraft.exportCopy")}
      </button>
    </div>
  </div>
</dialog>
