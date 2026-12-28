<script lang="ts">
  import { formatExportMarkdown, formatExportText } from "../../../domain/exportFormat.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { attachDialogLightDismiss } from "../../views/minecraft/dialogLightDismiss.js";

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
  const rows = $derived(store.filteredMods);

  const exportText = $derived.by(() => {
    if (!server) return "";
    const options = { includeMachineTranslation: store.settings.translatedDesc !== "off" };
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
  <div class="mc-export-box mc-dirt-outer">
    <div style="display:flex;justify-content:space-between;align-items:center;gap:8px;">
      <h1
        id="mc-export-title"
        class="mc-shadow"
        style="margin:0;font-size:0.9375rem;font-weight:800;"
      >
        {t(locale, "minecraft.exportTitle", { format: formatLabel, count: rows.length })}
      </h1>
      <button
        type="button"
        class="mc-btn mc-btn-sm"
        onclick={() => {
          open = false;
        }}
      >
        {t(locale, "settings.close")}
      </button>
    </div>

    <pre class="mc-export-pre mc-scroll">{exportText}</pre>

    <div style="display:flex;justify-content:flex-end;gap:0.5rem;flex-wrap:wrap;">
      <button
        type="button"
        class="mc-btn mc-btn-dark"
        onclick={() => {
          store.exportFiltered(format);
        }}
      >
        {t(locale, "minecraft.exportDownload")}
      </button>
      <button
        type="button"
        class="mc-btn mc-btn-active"
        onclick={() => void copyOutput()}
      >
        {t(locale, "minecraft.exportCopy")}
      </button>
    </div>
  </div>
</dialog>
