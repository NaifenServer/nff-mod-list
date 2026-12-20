<script lang="ts">
  import { Check, Copy, Search, X } from "@lucide/svelte";
  import { getModDisplayNames } from "../../../domain/catalog.js";
  import type { Locale, ModItem } from "../../../domain/schema.js";
  import {
    t,
    translateCategory,
    translateSideDetail,
    translateSideRequirement,
  } from "../../../i18n/index.js";
  import { getModDisplaySettings } from "../../shared/modDisplaySettings.js";
  import ModIconPixel from "./ModIconPixel.svelte";
  import { SIDE_RARITY_META } from "./pixelSprites.js";

  let {
    mod,
    index,
    total,
    locale,
    onClose,
    onPrev,
    onNext,
  }: {
    mod: ModItem | null;
    index: number;
    total: number;
    locale: Locale;
    onClose: () => void;
    onPrev: () => void;
    onNext: () => void;
  } = $props();

  const getSettings = getModDisplaySettings();
  const settings = $derived(getSettings());

  let dialogEl = $state<HTMLDialogElement | null>(null);
  let backdropPointerDown = false;
  let copiedFile = $state(false);
  let copyTimer: ReturnType<typeof setTimeout> | undefined;

  $effect(() => {
    void mod?.id;
    copiedFile = false;
    return () => {
      if (copyTimer) {
        clearTimeout(copyTimer);
        copyTimer = undefined;
      }
    };
  });

  $effect(() => {
    const dialog = dialogEl;
    if (!dialog) return;
    if (mod) {
      if (!dialog.open) dialog.showModal();
    } else if (dialog.open) {
      dialog.close();
    }
  });

  function handleDialogClose(): void {
    if (mod) {
      onClose();
    }
  }

  function handleDialogPointerDown(event: PointerEvent): void {
    backdropPointerDown = event.target === dialogEl;
  }

  function handleDialogPointerUp(event: PointerEvent): void {
    if ("closedBy" in HTMLDialogElement.prototype) {
      backdropPointerDown = false;
      return;
    }
    const dialog = dialogEl;
    if (!backdropPointerDown || !dialog || event.target !== dialog) {
      backdropPointerDown = false;
      return;
    }
    backdropPointerDown = false;
    const rect = dialog.getBoundingClientRect();
    const inside =
      event.clientX >= rect.left &&
      event.clientX <= rect.right &&
      event.clientY >= rect.top &&
      event.clientY <= rect.bottom;
    if (!inside) {
      onClose();
    }
  }

  async function copyFilename(filename: string): Promise<void> {
    try {
      await navigator.clipboard.writeText(filename);
      copiedFile = true;
      if (copyTimer) clearTimeout(copyTimer);
      copyTimer = setTimeout(() => {
        copiedFile = false;
      }, 1600);
    } catch {
      copiedFile = false;
    }
  }

  const platformRows = $derived.by(() => {
    if (!mod) return [];
    return [
      {
        key: "modrinth" as const,
        name: "Modrinth",
        dotColor: "#1BD96A",
        direct: mod.links.modrinth,
        fallback: mod.searchFallbacks.modrinth,
      },
      {
        key: "curseforge" as const,
        name: "CurseForge",
        dotColor: "#F16436",
        direct: mod.links.curseforge,
        fallback: mod.searchFallbacks.curseforge,
      },
      {
        key: "mcmod" as const,
        name: t(locale, "platform.mcmod"),
        dotColor: "#4AA3FF",
        direct: mod.links.mcmod,
        fallback: mod.searchFallbacks.mcmod,
      },
    ].filter(
      (row) => Boolean(row.direct) || (settings.showSearchFallbacks && Boolean(row.fallback)),
    );
  });
</script>

<dialog
  bind:this={dialogEl}
  {...({ closedby: "any" } as Record<string, string>)}
  aria-label={mod ? getModDisplayNames(mod, locale).primary : t(locale, "pixel.modCodex")}
  onclose={handleDialogClose}
  onpointerdown={handleDialogPointerDown}
  onpointerup={handleDialogPointerUp}
  class="mc-book-dialog mc-book-cover relative w-full select-text"
>
  {#if mod}
    {@const rarity = SIDE_RARITY_META[mod.side]}
    {@const sideLabel = translateSideRequirement(mod.side, locale)}
    {@const sideDetail = translateSideDetail(mod.sideDetail, locale)}
    {@const names = getModDisplayNames(mod, locale)}
    {@const secondaryLine =
    names.secondary ??
    (locale === "zh-CN" && !mod.nameZh ? t(locale, "pixel.noZhTranslation") : null)}
    <button
      type="button"
      onclick={onClose}
      aria-label={t(locale, "pixel.closeAria")}
      class="mc-btn-stone absolute right-3 top-3 z-20 flex h-[28px] w-[28px] items-center justify-center text-white"
    >
      <X class="size-3.5" aria-hidden="true" />
    </button>

    <div class="mc-book-spread grid grid-cols-1 md:grid-cols-2">
      <div class="mc-book-page mc-book-left flex flex-col justify-between gap-4 p-5 md:p-6">
        <div class="space-y-4">
          <div class="flex flex-wrap items-center gap-2 pr-8">
            <span class="bg-[#5B381E] px-2 py-0.5 text-[12px] leading-[16px] text-[#F3E5C2]">
              {
                mod.kind === "plugin"
                ? t(locale, "pixel.pluginCodex")
                : t(locale, "pixel.modCodex")
              }
            </span>
            {#if mod.loader}
              <span
                class="border border-[#8C704B] bg-[#E8D5A7] px-2 py-0.5 text-[12px] leading-[16px] text-[#4A3621]"
              >
                {mod.loader}
              </span>
            {/if}
          </div>

          <div class="flex items-start gap-3.5">
            <div class="mc-slot-frame flex h-[64px] w-[64px] shrink-0 items-center justify-center">
              <ModIconPixel {mod} size={48} />
            </div>
            <div class="min-w-0 flex-1 space-y-1">
              <h2 class="break-words text-[24px] leading-[28px] text-[#2B1F14]">
                {names.primary}
              </h2>
              {#if secondaryLine}
                <div class="break-words text-[12px] leading-[18px] text-[#6E563B]">
                  {secondaryLine}
                </div>
              {/if}
            </div>
          </div>

          <div class="mc-inlay-dark space-y-1 p-2.5">
            <div class="flex items-center justify-between gap-2 text-[12px] leading-[18px]">
              <span class="text-[#AAAAAA]">{t(locale, "pixel.sideLabel")}</span>
              <span style={`color:${rarity.color};`}>
                {sideLabel}
              </span>
            </div>
            {#if sideDetail && sideDetail !== sideLabel}
              <div class="break-words text-[12px] leading-[18px] text-[#D8D8D8]">
                {sideDetail}
              </div>
            {/if}
          </div>

          <div class="space-y-2 border-t-2 border-dashed border-[#C7B084] pt-3 text-[12px] leading-[18px] text-[#3F2E1E]">
            <div class="flex items-baseline justify-between gap-3">
              <span class="shrink-0 text-[#7A6144]">{t(locale, "pixel.versionLabel")}</span>
              <span class="break-all text-right">v{mod.version}</span>
            </div>
            <div class="flex items-baseline justify-between gap-3">
              <span class="shrink-0 text-[#7A6144]">Mod ID</span>
              <span class="break-all text-right">{mod.modId}</span>
            </div>
            <div class="space-y-1">
              <div class="flex items-center justify-between gap-2">
                <span class="text-[#7A6144]">
                  {t(locale, "pixel.jarLabel")}
                </span>
                <button
                  type="button"
                  onclick={() => {
                    if (mod) void copyFilename(mod.filename);
                  }}
                  class="inline-flex cursor-pointer items-center gap-1 border border-[#8C704B] bg-[#E8D5A7] px-1.5 py-0.5 text-[12px] leading-[14px] text-[#3F2E1E] hover:bg-[#DFC68E]"
                >
                  {#if copiedFile}
                    <Check class="size-3 text-[#1F7A2E]" aria-hidden="true" />
                    <span>{t(locale, "pixel.copied")}</span>
                  {:else}
                    <Copy class="size-3" aria-hidden="true" />
                    <span>{t(locale, "pixel.copy")}</span>
                  {/if}
                </button>
              </div>
              <div class="break-all border border-[#C7B084] bg-[#EADAB3] px-2 py-1 text-[12px] leading-[16px] text-[#3F2E1E]">
                {mod.filename}
              </div>
            </div>
          </div>
        </div>

        <div class="hidden text-[12px] leading-[16px] text-[#8C704B] md:block [@media(pointer:coarse)]:hidden">
          {t(locale, "pixel.escHint")}
        </div>
      </div>

      <div class="mc-book-page mc-book-right flex flex-col justify-between gap-4 p-5 md:p-6">
        <div class="space-y-4">
          <div class="space-y-1.5">
            <div class="text-[12px] leading-[16px] text-[#7A6144]">
              {t(locale, "pixel.description")}
            </div>
            <p class="min-h-[72px] break-words text-[12px] leading-[20px] text-[#2B1F14]">
              {mod.description ?? t(locale, "pixel.noDescription")}
            </p>
          </div>

          <div class="space-y-1.5 border-t-2 border-dashed border-[#C7B084] pt-3">
            <div class="text-[12px] leading-[16px] text-[#7A6144]">
              {t(locale, "pixel.categories")}
            </div>
            {#if mod.categories.length > 0}
              <div class="flex flex-wrap gap-1.5">
                {#each mod.categories as cat (cat)}
                  <span
                    class="border border-[#8C704B] bg-[#E8D5A7] px-2 py-0.5 text-[12px] leading-[16px] text-[#3F2E1E]"
                  >
                    {translateCategory(cat, locale)}
                  </span>
                {/each}
              </div>
            {:else}
              <span class="text-[12px] leading-[18px] text-[#8C704B]">
                {t(locale, "pixel.uncategorized")}
              </span>
            {/if}
          </div>

          {#if platformRows.length > 0}
            <div class="space-y-2 border-t-2 border-dashed border-[#C7B084] pt-3">
              <div class="text-[12px] leading-[16px] text-[#7A6144]">
                {t(locale, "pixel.externalResources")}
              </div>
              <div class="space-y-2">
                {#each platformRows as row (row.key)}
                  {@const isDirect = Boolean(row.direct)}
                  {@const href = row.direct ?? row.fallback}
                  {@const tooltip = isDirect
                  ? t(locale, "platform.openTooltip", { platform: row.name })
                  : t(locale, "platform.searchTooltip", { platform: row.name })}
                  <a
                    {href}
                    target="_blank"
                    rel="noopener noreferrer"
                    aria-label={tooltip}
                    data-tooltip={tooltip}
                    data-tooltip-side="top"
                    class={isDirect
                    ? "mc-btn-stone flex w-full items-center justify-between px-3 py-2 text-[12px] leading-[16px] text-white"
                    : "mc-btn-fallback flex w-full items-center justify-between px-3 py-2 text-[12px] leading-[16px] text-[#5C4E37]"}
                  >
                    <span class="flex items-center gap-2">
                      {#if isDirect}
                        <span
                          class="inline-block h-[10px] w-[10px] shrink-0 border border-black"
                          style={`background:${row.dotColor};`}
                        ></span>
                        <span>
                          {t(locale, "pixel.openPage", { name: row.name })}
                        </span>
                      {:else}
                        <Search class="size-3.5 shrink-0 opacity-75" aria-hidden="true" />
                        <span>
                          {t(locale, "pixel.searchPage", { name: row.name })}
                        </span>
                      {/if}
                    </span>
                    <span class={isDirect ? "text-[#FFFF55]" : "text-[#847254]"}>
                      {
                        isDirect
                        ? t(locale, "pixel.direct")
                        : t(locale, "pixel.searchFallback")
                      }
                    </span>
                  </a>
                {/each}
              </div>
            </div>
          {/if}
        </div>

        <div class="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-[#C7B084] pt-3">
          <div class="flex items-center gap-1.5">
            <button
              type="button"
              onclick={onPrev}
              disabled={total <= 1}
              class="mc-btn-stone px-2.5 py-1.5 text-[12px] leading-[16px] text-white disabled:opacity-45"
            >
              {t(locale, "pixel.prev")}
            </button>
            <span class="px-1.5 text-[12px] leading-[16px] text-[#5B381E]">
              {index + 1} / {total}
            </span>
            <button
              type="button"
              onclick={onNext}
              disabled={total <= 1}
              class="mc-btn-stone px-2.5 py-1.5 text-[12px] leading-[16px] text-white disabled:opacity-45"
            >
              {t(locale, "pixel.next")}
            </button>
          </div>

          <button
            type="button"
            onclick={onClose}
            class="mc-btn-stone px-3 py-1.5 text-[12px] leading-[16px] text-[#FFFF55]"
          >
            {t(locale, "pixel.done")}
          </button>
        </div>
      </div>
    </div>
  {/if}
</dialog>

<style>
dialog.mc-book-dialog {
  margin: auto;
  max-width: min(820px, calc(100vw - 2rem));
  max-height: calc(100dvh - 2rem);
  overflow: auto;
  overscroll-behavior: contain;
  color: inherit;
  font-family: inherit;
}

dialog.mc-book-dialog::backdrop {
  background: rgb(0 0 0 / 0.75);
  overflow: hidden;
  overscroll-behavior: contain;
}

.mc-book-cover {
  background: #5b381e;
  padding: 8px;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #8a5a32,
    inset -2px -2px 0 #3a2210,
    0 12px 40px rgba(0, 0, 0, 0.75);
}

.mc-book-spread {
  background: #f3e5c2;
  border: 2px solid #2b1f14;
}

.mc-book-left {
  background: linear-gradient(90deg, #f3e5c2 0%, #f3e5c2 94%, #dcc797 100%);
  border-bottom: 2px solid #c7b084;
}

@media (min-width: 768px) {
  .mc-book-left {
    border-bottom: none;
    border-right: 2px solid #b59966;
  }
  .mc-book-right {
    background: linear-gradient(90deg, #e4d1a3 0%, #f3e5c2 8%, #f3e5c2 100%);
  }
}

.mc-slot-frame {
  background: #8b8b8b;
  border-top: 2px solid #373737;
  border-left: 2px solid #373737;
  border-right: 2px solid #ffffff;
  border-bottom: 2px solid #ffffff;
  outline: 2px solid #2b1f14;
}

.mc-inlay-dark {
  background: #100010;
  border: 2px solid #5000ff;
  outline: 2px solid #100010;
}

.mc-btn-stone {
  cursor: pointer;
  background: #6f6f6f;
  border: 2px solid #000000;
  box-shadow:
    inset 2px 2px 0 #a8a8a8,
    inset -2px -2px 0 #484848;
  text-shadow: 2px 2px 0 #3f3f3f;
  text-decoration: none;
}

.mc-btn-stone:hover:not(:disabled),
.mc-btn-stone:focus-visible:not(:disabled) {
  background: #6b7ac4;
  box-shadow:
    inset 2px 2px 0 #9aa9f0,
    inset -2px -2px 0 #424f8f;
  outline: none;
}

.mc-btn-stone:active:not(:disabled) {
  transform: translateY(1px);
}

.mc-btn-stone:disabled {
  cursor: not-allowed;
}

.mc-btn-fallback {
  cursor: pointer;
  background: #e2d1a8;
  border: 2px dashed #9b8660;
  text-decoration: none;
  opacity: 0.85;
}

.mc-btn-fallback:hover,
.mc-btn-fallback:focus-visible {
  background: #d8c392;
  border-color: #6b5839;
  opacity: 1;
  outline: none;
}
</style>
