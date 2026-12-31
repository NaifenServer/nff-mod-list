<script lang="ts">
  import type { ModItem } from "../../domain/catalogSchema.js";
  import type { Locale } from "../../domain/locale.js";
  import { getModDescriptionDisplay } from "../../domain/localize/descriptions.js";
  import type { TranslatedDescMode } from "../../domain/userSettings.js";
  import BilingualText from "./BilingualText.svelte";

  let {
    mod,
    locale,
    mode,
    fallback = "",
    lines,
  }: {
    mod: Pick<ModItem, "modId" | "description" | "translatedDescription">;
    locale: Locale;
    mode: TranslatedDescMode;
    fallback?: string;
    lines?: 1 | 2;
  } = $props();

  let hovered = $state(false);
  let hoverHeight = $state(0);
  let locked = $state(false);
  let focused = $state(false);
  let suppressHover = $state(false);

  const display = $derived(getModDescriptionDisplay(mod, locale, mode));
  const clampClass = $derived(
    lines === 1 ? "line-clamp-1" : lines === 2 ? "line-clamp-2" : "",
  );
  const showTranslated = $derived(
    mode === "always" || locked || focused || (hovered && !suppressHover),
  );
  const activeText = $derived.by(() => {
    if (!display) return fallback;
    if (display.translated && (display.defaultToTranslated || showTranslated)) {
      return display.translated;
    }
    return display.original;
  });
  const descKey = $derived(`${clampClass}\u0000${activeText}`);
  let descHost = $state<HTMLElement | null>(null);
  let descAnimation: Animation | undefined;
  let previousDescKey = "";
  let previousDescHeight = 0;
  let pendingDesc: { key: string; from: number; textChanged: boolean } | null = null;

  function shouldAnimateDescription(): boolean {
    if (typeof window === "undefined") return false;
    const motion = document.documentElement.dataset.motion;
    if (motion === "reduce") return false;
    if (motion === "standard") return true;
    return !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }

  $effect.pre(() => {
    const key = descKey;
    const host = descHost;
    if (key === previousDescKey) return;
    const previousKey = previousDescKey;
    previousDescKey = key;
    if (!previousKey || !host) return;
    const separator = key.indexOf("\u0000");
    const previousSeparator = previousKey.indexOf("\u0000");
    const textChanged =
      key.slice(separator + 1) !== previousKey.slice(previousSeparator + 1);
    const from = descAnimation ? host.getBoundingClientRect().height : previousDescHeight;
    descAnimation?.cancel();
    descAnimation = undefined;
    pendingDesc = { key, from, textChanged };
  });

  $effect(() => {
    const key = descKey;
    const host = descHost;
    if (!host) return;
    if (!pendingDesc || pendingDesc.key !== key) {
      previousDescHeight = host.getBoundingClientRect().height;
      return;
    }
    const { from, textChanged } = pendingDesc;
    pendingDesc = null;
    const to = host.getBoundingClientRect().height;
    if ((textChanged || Math.abs(to - from) > 0.5) && shouldAnimateDescription()) {
      descAnimation = host.animate(
        [
          { height: `${from}px`, opacity: textChanged ? 0.6 : 1 },
          { height: `${to}px`, opacity: 1 },
        ],
        { duration: 150, easing: "ease-out" },
      );
    }
    previousDescHeight = to;
  });

  $effect(() => {
    return () => descAnimation?.cancel();
  });

  function handleClick(): void {
    if (typeof window !== "undefined" && window.getSelection()?.toString().trim().length) return;
    if (locked) {
      locked = false;
      if (hovered) suppressHover = true;
    } else {
      locked = true;
    }
  }
</script>

{#snippet descriptionText(text: string)}
  <span bind:this={descHost} class="block overflow-hidden">
    <BilingualText
      {text}
      {locale}
      mode={lines === 1 ? "heading" : "body"}
      class={clampClass}
    />
  </span>
{/snippet}

{#if display}
  {#if display.translated}
    {#if display.defaultToTranslated}
      {@render descriptionText(display.translated)}
    {:else}
      <button
        type="button"
        aria-pressed={locked}
        class="relative w-full cursor-pointer text-left select-text focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onpointerenter={(event) => {
          if (event.pointerType === "touch") return;
          hoverHeight = event.currentTarget.getBoundingClientRect().height;
          hovered = true;
        }}
        onpointerleave={(event) => {
          if (event.pointerType === "touch") return;
          hovered = false;
          hoverHeight = 0;
          suppressHover = false;
        }}
        onclick={handleClick}
        onfocus={(event) => {
          focused = event.currentTarget.matches(":focus-visible");
        }}
        onblur={() => {
          focused = false;
        }}
      >
        {@render descriptionText(activeText)}
        {#if hovered && hoverHeight > 0}
          <span
            aria-hidden="true"
            class="absolute inset-x-0 top-0 select-none"
            style={`height:${hoverHeight}px;`}
          ></span>
        {/if}
      </button>
    {/if}
  {:else}
    {@render descriptionText(display.original)}
  {/if}
{:else if fallback}
  {@render descriptionText(fallback)}
{/if}
