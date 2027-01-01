<script lang="ts">
  import { ListFilter, Maximize2, X } from "@lucide/svelte";
  import { t } from "../../../i18n/messages.js";
  import type { CatalogStore } from "../../../state/catalog.svelte.js";
  import { Button } from "../../shadcn/lib/button.js";
  import ModDisplayElementControls from "./ModDisplayElementControls.svelte";
  import ModDisplayLinkControls from "./ModDisplayLinkControls.svelte";
  import ModDisplayNamingControls from "./ModDisplayNamingControls.svelte";

  let {
    store,
    dockAnimClass,
    backButtonRef = $bindable(null),
    onExit,
    onClose,
  }: {
    store: CatalogStore;
    dockAnimClass: string;
    backButtonRef?: HTMLButtonElement | null;
    onExit: () => void;
    onClose: () => void;
  } = $props();
</script>

<div
  role="dialog"
  aria-label={t(store.locale, "settings.navDisplay")}
  class={[
    "fixed inset-x-0 bottom-0 z-50 flex h-[34dvh] min-h-[220px] max-h-[340px] w-full flex-col border-t bg-background shadow-2xl",
    dockAnimClass,
  ].join(" ")}
>
  <div class="mx-auto flex w-full max-w-6xl shrink-0 items-center justify-between gap-2 border-b px-4 py-2.5 select-none lg:px-8">
    <div class="flex items-center gap-2">
      <ListFilter class="size-4 text-muted-foreground" aria-hidden="true" />
      <h2 class="text-sm font-semibold">{t(store.locale, "settings.navDisplay")}</h2>
    </div>
    <div class="flex items-center gap-1.5">
      <Button bind:ref={backButtonRef} variant="outline" size="sm" onclick={onExit}>
        <Maximize2 class="size-3.5" aria-hidden="true" />
        <span>{t(store.locale, "settings.back")}</span>
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        onclick={onClose}
        aria-label={t(store.locale, "settings.close")}
      >
        <X aria-hidden="true" />
      </Button>
    </div>
  </div>

  <div class="relative mx-auto w-full max-w-6xl flex-1 overflow-y-auto overscroll-contain px-4 py-3 lg:px-8">
    <div class="grid grid-cols-1 gap-4 lg:grid-cols-3">
      <div class="settingsDockColIn space-y-1.5" style="animation-delay: 20ms;">
        <h3 class="text-[0.6875rem] font-semibold text-muted-foreground select-none">
          {t(store.locale, "settings.subNamingDesc")}
        </h3>
        <ModDisplayNamingControls {store} compact={true} />
      </div>
      <div class="settingsDockColIn space-y-1.5" style="animation-delay: 65ms;">
        <h3 class="text-[0.6875rem] font-semibold text-muted-foreground select-none">
          {t(store.locale, "settings.subRowElements")}
        </h3>
        <ModDisplayElementControls {store} compact={true} />
      </div>
      <div class="settingsDockColIn space-y-1.5" style="animation-delay: 110ms;">
        <h3 class="text-[0.6875rem] font-semibold text-muted-foreground select-none">
          {t(store.locale, "settings.subPlatformLinks")}
        </h3>
        <ModDisplayLinkControls {store} compact={true} />
      </div>
    </div>
  </div>
</div>
