<script lang="ts">
  import { getServerDisplayName } from "../../../domain/localize/catalog.js";
  import { getServerLoaders, isHybridServer } from "../../../domain/serverConfig.js";
  import { t, tp } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { attachDialogLightDismiss } from "../../views/minecraft/dialogLightDismiss.js";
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

  const locale = $derived(store.locale);

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    return attachDialogLightDismiss(dialog);
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    if (open) {
      selectedId = store.activeServer?.id ?? store.servers[0]?.id ?? "";
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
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
  onclose={() => {
    if (open) open = false;
  }}
  class="mc-dialog mc-dialog-fullscreen mc-dirt-outer"
>
  <h1 id="mc-mp-title" class="mc-mp-header mc-shadow">
    {t(locale, "minecraft.selectServerTitle")}
  </h1>

  <McScrollBox class="mc-mp-list-wrap mc-dirt-recessed" viewportClass="mc-mp-list-inner">
    <ul class="mc-mp-list">
      {#each store.servers as srv (srv.id)}
        {@const selected = selectedId === srv.id}
        {@const hybrid = isHybridServer(srv)}
        {@const loaders = getServerLoaders(srv)}
        {@const modCount = srv.mods.filter((m) => m.kind !== "plugin").length}
        {@const pluginCount = srv.mods.filter((m) => m.kind === "plugin").length}
        {@const summary = hybrid
        ? t(locale, "header.hybridSummary", {
            total: srv.mods.length,
            modsText: tp(locale, "header.modsCount", modCount),
            pluginsText: tp(locale, "header.pluginsCount", pluginCount),
          })
        : tp(locale, "header.singleSummary", srv.mods.length)}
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
                data-tooltip={t(locale, "header.copyPortTooltip")}
                data-tooltip-side="top"
                onclick={() => {
                  void navigator.clipboard
                    .writeText(String(srv.port))
                    .then(() =>
                      store.showToast(t(locale, "toast.portCopied", { port: String(srv.port) })),
                    )
                    .catch(() => store.showToast(t(locale, "toast.clipboardUnavailable"), "error"));
                }}
              >
                {t(locale, "header.portLabel")} {srv.port}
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
