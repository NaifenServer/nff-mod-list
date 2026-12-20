<script lang="ts" module>
  import { getContext, setContext } from "svelte";

  export interface ExpandableIconGroupContext {
    isExpanded: (id: string) => boolean;
    markHovered: (id: string) => void;
    setFocused: (id: string) => void;
    clearFocused: (id: string) => void;
  }

  const EXPANDABLE_GROUP_KEY = Symbol("nff-expandable-icon-group");

  export function setExpandableIconGroupContext(ctx: ExpandableIconGroupContext): void {
    setContext(EXPANDABLE_GROUP_KEY, ctx);
  }

  export function getExpandableIconGroupContext(): ExpandableIconGroupContext | null {
    return getContext<ExpandableIconGroupContext | undefined>(EXPANDABLE_GROUP_KEY) ?? null;
  }
</script>

<script lang="ts">
  import { onDestroy, type Snippet } from "svelte";

  let {
    class: className = "",
    children,
  }: {
    class?: string;
    children: Snippet;
  } = $props();

  let hoveredIds = $state<Set<string>>(new Set());
  let focusedId = $state<string | null>(null);
  let leaveTimer: ReturnType<typeof setTimeout> | undefined;

  function clearLeaveTimer(): void {
    if (leaveTimer) {
      clearTimeout(leaveTimer);
      leaveTimer = undefined;
    }
  }

  function handleGroupPointerEnter(): void {
    clearLeaveTimer();
  }

  function handleGroupPointerLeave(): void {
    clearLeaveTimer();
    leaveTimer = setTimeout(() => {
      hoveredIds = new Set();
      leaveTimer = undefined;
    }, 140);
  }

  setExpandableIconGroupContext({
    isExpanded: (id: string) => hoveredIds.has(id) || focusedId === id,
    markHovered: (id: string) => {
      clearLeaveTimer();
      if (!hoveredIds.has(id)) {
        const next = new Set(hoveredIds);
        next.add(id);
        hoveredIds = next;
      }
    },
    setFocused: (id: string) => {
      focusedId = id;
    },
    clearFocused: (id: string) => {
      if (focusedId === id) {
        focusedId = null;
      }
    },
  });

  onDestroy(() => {
    clearLeaveTimer();
  });
</script>

<div
  role="group"
  onpointerenter={handleGroupPointerEnter}
  onpointerleave={handleGroupPointerLeave}
  class={["inline-flex items-center", className].filter(Boolean).join(" ")}
>
  {@render children()}
</div>
