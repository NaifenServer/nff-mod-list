<script lang="ts">
  import { autoUpdate, computePosition, flip, offset, shift } from "@floating-ui/dom";
  import { CircleHelp } from "@lucide/svelte";
  import { tick } from "svelte";
  import type { Locale } from "../../../domain/locale.js";
  import type { SortDir, SortField } from "../../../domain/ordering.js";
  import { SIDE_FACET_ORDER, type SideTag } from "../../../domain/side.js";
  import { t, translateSideTag } from "../../../i18n/messages.js";
  import { hidePopoverSafe, showPopoverSafe } from "../../shared/popover.js";
  import type { McPopoverKind } from "../../views/minecraft/types.js";
  import McScrollBox from "./McScrollBox.svelte";

  let {
    id,
    kind,
    controlsRowEl,
    triggerEl,
    filterBtnEl,
    sortBtnEl,
    locale,
    sideFilters,
    sideCounts,
    categoryFilters,
    availableCategories,
    sortBy,
    sortDir,
    onToggleSide,
    onClearSides,
    onToggleCategory,
    onClearCategories,
    onSetSort,
    onClose,
  }: {
    id: string;
    kind: McPopoverKind;
    controlsRowEl: HTMLElement | null;
    triggerEl: HTMLElement | null;
    filterBtnEl: HTMLElement | null;
    sortBtnEl: HTMLElement | null;
    locale: Locale;
    sideFilters: readonly SideTag[];
    sideCounts: Record<SideTag, number>;
    categoryFilters: readonly string[];
    availableCategories: readonly { id: string; label: string; count: number }[];
    sortBy: SortField;
    sortDir: SortDir;
    onToggleSide: (side: SideTag) => void;
    onClearSides: () => void;
    onToggleCategory: (category: string) => void;
    onClearCategories: () => void;
    onSetSort: (field: SortField, dir: SortDir) => void;
    onClose: () => void;
  } = $props();

  const sideHelpId = $props.id();
  let popoverEl = $state<HTMLDivElement | null>(null);
  let pos = $state<{ x: number; y: number }>({ x: 0, y: 0 });
  let width = $state<number | null>(null);
  let catSearch = $state("");

  const showCategorySearch = $derived(availableCategories.length > 8);
  const visibleCategories = $derived.by(() => {
    const q = catSearch.trim().toLowerCase();
    if (!q) return availableCategories;
    return availableCategories.filter((cat) => cat.label.toLowerCase().includes(q));
  });

  $effect(() => {
    const pop = popoverEl;
    const reference = controlsRowEl ?? triggerEl;
    const currentKind = kind;
    if (!pop || !reference || !currentKind) return;

    catSearch = "";
    showPopoverSafe(pop);

    void tick().then(() => {
      pop.querySelector<HTMLElement>("input[type='search'], button")?.focus();
    });

    const update = async () => {
      const refRect = reference.getBoundingClientRect();
      width = Math.min(
        Math.max(230, Math.round(refRect.width)),
        Math.max(230, window.innerWidth - 16),
      );
      const result = await computePosition(reference, pop, {
        placement: "bottom-start",
        strategy: "fixed",
        middleware: [offset(6), flip(), shift({ padding: 8 })],
      });
      pos = { x: result.x, y: result.y };
    };

    const stopAutoUpdate = autoUpdate(reference, pop, () => {
      void update();
    });

    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (pop.contains(target)) return;
      if (filterBtnEl?.contains(target) || sortBtnEl?.contains(target)) return;
      onClose();
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        event.preventDefault();
        event.stopPropagation();
        onClose();
        triggerEl?.focus();
      }
    };

    window.addEventListener("pointerdown", onPointerDown, true);
    window.addEventListener("keydown", onKeyDown, true);

    return () => {
      stopAutoUpdate();
      hidePopoverSafe(pop);
      window.removeEventListener("pointerdown", onPointerDown, true);
      window.removeEventListener("keydown", onKeyDown, true);
    };
  });
</script>

{#if kind}
  <div
    {id}
    bind:this={popoverEl}
    popover="manual"
    role="dialog"
    aria-label={t(locale, kind === "filter" ? "minecraft.filterTitle" : "minecraft.sortTitle")}
    style:left={`${pos.x}px`}
    style:top={`${pos.y}px`}
    style:width={width !== null ? `${width}px` : undefined}
    class="mc-stone-popover"
  >
    <McScrollBox compact class="mc-pop-scrollbox" viewportClass="mc-pop-body">
      {#if kind === "filter"}
        <div class="mc-pop-header">
          <span>{t(locale, "minecraft.filterTitle")}</span>
          <div class="mc-pop-header-actions">
            <button
              type="button"
              class="mc-pop-chip"
              onclick={() => {
                onClearSides();
                onClearCategories();
              }}
            >
              {t(locale, "toolbar.reset")}
            </button>
            <button
              type="button"
              class="mc-pop-chip"
              onclick={() => {
                onClose();
              }}
            >
              {t(locale, "minecraft.done")}
            </button>
          </div>
        </div>

        <div class="mc-pop-section">
          <div class="mc-pop-section-label">
            <span>{t(locale, "sidebar.side")}</span>
            <button
              type="button"
              popovertarget={sideHelpId}
              popovertargetaction="show"
              {...({ interestfor: sideHelpId } as Record<string, string>)}
              aria-label={t(locale, "sidebar.sideHelpLabel")}
              aria-expanded="false"
              class="mc-pop-help-btn"
            >
              <CircleHelp class="mc-pop-help-icon" aria-hidden="true" />
            </button>
          </div>
          <div id={sideHelpId} popover="hint" role="tooltip" class="toggletip mc-toggletip">
            <dl class="mc-toggletip-list space-y-1.5 text-left">
              <div class="mc-toggletip-row">
                <dt class="mc-toggletip-term font-semibold text-foreground" data-side="server">
                  {translateSideTag("server", locale)}
                </dt>
                <dd class="mc-toggletip-desc text-muted-foreground">
                  {t(locale, "sidebar.sideHelpServer")}
                </dd>
              </div>
              <div class="mc-toggletip-row">
                <dt class="mc-toggletip-term font-semibold text-foreground" data-side="client">
                  {translateSideTag("client", locale)}
                </dt>
                <dd class="mc-toggletip-desc text-muted-foreground">
                  {t(locale, "sidebar.sideHelpClient")}
                </dd>
              </div>
              <div class="mc-toggletip-row">
                <dt class="mc-toggletip-term font-semibold text-foreground" data-side="unknown">
                  {translateSideTag("unknown", locale)}
                </dt>
                <dd class="mc-toggletip-desc text-muted-foreground">
                  {t(locale, "sidebar.sideHelpUnknown")}
                </dd>
              </div>
            </dl>
          </div>
          <div class="mc-pop-chip-grid">
            <button
              type="button"
              aria-pressed={sideFilters.length === 0}
              class={["mc-pop-chip", sideFilters.length === 0 ? "mc-pop-active" : ""].join(" ")}
              onclick={() => {
                onClearSides();
              }}
            >
              {t(locale, "sidebar.all")}
            </button>
            {#each SIDE_FACET_ORDER as side (side)}
              {@const active = sideFilters.includes(side)}
              {@const dimmed = sideCounts[side] === 0 && !active}
              <button
                type="button"
                aria-pressed={active}
                class={[
                  "mc-pop-chip",
                  active ? "mc-pop-active" : "",
                  dimmed ? "mc-pop-dimmed" : "",
                ].join(" ")}
                onclick={() => {
                  onToggleSide(side);
                }}
              >
                {translateSideTag(side, locale)} ({sideCounts[side]})
              </button>
            {/each}
          </div>
        </div>

        {#if availableCategories.length > 0}
          <div class="mc-pop-section">
            <div class="mc-pop-section-label">{t(locale, "sidebar.categories")}</div>
            {#if showCategorySearch}
              <input
                type="search"
                bind:value={catSearch}
                aria-label={t(locale, "table.filterCategoryPlaceholder")}
                placeholder={t(locale, "table.filterCategoryPlaceholder")}
                class="mc-pop-search"
              />
            {/if}
            {#if visibleCategories.length === 0}
              <div class="mc-pop-empty">{t(locale, "table.noFilterMatches")}</div>
            {:else}
              <div class="mc-pop-chip-grid">
                {#if !catSearch.trim()}
                  <button
                    type="button"
                    aria-pressed={categoryFilters.length === 0}
                    class={["mc-pop-chip", categoryFilters.length === 0 ? "mc-pop-active" : ""].join(" ")}
                    onclick={() => {
                      onClearCategories();
                    }}
                  >
                    {t(locale, "sidebar.all")}
                  </button>
                {/if}
                {#each visibleCategories as cat (cat.id)}
                  {@const active = categoryFilters.includes(cat.id)}
                  <button
                    type="button"
                    aria-pressed={active}
                    class={["mc-pop-chip", active ? "mc-pop-active" : ""].join(" ")}
                    onclick={() => {
                      onToggleCategory(cat.id);
                    }}
                  >
                    {cat.label} ({cat.count})
                  </button>
                {/each}
              </div>
            {/if}
          </div>
        {/if}
      {:else}
        <div class="mc-pop-header">
          <span>{t(locale, "minecraft.sortTitle")}</span>
          <div class="mc-pop-header-actions">
            <button
              type="button"
              class="mc-pop-chip"
              onclick={() => {
                onSetSort("name", "asc");
              }}
            >
              {t(locale, "minecraft.defaultSort")}
            </button>
            <button
              type="button"
              class="mc-pop-chip"
              onclick={() => {
                onClose();
              }}
            >
              {t(locale, "minecraft.done")}
            </button>
          </div>
        </div>

        <div class="mc-pop-section">
          <div class="mc-pop-section-label">{t(locale, "minecraft.sortByLabel")}</div>
          <div class="mc-pop-chip-grid">
            <button
              type="button"
              aria-pressed={sortBy === "name"}
              class={["mc-pop-chip", sortBy === "name" ? "mc-pop-active" : ""].join(" ")}
              onclick={() => {
                onSetSort("name", sortDir);
              }}
            >
              {t(locale, "toolbar.sortName")}
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "side"}
              class={["mc-pop-chip", sortBy === "side" ? "mc-pop-active" : ""].join(" ")}
              onclick={() => {
                onSetSort("side", sortDir);
              }}
            >
              {t(locale, "toolbar.sortSide")}
            </button>
            <button
              type="button"
              aria-pressed={sortBy === "version"}
              class={["mc-pop-chip", sortBy === "version" ? "mc-pop-active" : ""].join(" ")}
              onclick={() => {
                onSetSort("version", sortDir);
              }}
            >
              {t(locale, "minecraft.sortVersion")}
            </button>
          </div>
        </div>

        <div class="mc-pop-section">
          <div class="mc-pop-section-label">{t(locale, "minecraft.sortDirLabel")}</div>
          <div class="mc-pop-dir-row">
            <button
              type="button"
              aria-pressed={sortDir === "asc"}
              class={["mc-pop-chip mc-pop-dir-btn", sortDir === "asc" ? "mc-pop-active" : ""].join(" ")}
              onclick={() => {
                onSetSort(sortBy, "asc");
              }}
            >
              {t(locale, "minecraft.sortAsc")}
            </button>
            <button
              type="button"
              aria-pressed={sortDir === "desc"}
              class={["mc-pop-chip mc-pop-dir-btn", sortDir === "desc" ? "mc-pop-active" : ""].join(" ")}
              onclick={() => {
                onSetSort(sortBy, "desc");
              }}
            >
              {t(locale, "minecraft.sortDesc")}
            </button>
          </div>
        </div>
      {/if}
    </McScrollBox>
  </div>
{/if}
