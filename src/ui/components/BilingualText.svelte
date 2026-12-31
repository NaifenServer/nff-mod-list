<script lang="ts">
  import type { Locale } from "../../domain/locale.js";
  import { segmentBilingualParts } from "../defaults/rag.js";
  import { classifyScript, resolvePartLang } from "../defaults/script.js";

  let {
    text,
    locale,
    mode = "body",
    class: className = "",
  }: {
    text: string;
    locale: Locale;
    mode?: "heading" | "body";
    class?: string;
  } = $props();

  const script = $derived(classifyScript(text));
  const partLang = $derived(resolvePartLang(text, locale));
  const parts = $derived(segmentBilingualParts(text, locale, mode));
</script>

<span
  lang={partLang}
  data-script={script}
  class={[mode === "body" ? "bilingual-body" : "", className].filter(Boolean).join(" ")}
>
  {#each parts as part, idx (idx)}{#if idx > 0}<wbr />{/if}{part}{/each}
</span>
