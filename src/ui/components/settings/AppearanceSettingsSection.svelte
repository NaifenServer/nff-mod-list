<script lang="ts">
  import { Check, Monitor, Moon, Sun } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import type { PageView, ThemeMode } from "../../../domain/appearance.js";
  import type { MotionMode } from "../../../domain/userSettings.js";
  import { t, translateTheme } from "../../../i18n/messages.js";
  import { PAGE_VIEWS } from "../../views/registry.js";
  import { Badge } from "../../shadcn/lib/badge.js";
  import * as Select from "../../shadcn/lib/select.js";
  import ThemePreviewGraphic from "./ThemePreviewGraphic.svelte";
  import ViewPreviewGraphic, { type ViewPreviewId } from "./ViewPreviewGraphic.svelte";
  import SettingsRow from "./SettingsRow.svelte";

  let {
    locale,
    theme,
    view,
    motionMode,
    onSetTheme,
    onSetView,
    onMotionModeChange,
    onPrefetchView,
  }: {
    locale: Locale;
    theme: ThemeMode;
    view: PageView;
    motionMode: MotionMode;
    onSetTheme: (next: ThemeMode) => void;
    onSetView: (next: PageView) => void;
    onMotionModeChange: (mode: MotionMode) => void;
    onPrefetchView?: (viewId: PageView) => void;
  } = $props();

  const themeOptions: readonly ThemeMode[] = ["auto", "light", "dark"];

  type ViewCard =
    | { id: PageView; label: string; desc: string; comingSoon?: false }
    | { id: ViewPreviewId; label: string; desc: string; comingSoon: true };

  const viewCards = $derived.by<ViewCard[]>(() => {
    const registered: ViewCard[] = PAGE_VIEWS.map((opt) => ({
      id: opt.id,
      label: t(locale, opt.labelKey),
      desc: t(locale, opt.descKey),
    }));
    const registeredIds = new Set(registered.map((item) => item.id));
    const upcoming: ViewCard[] = [
      {
        id: "pixel",
        label: t(locale, "view.pixelLabel"),
        desc: t(locale, "view.pixelDesc"),
        comingSoon: true,
      },
    ];
    return [...registered, ...upcoming.filter((item) => !registeredIds.has(item.id))];
  });
</script>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground">
    {t(locale, "settings.subTheme")}
  </h3>
  <div class="rounded-xl border bg-card/50 p-4">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {#each themeOptions as mode (mode)}
        {@const active = theme === mode}
        <button
          type="button"
          onclick={() => onSetTheme(mode)}
          aria-pressed={active}
          class={[
            "flex flex-col gap-2.5 rounded-lg border p-2.5 text-left transition-colors cursor-pointer",
            active
              ? "border-primary bg-accent/60 shadow-xs"
              : "border-border bg-background/60 hover:bg-muted/50",
          ].join(" ")}
        >
          <ThemePreviewGraphic {mode} splitStyle="vertical" />
          <div class="flex items-center justify-between gap-2 text-xs font-medium">
            <span class="flex items-center gap-1.5">
              {#if mode === "light"}
                <Sun class="size-3.5 text-muted-foreground" aria-hidden="true" />
              {:else if mode === "dark"}
                <Moon class="size-3.5 text-muted-foreground" aria-hidden="true" />
              {:else}
                <Monitor class="size-3.5 text-muted-foreground" aria-hidden="true" />
              {/if}
              <span>{translateTheme(mode, locale)}</span>
            </span>
            {#if active}
              <Check class="size-3.5 text-primary" aria-hidden="true" />
            {/if}
          </div>
        </button>
      {/each}
    </div>
  </div>
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground">
    {t(locale, "settings.subView")}
  </h3>
  <div class="rounded-xl border bg-card/50 p-4">
    <div class="grid grid-cols-1 gap-3 sm:grid-cols-3">
      {#each viewCards as card (card.id)}
        {@const active = view === card.id}
        <button
          type="button"
          disabled={card.comingSoon}
          onclick={() => {
            if (!card.comingSoon) onSetView(card.id);
          }}
          onpointerenter={() => {
            if (!card.comingSoon) onPrefetchView?.(card.id);
          }}
          onfocus={() => {
            if (!card.comingSoon) onPrefetchView?.(card.id);
          }}
          aria-pressed={active}
          class={[
            "flex flex-col gap-2.5 rounded-lg border p-2.5 text-left transition-colors",
            card.comingSoon
              ? "border-border bg-background/35 opacity-55 cursor-not-allowed"
              : active
                ? "border-primary bg-accent/60 shadow-xs cursor-pointer"
                : "border-border bg-background/60 hover:bg-muted/50 cursor-pointer",
          ].join(" ")}
        >
          <div class={card.comingSoon ? "grayscale-[0.35]" : ""}>
            <ViewPreviewGraphic viewId={card.id} />
          </div>
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-1.5">
              <span class="flex flex-wrap items-center gap-1.5 text-xs font-medium">
                <span>{card.label}</span>
                {#if card.comingSoon}
                  <Badge variant="muted">{t(locale, "settings.comingSoon")}</Badge>
                {/if}
              </span>
              {#if active}
                <Check class="size-3.5 shrink-0 text-primary" aria-hidden="true" />
              {/if}
            </div>
            <p class="text-[0.6875rem] leading-snug text-muted-foreground">
              {card.desc}
            </p>
          </div>
        </button>
      {/each}
    </div>
  </div>
</section>

<section class="space-y-2">
  <h3 class="text-xs font-medium text-foreground">
    {t(locale, "settings.subMotion")}
  </h3>
  <div class="divide-y divide-border rounded-xl border bg-card/50">
    <SettingsRow label={t(locale, "settings.motionMode")}>
      <Select.Root
        type="single"
        value={motionMode}
        onValueChange={(v) => onMotionModeChange(v as MotionMode)}
      >
        <Select.Trigger class="w-32" aria-label={t(locale, "settings.motionMode")}>
          <span>
            {
              motionMode === "reduce"
              ? t(locale, "settings.motionReduce")
              : motionMode === "standard"
                ? t(locale, "settings.motionStandard")
                : t(locale, "settings.motionSystem")
            }
          </span>
        </Select.Trigger>
        <Select.Content>
          <Select.Item value="standard" label={t(locale, "settings.motionStandard")} />
          <Select.Item value="system" label={t(locale, "settings.motionSystem")} />
          <Select.Item value="reduce" label={t(locale, "settings.motionReduce")} />
        </Select.Content>
      </Select.Root>
    </SettingsRow>
  </div>
</section>
