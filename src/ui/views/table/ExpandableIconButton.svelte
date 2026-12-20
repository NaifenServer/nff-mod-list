<script lang="ts">
  import type { Snippet } from "svelte";

  let {
    label,
    disabled = false,
    size = "xs",
    onclick,
    children,
  }: {
    label: string;
    disabled?: boolean;
    size?: "sm" | "xs";
    onclick: () => void;
    children: Snippet;
  } = $props();
</script>

<button
  type="button"
  {disabled}
  {onclick}
  aria-label={label}
  class={[
    "group inline-flex cursor-pointer items-center justify-center rounded-md border border-input bg-background px-2 font-medium text-foreground shadow-2xs transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
    size === "sm" ? "min-h-7 text-xs" : "min-h-6 text-[0.6875rem]",
  ].join(" ")}
>
  <span class="inline-flex shrink-0 items-center justify-center">
    {@render children()}
  </span>
  <span
    class="grid grid-cols-[0fr] opacity-0 transition-[grid-template-columns,opacity,margin] duration-200 ease-out motion-reduce:transition-none group-hover:ml-1.5 group-hover:grid-cols-[1fr] group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:grid-cols-[1fr] group-focus-visible:opacity-100"
  >
    <span class="overflow-hidden whitespace-nowrap">{label}</span>
  </span>
</button>
