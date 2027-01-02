<script lang="ts">
  import type { ThemeMode } from "../../../domain/appearance.js";

  let {
    mode,
    splitStyle = "vertical",
  }: {
    mode: ThemeMode;
    splitStyle?: "diagonal" | "vertical";
  } = $props();

  const darkClipStyle = $derived(
    splitStyle === "vertical"
      ? "clip-path: inset(0 0 0 50%);"
      : "clip-path: polygon(58% 0, 100% 0, 100% 100%, 42% 100%);",
  );
</script>

{#snippet miniatureUi(tone: "light" | "dark")}
  {const isDark = $derived(tone === "dark")}
  <div
    class={[
      "flex h-full w-full select-none overflow-hidden",
      isDark ? "bg-zinc-950 text-zinc-100" : "bg-white text-zinc-900",
    ].join(" ")}
  >
    <div
      class={[
        "flex w-[30%] shrink-0 flex-col justify-between border-r p-2",
        isDark ? "border-white/10 bg-zinc-900/90" : "border-zinc-200 bg-zinc-100/90",
      ].join(" ")}
    >
      <div class="space-y-1.5">
        <div class={["h-2 w-4/5 rounded-[3px]", isDark ? "bg-zinc-700" : "bg-zinc-300"].join(" ")}>
        </div>
        <div class={["h-2.5 w-full rounded-[3px]", isDark ? "bg-zinc-100/90" : "bg-zinc-900/90"].join(" ")}>
        </div>
        <div class={["h-2 w-3/4 rounded-[3px]", isDark ? "bg-zinc-800" : "bg-zinc-200"].join(" ")}>
        </div>
      </div>
      <div class={["h-1.5 w-2/3 rounded-[2px]", isDark ? "bg-zinc-800" : "bg-zinc-200"].join(" ")}>
      </div>
    </div>

    <div class="flex flex-1 flex-col gap-1.5 p-2">
      <div
        class={[
          "h-2.5 w-full rounded-[3px] border",
          isDark ? "border-white/10 bg-zinc-900" : "border-zinc-200 bg-zinc-50",
        ].join(" ")}
      >
      </div>

      <div
        class={[
          "flex items-center justify-between gap-1.5 rounded-[4px] border px-1.5 py-1",
          isDark ? "border-white/10 bg-zinc-900/70" : "border-zinc-200/80 bg-zinc-50/70",
        ].join(" ")}
      >
        <div class="flex min-w-0 flex-1 items-center gap-1.5">
          <div class={["size-3 shrink-0 rounded-[3px]", isDark ? "bg-zinc-800" : "bg-zinc-200"].join(" ")}>
          </div>
          <div class="flex-1 space-y-0.5">
            <div class={["h-1.5 w-3/5 rounded-full", isDark ? "bg-zinc-200" : "bg-zinc-800"].join(" ")}>
            </div>
            <div class={["h-1 w-4/5 rounded-full", isDark ? "bg-zinc-600" : "bg-zinc-400"].join(" ")}>
            </div>
          </div>
        </div>
        <span
          class={["size-1.5 shrink-0 rounded-full", isDark ? "bg-emerald-400" : "bg-emerald-600"].join(" ")}
        ></span>
      </div>

      <div
        class={[
          "flex items-center justify-between gap-1.5 rounded-[4px] border px-1.5 py-1",
          isDark ? "border-white/10 bg-zinc-900/70" : "border-zinc-200/80 bg-zinc-50/70",
        ].join(" ")}
      >
        <div class="flex min-w-0 flex-1 items-center gap-1.5">
          <div class={["size-3 shrink-0 rounded-[3px]", isDark ? "bg-zinc-800" : "bg-zinc-200"].join(" ")}>
          </div>
          <div class="flex-1 space-y-0.5">
            <div class={["h-1.5 w-2/5 rounded-full", isDark ? "bg-zinc-200" : "bg-zinc-800"].join(" ")}>
            </div>
            <div class={["h-1 w-3/4 rounded-full", isDark ? "bg-zinc-600" : "bg-zinc-400"].join(" ")}>
            </div>
          </div>
        </div>
        <span
          class={["size-1.5 shrink-0 rounded-full", isDark ? "bg-amber-300" : "bg-amber-600"].join(" ")}
        ></span>
      </div>
    </div>
  </div>
{/snippet}

<div
  aria-hidden="true"
  class="relative h-20 w-full overflow-hidden rounded-md border border-border bg-background"
>
  {#if mode === "light"}
    {@render miniatureUi("light")}
  {:else if mode === "dark"}
    {@render miniatureUi("dark")}
  {:else}
    <div class="absolute inset-0">
      {@render miniatureUi("light")}
    </div>
    <div class="absolute inset-0" style={darkClipStyle}>
      {@render miniatureUi("dark")}
    </div>
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      class="pointer-events-none absolute inset-0 h-full w-full"
    >
      {#if splitStyle === "vertical"}
        <line
          x1="50"
          y1="0"
          x2="50"
          y2="100"
          stroke="currentColor"
          stroke-opacity="0.25"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
      {:else}
        <line
          x1="58"
          y1="0"
          x2="42"
          y2="100"
          stroke="currentColor"
          stroke-opacity="0.25"
          stroke-width="1"
          vector-effect="non-scaling-stroke"
        />
      {/if}
    </svg>
  {/if}
</div>
