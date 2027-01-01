<script lang="ts">
  import type { Snippet } from "svelte";
  import { getExpandableIconGroupContext } from "./ExpandableIconGroup.svelte";

  let {
    label,
    shortcut,
    disabled = false,
    size = "xs",
    class: className = "",
    onclick,
    onPrefetch,
    children,
  }: {
    label: string;
    shortcut?: string;
    disabled?: boolean;
    size?: "sm" | "xs";
    class?: string;
    onclick: () => void;
    onPrefetch?: () => void;
    children: Snippet;
  } = $props();

  const id = $props.id();
  const group = getExpandableIconGroupContext();
  const expanded = $derived(group ? !disabled && group.isExpanded(id) : false);

  function handlePointerEnter(event: PointerEvent): void {
    if (!disabled) onPrefetch?.();
    if (!group || disabled || event.pointerType === "touch") return;
    group.markHovered(id);
  }

  function handleFocus(event: FocusEvent): void {
    if (!disabled) onPrefetch?.();
    if (!group || disabled) return;
    const target = event.currentTarget as HTMLElement | null;
    if (target?.matches(":focus-visible")) {
      group.setFocused(id);
    }
  }

  function handleBlur(): void {
    group?.clearFocused(id);
  }
</script>

<button
  type="button"
  data-expandable-button=""
  {disabled}
  {onclick}
  onpointerenter={handlePointerEnter}
  onfocus={handleFocus}
  onblur={handleBlur}
  aria-label={label}
  class={[
    "touch-target-compact group inline-flex min-w-0 max-w-full cursor-pointer items-center justify-center rounded-md border border-input bg-background px-2 font-medium text-foreground shadow-2xs select-none transition-colors hover:bg-accent hover:text-accent-foreground disabled:pointer-events-none disabled:opacity-50",
    size === "sm" ? "min-h-7 text-xs" : "min-h-6 text-[0.6875rem]",
    className,
  ].filter(Boolean).join(" ")}
>
  <span class="inline-flex shrink-0 items-center justify-center">
    {@render children()}
  </span>
  <span
    data-expandable-label=""
    class={[
      "grid transition-[grid-template-columns,opacity,margin] duration-200 ease-out motion-reduce:transition-none",
      group
        ? expanded
          ? "ml-1.5 grid-cols-[1fr] opacity-100"
          : "grid-cols-[0fr] opacity-0"
        : "grid-cols-[0fr] opacity-0 group-hover:ml-1.5 group-hover:grid-cols-[1fr] group-hover:opacity-100 group-focus-visible:ml-1.5 group-focus-visible:grid-cols-[1fr] group-focus-visible:opacity-100",
    ].join(" ")}
  >
    <span class="overflow-hidden whitespace-nowrap">{label}</span>
  </span>
  {#if shortcut}
    <span
      data-expandable-shortcut=""
      class="hidden shrink-0 items-center gap-1 [@media(pointer:coarse)]:hidden"
    >
      <kbd
        aria-hidden="true"
        class="rounded border bg-muted px-1.5 py-0.5 font-mono text-[0.625rem] text-muted-foreground"
      >
        {shortcut}
      </kbd>
    </span>
  {/if}
</button>
