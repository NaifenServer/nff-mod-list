<script lang="ts">
  import { Check, Copy, Search, X } from "@lucide/svelte";
  import type { ModItem, UiLanguage } from "../../../domain/schema.js";
  import ModIconPixel from "./ModIconPixel.svelte";
  import { getSideRarityLabel, SIDE_RARITY_META } from "./pixelSprites.js";

  let {
    mod,
    index,
    total,
    language = "zh-CN",
    onClose,
    onPrev,
    onNext,
  }: {
    mod: ModItem | null;
    index: number;
    total: number;
    language?: UiLanguage;
    onClose: () => void;
    onPrev: () => void;
    onNext: () => void;
  } = $props();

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

  function handleWindowKeydown(event: KeyboardEvent): void {
    if (!mod) return;
    if (event.key === "Escape") {
      event.preventDefault();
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
        name: language === "en" ? "MCMOD" : "MC百科",
        dotColor: "#4AA3FF",
        direct: mod.links.mcmod,
        fallback: mod.searchFallbacks.mcmod,
      },
    ];
  });
</script>

<svelte:window onkeydown={handleWindowKeydown} />

{#if mod}
  {@const rarity = SIDE_RARITY_META[mod.side]}
  <div
    class="fixed inset-0 z-40 flex items-center justify-center bg-black/75 p-4"
    role="presentation"
    onclick={(e) => {
      if (e.target === e.currentTarget) onClose();
    }}
  >
    <div
      class="mc-book-cover relative w-full max-w-[820px] select-text"
      role="dialog"
      aria-modal="true"
      aria-label={mod.nameZh ?? mod.nameEn}
    >
      <button
        type="button"
        onclick={onClose}
        aria-label={language === "en" ? "Close" : "关闭图鉴"}
        class="mc-btn-stone absolute right-3 top-3 z-20 flex h-[28px] w-[28px] items-center justify-center text-white"
      >
        <X class="size-3.5" />
      </button>

      <div class="mc-book-spread grid grid-cols-1 md:grid-cols-2">
        <div class="mc-book-page mc-book-left flex flex-col justify-between gap-4 p-5 md:p-6">
          <div class="space-y-4">
            <div class="flex flex-wrap items-center gap-2 pr-8">
              <span class="bg-[#5B381E] px-2 py-0.5 text-[12px] leading-[16px] text-[#F3E5C2]">
                {
                  mod.kind === "plugin"
                  ? language === "en"
                    ? "Plugin Codex"
                    : "插件图鉴"
                  : language === "en"
                    ? "Mod Codex"
                    : "模组图鉴"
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
                  {mod.nameZh ?? mod.nameEn}
                </h2>
                <div class="break-words text-[12px] leading-[18px] text-[#6E563B]">
                  {
                    mod.nameZh ? mod.nameEn : language === "en" ? "No zh-CN translation" : "暂缺中文译名"
                  }
                </div>
              </div>
            </div>

            <div class="mc-inlay-dark space-y-1 p-2.5">
              <div class="flex items-center justify-between gap-2 text-[12px] leading-[18px]">
                <span class="text-[#AAAAAA]">{language === "en" ? "Side" : "端侧需求"}</span>
                <span style={`color:${rarity.color};`}>{
                  getSideRarityLabel(mod.side, language)
                }</span>
              </div>
              <div class="break-words text-[12px] leading-[18px] text-[#D8D8D8]">
                {mod.sideDetail}
              </div>
            </div>

            <div class="space-y-2 border-t-2 border-dashed border-[#C7B084] pt-3 text-[12px] leading-[18px] text-[#3F2E1E]">
              <div class="flex items-baseline justify-between gap-3">
                <span class="shrink-0 text-[#7A6144]">{
                  language === "en" ? "Version" : "版本"
                }</span>
                <span class="break-all text-right">v{mod.version}</span>
              </div>
              <div class="flex items-baseline justify-between gap-3">
                <span class="shrink-0 text-[#7A6144]">Mod ID</span>
                <span class="break-all text-right">{mod.modId}</span>
              </div>
              <div class="space-y-1">
                <div class="flex items-center justify-between gap-2">
                  <span class="text-[#7A6144]">
                    {language === "en" ? "JAR Filename" : "JAR 文件名"}
                  </span>
                  <button
                    type="button"
                    onclick={() => {
                      if (mod) void copyFilename(mod.filename);
                    }}
                    class="inline-flex cursor-pointer items-center gap-1 border border-[#8C704B] bg-[#E8D5A7] px-1.5 py-0.5 text-[12px] leading-[14px] text-[#3F2E1E] hover:bg-[#DFC68E]"
                  >
                    {#if copiedFile}
                      <Check class="size-3 text-[#1F7A2E]" />
                      <span>{language === "en" ? "Copied" : "已复制"}</span>
                    {:else}
                      <Copy class="size-3" />
                      <span>{language === "en" ? "Copy" : "复制"}</span>
                    {/if}
                  </button>
                </div>
                <div class="break-all border border-[#C7B084] bg-[#EADAB3] px-2 py-1 text-[12px] leading-[16px] text-[#3F2E1E]">
                  {mod.filename}
                </div>
              </div>
            </div>
          </div>

          <div class="hidden text-[12px] leading-[16px] text-[#8C704B] md:block">
            {language === "en" ? "Press ESC to close" : "按 ESC 关闭图鉴"}
          </div>
        </div>

        <div class="mc-book-page mc-book-right flex flex-col justify-between gap-4 p-5 md:p-6">
          <div class="space-y-4">
            <div class="space-y-1.5">
              <div class="text-[12px] leading-[16px] text-[#7A6144]">
                {language === "en" ? "Description" : "简介说明"}
              </div>
              <p class="min-h-[72px] break-words text-[12px] leading-[20px] text-[#2B1F14]">
                {
                  mod.description ?? (language === "en" ? "No description." : "暂无简介说明。")
                }
              </p>
            </div>

            <div class="space-y-1.5 border-t-2 border-dashed border-[#C7B084] pt-3">
              <div class="text-[12px] leading-[16px] text-[#7A6144]">
                {language === "en" ? "Categories" : "所属分类"}
              </div>
              {#if mod.categories.length > 0}
                <div class="flex flex-wrap gap-1.5">
                  {#each mod.categories as cat (cat)}
                    <span
                      class="border border-[#8C704B] bg-[#E8D5A7] px-2 py-0.5 text-[12px] leading-[16px] text-[#3F2E1E]"
                    >
                      {cat}
                    </span>
                  {/each}
                </div>
              {:else}
                <span class="text-[12px] leading-[18px] text-[#8C704B]">
                  {language === "en" ? "Uncategorized" : "未归类"}
                </span>
              {/if}
            </div>

            <div class="space-y-2 border-t-2 border-dashed border-[#C7B084] pt-3">
              <div class="text-[12px] leading-[16px] text-[#7A6144]">
                {language === "en" ? "External Resources" : "外部资源页面"}
              </div>
              <div class="space-y-2">
                {#each platformRows as row (row.key)}
                  {@const isDirect = Boolean(row.direct)}
                  {@const href = row.direct ?? row.fallback}
                  <a
                    {href}
                    target="_blank"
                    rel="noopener noreferrer"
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
                          {language === "en" ? `Open ${row.name}` : `打开 ${row.name} 主页`}
                        </span>
                      {:else}
                        <Search class="size-3.5 shrink-0 opacity-75" />
                        <span>
                          {language === "en" ? `Search ${row.name}` : `在 ${row.name} 搜索`}
                        </span>
                      {/if}
                    </span>
                    <span class={isDirect ? "text-[#FFFF55]" : "text-[#847254]"}>
                      {
                        isDirect
                        ? language === "en"
                          ? "Direct"
                          : "直达"
                        : language === "en"
                          ? "Search"
                          : "搜索兜底"
                      }
                    </span>
                  </a>
                {/each}
              </div>
            </div>
          </div>

          <div class="flex flex-wrap items-center justify-between gap-2 border-t-2 border-dashed border-[#C7B084] pt-3">
            <div class="flex items-center gap-1.5">
              <button
                type="button"
                onclick={onPrev}
                disabled={total <= 1}
                class="mc-btn-stone px-2.5 py-1.5 text-[12px] leading-[16px] text-white disabled:opacity-45"
              >
                {language === "en" ? "◀ Prev" : "◀ 上一项"}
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
                {language === "en" ? "Next ▶" : "下一项 ▶"}
              </button>
            </div>

            <button
              type="button"
              onclick={onClose}
              class="mc-btn-stone px-3 py-1.5 text-[12px] leading-[16px] text-[#FFFF55]"
            >
              {language === "en" ? "Done" : "完成"}
            </button>
          </div>
        </div>
      </div>
    </div>
  </div>
{/if}

<style>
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
