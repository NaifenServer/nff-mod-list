<script lang="ts">
  import { Check } from "@lucide/svelte";
  import { onDestroy, untrack } from "svelte";
  import type { ServerCatalog } from "../../../domain/catalogSchema.js";
  import { getServerDisplayName } from "../../../domain/localize/catalog.js";
  import { getServerLoaders } from "../../../domain/serverConfig.js";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { formatServerSummary } from "../../shared/catalogPresentation.js";
  import { syncModalDialog } from "../../shared/modalDialog.js";
  import { createPortCopyFeedback } from "../../shared/portCopyFeedback.svelte.js";
  import { resolveServerBlockIcon } from "../../views/minecraft/state.js";
  import McPixelIcon from "./McPixelIcon.svelte";
  import McScrollBox from "./McScrollBox.svelte";

  let {
    open = $bindable(false),
    store,
    onSelectServer,
  }: {
    open: boolean;
    store: CatalogStore;
    onSelectServer: (serverId: string) => void;
  } = $props();

  let dialogEl = $state<HTMLDialogElement | null>(null);
  let selectedId = $state("");
  const portCopy = createPortCopyFeedback();

  const locale = $derived(store.locale);

  async function handleCopyPort(server: ServerCatalog): Promise<void> {
    await portCopy.trigger(() => store.copyServerPort(server), server.id);
  }

  $effect(() => {
    portCopy.setServerId(selectedId);
  });

  onDestroy(() => {
    portCopy.cleanup();
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    return syncModalDialog({
      dialog,
      open,
      onOpen: () => {
        selectedId = untrack(() => store.activeServer?.id ?? store.servers[0]?.id ?? "");
      },
      onClose: () => {
        if (open) open = false;
      },
    });
  });

  function confirmSelection(serverId: string): void {
    onSelectServer(serverId);
    open = false;
  }
</script>

<dialog
  bind:this={dialogEl}
  closedby="any"
  aria-labelledby="mc-mp-title"
  class="mc-dialog mc-dialog-fullscreen mc-dirt-outer"
>
  <h1 id="mc-mp-title" class="mc-mp-header mc-shadow">
    {t(locale, "minecraft.selectServerTitle")}
  </h1>

  <McScrollBox class="mc-mp-list-wrap mc-dirt-recessed" viewportClass="mc-mp-list-inner">
    <ul class="mc-mp-list">
      {#each store.servers as srv (srv.id)}
        {const selected = $derived(selectedId === srv.id)}
        {const loaders = $derived(getServerLoaders(srv))}
        {const summary = $derived(formatServerSummary(srv, locale))}
        {const portCopied = $derived(portCopy.isCopied(srv.id))}
        <li class={["mc-srv-card", selected ? "mc-selected" : ""].join(" ")}>
          <button
            type="button"
            class="mc-srv-card-main"
            aria-pressed={selected}
            onclick={() => {
              if (selected) {
                confirmSelection(srv.id);
              } else {
                selectedId = srv.id;
              }
            }}
            ondblclick={() => confirmSelection(srv.id)}
          >
            <McPixelIcon kind={resolveServerBlockIcon(srv)} size={48} />
            <div class="mc-srv-card-info">
              <div class="mc-shadow mc-srv-card-name">
                {getServerDisplayName(srv, locale)}
              </div>
              <div class="mc-srv-card-summary">
                {summary}
              </div>
              <div class="mc-srv-card-loaders">
                {loaders.map((l) => l.name).join(" + ")} · MC {srv.mcVersion}
              </div>
            </div>
          </button>

          <div class="mc-srv-card-right">
            <div class="mc-srv-card-count-wrap">
              <span class="tabular-nums mc-srv-card-count">
                {srv.mods.length}
              </span>
              <div class="mc-mp-signal" aria-hidden="true">
                <span style="height:4px;"></span>
                <span style="height:7px;"></span>
                <span style="height:10px;"></span>
                <span style="height:13px;"></span>
              </div>
            </div>

            {#if srv.port != null}
              <button
                type="button"
                class="mc-btn mc-btn-xs mc-btn-dark mc-srv-port-btn"
                aria-label={t(locale, "header.copyPortAria", { port: srv.port })}
                data-tooltip={portCopied ? t(locale, "header.portCopiedTooltip") : t(locale, "header.copyPortTooltip")}
                data-tooltip-side="top"
                onclick={() => void handleCopyPort(srv)}
              >
                {t(locale, "header.portLabel")} {srv.port}
                {#if portCopied}
                  <Check class="size-3" aria-hidden="true" />
                {/if}
              </button>
            {/if}
          </div>
        </li>
      {/each}
    </ul>
  </McScrollBox>

  <div class="mc-dialog-footer">
    <button
      type="button"
      class="mc-btn mc-btn-active mc-mp-join-btn"
      disabled={!selectedId}
      onclick={() => confirmSelection(selectedId)}
    >
      {t(locale, "minecraft.joinServer")}
    </button>
    <button
      type="button"
      class="mc-btn mc-mp-cancel-btn"
      onclick={() => {
        open = false;
      }}
    >
      {t(locale, "minecraft.cancel")}
    </button>
  </div>
</dialog>
