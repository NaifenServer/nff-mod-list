<script lang="ts">
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import type {
    ActiveVariantRing,
    PaletteItem,
    VariantFormulaToken,
    VariantMeaningPart,
  } from "../../commandPalette/types.js";

  interface Props {
    locale: Locale;
    activeVariants: ActiveVariantRing;
    variantItems: PaletteItem[];
    selectedItemId: string | undefined;
    compactMeanings: boolean;
    variantGridEl?: HTMLDivElement | null;
    onPointerMove: (event: PointerEvent, item: PaletteItem) => void;
    onExecute: (item: PaletteItem) => void;
  }

  let {
    locale,
    activeVariants,
    variantItems,
    selectedItemId,
    compactMeanings,
    variantGridEl = $bindable<HTMLDivElement | null>(null),
    onPointerMove,
    onExecute,
  }: Props = $props();

  function formulaTokenClass(token: VariantFormulaToken): string {
    const base =
      token.kind === "paren"
        ? "vt vtParen"
        : token.kind === "slot"
          ? "vt vtSlot"
          : token.text === "NOT"
            ? "vt vtNot"
            : token.text === "OR"
              ? "vt vtOr"
              : "vt vtAnd";
    return token.diff ? `${base} vtDiff` : base;
  }

  function meaningPartClass(part: VariantMeaningPart): string {
    switch (part.kind) {
      case "exclude":
        return "mpExclude";
      case "include":
        return "mpInclude";
      case "and":
        return "mpAnd";
      case "or":
        return "mpOr";
      case "paren":
        return "mpParen";
      case "val":
        return "mpVal";
      case "punct":
        return "mpPunct";
    }
  }
</script>

<div role="group" aria-labelledby="cmd-group-query-variants">
  <div
    id="cmd-group-query-variants"
    class="flex items-center justify-between gap-2 px-2.5 py-1.5 text-[0.6875rem] font-medium text-muted-foreground"
  >
    <span>{t(locale, "palette.variantsHeading")}</span>
    <kbd
      class="rounded border bg-muted/60 px-1.5 py-0.5 font-mono font-mono-trim text-[0.625rem] [@media(pointer:coarse)]:hidden"
    >
      Tab ↻ {activeVariants.activeIdx + 1}/{activeVariants.variants.length}
    </kbd>
  </div>
  <div
    bind:this={variantGridEl}
    class="variantRowsGrid"
    data-compact-meanings={compactMeanings ? "true" : "false"}
  >
    {#each activeVariants.variants as variant, idx (variant.id)}
      {const isSelected = $derived(selectedItemId === variant.id)}
      {const isActive = $derived(idx === activeVariants.activeIdx)}
      <button
        id={`cmd-opt-${variant.id}`}
        type="button"
        role="option"
        tabindex={-1}
        aria-selected={isSelected}
        data-item-id={variant.id}
        data-selected={isSelected ? "" : undefined}
        data-active={isActive ? "" : undefined}
        onpointermove={(e) => onPointerMove(e, variantItems[idx])}
        onclick={() => onExecute(variantItems[idx])}
        class="variantRow touch-target-compact"
      >
        <span class="variantCheck" aria-hidden="true">{isActive ? "✓" : ""}</span>
        <span class="variantFormulaCol">
          {#each variant.formula as token, tIdx (tIdx)}<span class={formulaTokenClass(token)}>{
              token.text
            }</span>{/each}
        </span>
        <span class="variantRowSpacer" aria-hidden="true"></span>
        <span class="variantMeaningCol">
          <span class="variantMeaningFull">
            {#each variant.meaningParts as part, pIdx (pIdx)}<span class={meaningPartClass(part)}>{
                part.text
              }</span>{/each}
          </span>
          <span class="variantMeaningCompact">
            {#each variant.meaningParts as part, pIdx (pIdx)}<span class={meaningPartClass(part)}>{
                part.kind === "val" && part.slot ? part.slot : part.text
              }</span>{/each}
          </span>
        </span>
        <span class="variantCount">{variant.matches}</span>
      </button>
    {/each}
  </div>
</div>
