<script lang="ts">
  import { Boxes, ChevronDown, ChevronRight, Plug } from "@lucide/svelte";
  import type { Locale } from "../../../i18n/locale.js";
  import { t } from "../../../i18n/messages.js";
  import LoaderIcon from "../../components/LoaderIcon.svelte";
  import { Badge } from "../../shadcn/lib/badge.js";
  import { hasLoaderIcon } from "../../icons/loaderIcons.js";

  let {
    kind,
    loaderName,
    count,
    collapsed,
    colspan,
    theadHeight,
    locale,
    rowEl = $bindable<HTMLTableRowElement | null>(null),
    onToggle,
  }: {
    kind: "mod" | "plugin";
    loaderName: string;
    count: number;
    collapsed: boolean;
    colspan: number;
    theadHeight: number;
    locale: Locale;
    rowEl?: HTMLTableRowElement | null;
    onToggle: () => void;
  } = $props();

  const isPlugin = $derived(kind === "plugin");
</script>

<tr bind:this={rowEl} style={`scroll-margin-top: ${theadHeight}px;`}>
  <td {colspan} style={`top: ${theadHeight}px;`} class="sticky z-10 p-0" data-companion-sticky="">
    <button
      type="button"
      aria-expanded={!collapsed}
      onclick={onToggle}
      class={[
        "flex w-full flex-wrap items-center justify-between gap-2 border-b px-4 py-2.5 text-left backdrop-blur cursor-pointer select-none",
        isPlugin
          ? "border-violet-500/20 bg-violet-500/[0.08] hover:bg-violet-500/[0.12]"
          : "border-sky-500/20 bg-sky-500/[0.08] hover:bg-sky-500/[0.12]",
      ].join(" ")}
    >
      <span class="flex items-center gap-2">
        {#if collapsed}
          <ChevronRight
            class={["size-4", isPlugin ? "text-violet-600 dark:text-violet-300" : "text-sky-600 dark:text-sky-300"].join(" ")}
            aria-hidden="true"
          />
        {:else}
          <ChevronDown
            class={["size-4", isPlugin ? "text-violet-600 dark:text-violet-300" : "text-sky-600 dark:text-sky-300"].join(" ")}
            aria-hidden="true"
          />
        {/if}
        <span
          class={[
            "inline-flex size-5 items-center justify-center rounded",
            isPlugin
              ? "bg-violet-500/20 text-violet-700 dark:text-violet-300"
              : "bg-sky-500/20 text-sky-700 dark:text-sky-300",
          ].join(" ")}
        >
          {#if hasLoaderIcon(loaderName)}
            <LoaderIcon name={loaderName} size="md" />
          {:else if isPlugin}
            <Plug class="size-3.5" aria-hidden="true" />
          {:else}
            <Boxes class="size-3.5" aria-hidden="true" />
          {/if}
        </span>
        <span
          class={[
            "text-xs font-semibold",
            isPlugin ? "text-violet-950 dark:text-violet-100" : "text-sky-950 dark:text-sky-100",
          ].join(" ")}
        >
          {t(locale, isPlugin ? "list.pluginsSection" : "list.modsSection", { loader: loaderName })}
        </span>
        <Badge
          variant="outline"
          class={[
            "font-mono font-mono-trim text-[0.625rem]",
            isPlugin
              ? "border-violet-500/35 bg-violet-500/10 text-violet-700 hover:border-violet-500/70 dark:text-violet-300 dark:hover:border-violet-400/75"
              : "border-sky-500/35 bg-sky-500/10 text-sky-700 hover:border-sky-500/70 dark:text-sky-300 dark:hover:border-sky-400/75",
          ].join(" ")}
        >
          {count}
        </Badge>
      </span>
      {#if isPlugin}
        <span class="text-[0.6875rem] text-violet-700/90 dark:text-violet-300/90">
          {t(locale, "list.serverOnlyNote")}
        </span>
      {/if}
    </button>
  </td>
</tr>
