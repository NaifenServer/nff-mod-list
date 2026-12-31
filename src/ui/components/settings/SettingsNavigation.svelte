<script module lang="ts">
  import type { SettingsSectionId } from "./SettingsModal.svelte";

  export interface NavItem {
    id: SettingsSectionId;
    label: string;
    keywords: string;
  }
</script>

<script lang="ts">
  import { Bot, Keyboard, ListFilter, Palette, Search, Settings } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import { Input } from "../../shadcn/lib/input.js";

  let {
    locale,
    searchQuery = $bindable(""),
    activeSection = $bindable("general"),
    filteredNavItems,
    onPrefetchSection,
  }: {
    locale: Locale;
    searchQuery?: string;
    activeSection?: SettingsSectionId;
    filteredNavItems: NavItem[];
    onPrefetchSection?: (section: SettingsSectionId) => void;
  } = $props();
</script>

<aside class="flex w-full shrink-0 flex-col border-b bg-card/40 select-none md:w-60 md:border-r md:border-b-0">
  <div class="p-3 pb-2">
    <search class="relative">
      <Search
        class="pointer-events-none absolute left-2.5 top-1/2 size-3.5 -translate-y-1/2 text-muted-foreground"
        aria-hidden="true"
      />
      <Input
        type="search"
        bind:value={searchQuery}
        placeholder={t(locale, "settings.searchPlaceholder")}
        aria-label={t(locale, "settings.searchPlaceholder")}
        class="pl-8"
      />
    </search>
  </div>

  <nav
    aria-label={t(locale, "settings.title")}
    class="flex flex-1 flex-row gap-2 overflow-x-auto overflow-y-auto overscroll-contain px-3 py-2 md:flex-col"
  >
    {#if filteredNavItems.length > 0}
      <div class="space-y-1">
        <div class="px-2 py-1 text-[0.6875rem] font-semibold text-muted-foreground">
          {t(locale, "settings.groupSettings")}
        </div>
        <ul class="flex flex-row gap-1 md:flex-col md:gap-0.5">
          {#each filteredNavItems as item (item.id)}
            {@const active = activeSection === item.id}
            <li>
              <button
                type="button"
                onclick={() => (activeSection = item.id)}
                onpointerenter={() => onPrefetchSection?.(item.id)}
                onfocus={() => onPrefetchSection?.(item.id)}
                aria-current={active ? "page" : undefined}
                class={[
                  "flex w-full items-center gap-2.5 rounded-md px-2.5 py-1.5 text-left text-xs whitespace-nowrap transition-colors cursor-pointer",
                  active
                    ? "bg-accent font-medium text-accent-foreground"
                    : "text-muted-foreground hover:bg-muted/60 hover:text-foreground",
                ].join(" ")}
              >
                {#if item.id === "general"}
                  <Settings class="size-3.5 shrink-0" aria-hidden="true" />
                {:else if item.id === "appearance"}
                  <Palette class="size-3.5 shrink-0" aria-hidden="true" />
                {:else if item.id === "display"}
                  <ListFilter class="size-3.5 shrink-0" aria-hidden="true" />
                {:else if item.id === "companion"}
                  <Bot class="size-3.5 shrink-0" aria-hidden="true" />
                {:else}
                  <Keyboard class="size-3.5 shrink-0" aria-hidden="true" />
                {/if}
                <span class="truncate">{item.label}</span>
              </button>
            </li>
          {/each}
        </ul>
      </div>
    {:else}
      <p class="px-2 py-4 text-xs text-muted-foreground">
        {t(locale, "settings.searchEmpty")}
      </p>
    {/if}
  </nav>
</aside>
