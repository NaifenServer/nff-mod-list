<script lang="ts">
  import type { Snippet } from "svelte";
  import {
    computeScrollThumbMetrics,
    computeScrollTopFromDrag,
    computeScrollTopFromTrackClick,
    type ScrollThumbMetrics,
  } from "../../views/minecraft/scrollbar.js";

  let {
    viewportEl = $bindable<HTMLDivElement | null>(null),
    class: outerClass = "",
    viewportClass = "",
    compact = false,
    role,
    id,
    ariaLabelledby,
    companionSurface,
    companionScroll = false,
    children,
  }: {
    viewportEl?: HTMLDivElement | null;
    class?: string;
    viewportClass?: string;
    compact?: boolean;
    role?: string;
    id?: string;
    ariaLabelledby?: string;
    companionSurface?: "ledge";
    companionScroll?: boolean;
    children: Snippet;
  } = $props();

  let trackEl = $state<HTMLDivElement | null>(null);
  let dragging = $state(false);
  let metrics = $state<ScrollThumbMetrics>({
    canScroll: false,
    thumbHeight: 40,
    thumbTop: 0,
    maxThumbTop: 0,
    scrollable: 0,
  });

  let dragStartY = 0;
  let dragStartScrollTop = 0;
  let mutationRaf = 0;

  function syncMetrics(): void {
    const vp = viewportEl;
    const track = trackEl;
    if (!vp || !track) return;
    const trackStyle = getComputedStyle(track);
    const padY =
      (Number.parseFloat(trackStyle.paddingTop) || 0) +
      (Number.parseFloat(trackStyle.paddingBottom) || 0);
    const trackInnerHeight = Math.max(0, track.clientHeight - padY);
    metrics = computeScrollThumbMetrics({
      clientHeight: vp.clientHeight,
      scrollHeight: vp.scrollHeight,
      scrollTop: vp.scrollTop,
      trackInnerHeight,
    });
  }

  function scheduleSync(): void {
    if (mutationRaf !== 0) return;
    mutationRaf = requestAnimationFrame(() => {
      mutationRaf = 0;
      syncMetrics();
    });
  }

  $effect(() => {
    const vp = viewportEl;
    const track = trackEl;
    if (!vp || !track) return;

    syncMetrics();

    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => syncMetrics()) : null;
    ro?.observe(vp);
    ro?.observe(track);

    const mo =
      typeof MutationObserver !== "undefined" ? new MutationObserver(() => scheduleSync()) : null;
    mo?.observe(vp, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style"],
    });

    return () => {
      ro?.disconnect();
      mo?.disconnect();
      if (mutationRaf !== 0) {
        cancelAnimationFrame(mutationRaf);
        mutationRaf = 0;
      }
    };
  });

  function handleThumbPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !metrics.canScroll || !viewportEl) return;
    event.preventDefault();
    event.stopPropagation();
    const target = event.currentTarget as HTMLDivElement;
    target.setPointerCapture(event.pointerId);
    dragging = true;
    dragStartY = event.clientY;
    dragStartScrollTop = viewportEl.scrollTop;
  }

  function handleThumbPointerMove(event: PointerEvent): void {
    if (!dragging || !viewportEl) return;
    viewportEl.scrollTop = computeScrollTopFromDrag({
      startScrollTop: dragStartScrollTop,
      deltaY: event.clientY - dragStartY,
      maxThumbTop: metrics.maxThumbTop,
      scrollable: metrics.scrollable,
    });
  }

  function handleThumbPointerEnd(event: PointerEvent): void {
    if (!dragging) return;
    dragging = false;
    const target = event.currentTarget as HTMLDivElement;
    try {
      target.releasePointerCapture(event.pointerId);
    } catch {
      // Ignore if pointer capture is already released.
    }
  }

  function handleTrackPointerDown(event: PointerEvent): void {
    if (event.button !== 0 || !metrics.canScroll || !viewportEl || !trackEl) return;
    if (event.target !== trackEl) return;
    event.preventDefault();
    const rect = trackEl.getBoundingClientRect();
    const style = getComputedStyle(trackEl);
    const padTop = Number.parseFloat(style.paddingTop) || 0;
    viewportEl.scrollTop = computeScrollTopFromTrackClick({
      clickOffsetY: event.clientY - rect.top - padTop,
      thumbHeight: metrics.thumbHeight,
      maxThumbTop: metrics.maxThumbTop,
      scrollable: metrics.scrollable,
    });
  }
</script>

<div class={["mc-scrollbox", compact ? "mc-scrollbox-compact" : "", outerClass].filter(Boolean).join(" ")}>
  <div
    bind:this={viewportEl}
    {id}
    {role}
    aria-labelledby={ariaLabelledby}
    data-companion-surface={companionSurface}
    data-companion-scroll={companionScroll ? "" : undefined}
    class={["mc-scrollbox-viewport", viewportClass].filter(Boolean).join(" ")}
    onscroll={syncMetrics}
  >
    {@render children()}
  </div>
  <div
    bind:this={trackEl}
    class="mc-scrollbox-track"
    aria-hidden="true"
    onpointerdown={handleTrackPointerDown}
  >
    <div
      class={[
        "mc-scrollbox-thumb",
        metrics.canScroll ? "" : "is-disabled",
        dragging ? "is-dragging" : "",
      ]
        .filter(Boolean)
        .join(" ")}
      style={`height:${metrics.thumbHeight}px;transform:translateY(${metrics.thumbTop}px);`}
      onpointerdown={handleThumbPointerDown}
      onpointermove={handleThumbPointerMove}
      onpointerup={handleThumbPointerEnd}
      onpointercancel={handleThumbPointerEnd}
    >
    </div>
  </div>
</div>
