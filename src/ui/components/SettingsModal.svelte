<script lang="ts">
  import { Check, Languages, LayoutGrid, Monitor, Moon, Settings, Sun, X } from "@lucide/svelte";
  import { Dialog } from "bits-ui";
  import { SUPPORTED_LOCALES, type Locale, type ThemeMode } from "../../domain/schema.js";
  import { t, translateTheme, type MessageKey } from "../../i18n/index.js";
  import type { CatalogStore } from "../../state/catalog.svelte.js";
  import { PAGE_LAYOUTS } from "../layouts/registry.js";
  import { Button } from "../shadcn/button/index.js";
  import { Separator } from "../shadcn/separator/index.js";

  let {
    open = $bindable(false),
    store,
  }: {
    open: boolean;
    store: CatalogStore;
  } = $props();

  const themeOptions: readonly ThemeMode[] = ["auto", "light", "dark"];

  const languageLabelKeys: Record<Locale, MessageKey> = {
    en: "language.en",
    "zh-CN": "language.zhCN",
  };
</script>

<Dialog.Root bind:open>
  <Dialog.Portal>
    <Dialog.Overlay class="fixed inset-0 z-50 bg-black/50 backdrop-blur-[1px]" />
    <Dialog.Content
      class="fixed left-1/2 top-1/2 z-50 max-h-[85dvh] w-[min(480px,92vw)] -translate-x-1/2 -translate-y-1/2 overflow-y-auto overscroll-contain rounded-xl border bg-background text-foreground shadow-lg focus:outline-none"
    >
      <div class="flex items-center justify-between gap-4 border-b px-5 py-4">
        <div class="flex items-center gap-2.5">
          <div class="flex size-8 shrink-0 items-center justify-center rounded-md border bg-muted text-foreground">
            <Settings class="size-4" aria-hidden="true" />
          </div>
          <div>
            <Dialog.Title class="text-sm font-semibold leading-snug">
              {t(store.locale, "settings.title")}
            </Dialog.Title>
            <Dialog.Description class="sr-only">
              {t(store.locale, "settings.description")}
            </Dialog.Description>
          </div>
        </div>
        <Dialog.Close>
          {#snippet child({ props })}
            <Button
              {...props}
              variant="ghost"
              size="icon-sm"
              aria-label={t(store.locale, "settings.close")}
            >
              <X aria-hidden="true" />
            </Button>
          {/snippet}
        </Dialog.Close>
      </div>

      <div class="space-y-5 p-5">
        <!-- Appearance Theme -->
        <section class="space-y-2">
          <h3 class="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Sun class="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>{t(store.locale, "settings.appearance")}</span>
          </h3>
          <div class="grid grid-cols-1 gap-2 sm:grid-cols-3">
            {#each themeOptions as mode (mode)}
              {@const active = store.theme === mode}
              <button
                type="button"
                onclick={() => store.setTheme(mode)}
                aria-pressed={active}
                class={[
                  "flex min-h-8 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-accent text-accent-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                ].join(" ")}
              >
                {#if mode === "light"}
                  <Sun class="size-3.5 shrink-0" aria-hidden="true" />
                {:else if mode === "dark"}
                  <Moon class="size-3.5 shrink-0" aria-hidden="true" />
                {:else}
                  <Monitor class="size-3.5 shrink-0" aria-hidden="true" />
                {/if}
                <span>{translateTheme(mode, store.locale, store.systemPrefersDark)}</span>
              </button>
            {/each}
          </div>
        </section>

        <Separator />

        <!-- Page Layout -->
        <section class="space-y-2">
          <h3 class="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <LayoutGrid class="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>{t(store.locale, "settings.layout")}</span>
          </h3>
          <div class="space-y-2">
            {#each PAGE_LAYOUTS as opt (opt.id)}
              {@const active = store.layout === opt.id}
              <button
                type="button"
                onclick={() => store.setLayout(opt.id)}
                aria-pressed={active}
                class={[
                  "flex min-h-8 w-full items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-left transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-accent text-accent-foreground shadow-xs"
                    : "border-border bg-card text-foreground hover:bg-muted/60",
                ].join(" ")}
              >
                <div class="min-w-0">
                  <div class="text-xs font-medium">
                    {t(store.locale, opt.labelKey)}
                  </div>
                  <div class="mt-0.5 text-[0.6875rem] text-muted-foreground">
                    {t(store.locale, opt.descKey)}
                  </div>
                </div>
                {#if active}
                  <Check class="size-4 shrink-0 text-primary" aria-hidden="true" />
                {/if}
              </button>
            {/each}
          </div>
        </section>

        <Separator />

        <!-- Interface Language -->
        <section class="space-y-2">
          <h3 class="flex items-center gap-1.5 text-xs font-medium text-foreground">
            <Languages class="size-3.5 text-muted-foreground" aria-hidden="true" />
            <span>{t(store.locale, "settings.language")}</span>
          </h3>
          <div class="grid grid-cols-2 gap-2">
            {#each SUPPORTED_LOCALES as lang (lang)}
              {@const active = store.locale === lang}
              <button
                type="button"
                onclick={() => store.setLocale(lang)}
                aria-pressed={active}
                class={[
                  "flex min-h-8 items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors cursor-pointer",
                  active
                    ? "border-primary bg-accent text-accent-foreground shadow-xs"
                    : "border-border bg-card text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                ].join(" ")}
              >
                <span>{t(store.locale, languageLabelKeys[lang])}</span>
              </button>
            {/each}
          </div>
        </section>
      </div>
    </Dialog.Content>
  </Dialog.Portal>
</Dialog.Root>
