<script lang="ts">
  import { Search } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import type { PaletteModelResult } from "../../commandPalette/types.js";
  import {
    highlightAnalyzedQuery,
    queryActiveSegmentIndexes,
    querySegmentClass,
  } from "../../query/highlight.js";
  import RollingNumber from "../RollingNumber.svelte";

  interface Props {
    locale: Locale;
    model: PaletteModelResult;
    searchValue: string;
    caretIndex: number;
    selectedDomId: string | undefined;
    inputEl?: HTMLTextAreaElement | null;
    mirrorEl?: HTMLDivElement | null;
    minecraft?: boolean;
    onKeydown: (event: KeyboardEvent) => void;
    onInput: (nextValue: string) => void;
    onCaretSync: () => void;
    onMirrorScroll: () => void;
  }

  let {
    locale,
    model,
    searchValue = $bindable(""),
    caretIndex,
    selectedDomId,
    inputEl = $bindable<HTMLTextAreaElement | null>(null),
    mirrorEl = $bindable<HTMLDivElement | null>(null),
    minecraft = false,
    onKeydown,
    onInput,
    onCaretSync,
    onMirrorScroll,
  }: Props = $props();

  const PLACEHOLDER_TOKEN = "__KEY__";

  function buildPlaceholderParts(loc: Locale) {
    const template = t(loc, "palette.inputPlaceholder", { key: PLACEHOLDER_TOKEN });
    const idx = template.indexOf(PLACEHOLDER_TOKEN);
    if (idx === -1) return { before: template, hasKey: false, after: "" };
    return {
      before: template.slice(0, idx),
      hasKey: true,
      after: template.slice(idx + PLACEHOLDER_TOKEN.length),
    };
  }

  const highlightSegments = $derived(highlightAnalyzedQuery(model.analysis));
  const activeHighlightIndexes = $derived(
    queryActiveSegmentIndexes(highlightSegments, caretIndex),
  );
  const placeholderParts = $derived(buildPlaceholderParts(locale));
</script>

<!-- Input Bar -->
<div
  class={[
    "group flex shrink-0 items-center gap-2.5 px-3.5 py-2.5",
    minecraft ? "" : "border-b",
  ].join(" ")}
>
  {#if minecraft}
    <span class="mcChatSlash select-none" aria-hidden="true">/</span>
  {:else}
    <Search
      aria-hidden="true"
      class="commandPaletteSearchIcon size-4 shrink-0 text-muted-foreground transition-colors duration-150 group-focus-within:text-foreground"
    />
  {/if}
  <div class="relative min-w-0 flex-1">
    {#if searchValue.length === 0}
      <div
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-0 flex items-center gap-1 select-none text-sm leading-5 text-muted-foreground"
      >
        <span>{placeholderParts.before}</span>{#if placeholderParts.hasKey}<kbd
            class="rounded border bg-background px-1 py-0 font-mono font-mono-trim text-[0.6875rem] text-foreground shadow-2xs [@media(pointer:coarse)]:hidden"
          >:</kbd><span class="hidden [@media(pointer:coarse)]:inline">:</span>{/if}<span>{
          placeholderParts.after
        }</span>
      </div>
    {:else}
      <div
        bind:this={mirrorEl}
        aria-hidden="true"
        class="pointer-events-none absolute inset-0 z-0 select-none overflow-hidden whitespace-pre-wrap text-sm leading-5 text-transparent [overflow-wrap:anywhere]"
      >
        {#each highlightSegments as segment, index (index)}<span
            class={querySegmentClass(segment, activeHighlightIndexes.includes(index))}
          >{segment.text}</span>{/each}
      </div>
    {/if}
    <textarea
      bind:this={inputEl}
      bind:value={searchValue}
      rows={1}
      role="combobox"
      aria-label={t(locale, "palette.title")}
      aria-expanded="true"
      aria-autocomplete="list"
      aria-controls="command-palette-listbox"
      aria-activedescendant={selectedDomId}
      aria-describedby={model.analysis.primaryError ? "command-palette-diagnostic" : undefined}
      autocomplete="off"
      autocorrect="off"
      spellcheck={false}
      placeholder=""
      onkeydown={onKeydown}
      oninput={(event) => onInput(event.currentTarget.value)}
      onclick={onCaretSync}
      onkeyup={onCaretSync}
      onselect={onCaretSync}
      onscroll={onMirrorScroll}
      class="relative z-10 block w-full resize-none overflow-hidden bg-transparent p-0 text-sm leading-5 text-foreground focus:outline-none [overflow-wrap:anywhere]"
    ></textarea>
  </div>
  {#if !model.hasHardErrors && (model.mode === "query" || model.matchedModsCount > 0)}
    <span
      class="inline-flex h-5 shrink-0 items-center rounded border bg-muted/60 px-1.5 font-mono text-[0.65625rem] leading-none text-muted-foreground select-none"
    >
      <RollingNumber value={model.matchedModsCount} live />
    </span>
  {/if}
</div>
