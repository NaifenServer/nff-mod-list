<script lang="ts">
  import { Bot } from "@lucide/svelte";
  import { getModDescriptionDisplay } from "../../domain/catalog.js";
  import type { Locale, ModItem, TranslatedDescMode } from "../../domain/schema.js";

  let {
    mod,
    locale,
    mode,
    fallback = "",
    lines,
  }: {
    mod: Pick<ModItem, "description" | "translatedDescription">;
    locale: Locale;
    mode: TranslatedDescMode;
    fallback?: string;
    lines?: 1 | 2;
  } = $props();

  let hovered = $state(false);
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

  function handleClick(): void {
    if (locked) {
      locked = false;
      if (hovered) suppressHover = true;
    } else {
      locked = true;
    }
  }
</script>

{#if display}
  {#if display.translated}
    {#if mode === "always"}
      <span class="flex w-full items-center gap-1.5">
        <span
          class="-my-0.5 -ml-1 inline-flex size-5 shrink-0 items-center justify-center text-sky-700 dark:text-sky-300"
        >
          <Bot class="size-4" aria-hidden="true" />
        </span>
        <span class="grid min-w-0 flex-1 text-left">
          <span
            class={[
              "desc-original",
              clampClass,
              "col-start-1 row-start-1",
              showTranslated ? "invisible" : "visible",
            ]}
          >
            {display.original}
          </span>
          <span
            class={[
              "desc-translated",
              clampClass,
              "col-start-1 row-start-1",
              showTranslated ? "visible" : "invisible",
            ]}
          >
            {display.translated}
          </span>
        </span>
      </span>
    {:else}
      <button
        type="button"
        aria-pressed={locked}
        class="flex w-full items-center gap-1.5 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring"
        onpointerenter={(event) => {
          if (event.pointerType !== "touch") hovered = true;
        }}
        onpointerleave={(event) => {
          if (event.pointerType === "touch") return;
          hovered = false;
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
        <span
          class={[
            "-my-0.5 -ml-1 inline-flex size-5 shrink-0 items-center justify-center transition-colors duration-150 motion-reduce:transition-none",
            showTranslated
              ? "text-sky-700 dark:text-sky-300"
              : "text-muted-foreground",
          ].join(" ")}
        >
          <Bot class="size-4" aria-hidden="true" />
        </span>
        <span class="grid min-w-0 flex-1 text-left">
          <span
            class={[
              "desc-original",
              clampClass,
              "col-start-1 row-start-1",
              showTranslated ? "invisible" : "visible",
            ]}
          >
            {display.original}
          </span>
          <span
            class={[
              "desc-translated",
              clampClass,
              "col-start-1 row-start-1",
              showTranslated ? "visible" : "invisible",
            ]}
          >
            {display.translated}
          </span>
        </span>
      </button>
    {/if}
  {:else}
    <span class={clampClass}>{display.original}</span>
  {/if}
{:else if fallback}
  <span class={clampClass}>{fallback}</span>
{/if}
