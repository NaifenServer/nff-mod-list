<script lang="ts">
  import { Pencil, RotateCcw } from "@lucide/svelte";
  import type { Locale } from "../../../domain/locale.js";
  import { t } from "../../../i18n/messages.js";
  import { Button } from "../../shadcn/lib/button.js";

  let {
    locale,
    onResetFilters,
    onEditQuery,
  }: {
    locale: Locale;
    onResetFilters: () => void;
    onEditQuery: () => void;
  } = $props();
</script>

<div class="flex-1 min-h-0 flex flex-col items-center justify-center rounded-xl border bg-card p-10 text-center text-xs text-muted-foreground shadow-xs gap-2 select-none">
  <p class="font-medium text-foreground">{t(locale, "filterView.emptyTitle")}</p>
  <p>{t(locale, "filterView.emptyHint")}</p>
  <div class="mt-2 flex flex-wrap items-center gap-2">
    <Button variant="outline" size="sm" onclick={onResetFilters}>
      <RotateCcw aria-hidden="true" />
      <span>{t(locale, "list.resetFilters")}</span>
    </Button>
    <Button variant="secondary" size="sm" onclick={onEditQuery}>
      <Pencil class="size-3.5" aria-hidden="true" />
      <span>{t(locale, "filterView.editQuery")}</span>
    </Button>
  </div>
</div>
