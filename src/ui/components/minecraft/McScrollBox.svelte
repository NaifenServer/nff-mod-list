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
  let nativeScrollbarWidth = $state(0);
  let metrics = $state<ScrollThumbMetrics>({
    canScroll: false,
    thumbHeight: 0,
    thumbTop: 0,
    maxThumbTop: 0,
    scrollable: 0,
  });

  let dragStartY = 0;
  let dragStartScrollTop = 0;
  let mutationRaf = 0;

  function syncMetrics(): void {
    const vp = viewportEl;
    if (!vp) return;

    const vpStyle = getComputedStyle(vp);
    const borderX =
      (Number.parseFloat(vpStyle.borderLeftWidth) || 0) +
      (Number.parseFloat(vpStyle.borderRightWidth) || 0);
    const measuredNativeBar = Math.max(0, vp.offsetWidth - vp.clientWidth - borderX);
    if (measuredNativeBar !== nativeScrollbarWidth) {
      nativeScrollbarWidth = measuredNativeBar;
    }

    let trackInnerHeight: number;
    const track = trackEl;
    if (track && track.clientHeight > 0) {
      const trackStyle = getComputedStyle(track);
      const padY =
        (Number.parseFloat(trackStyle.paddingTop) || 0) +
        (Number.parseFloat(trackStyle.paddingBottom) || 0);
      trackInnerHeight = Math.max(0, track.clientHeight - padY);
    } else {
      trackInnerHeight = Math.max(0, vp.clientHeight - 4);
    }

    const next = computeScrollThumbMetrics({
      clientHeight: vp.clientHeight,
      scrollHeight: vp.scrollHeight,
      scrollTop: vp.scrollTop,
      trackInnerHeight,
    });
    if (!next.canScroll && dragging) {
      dragging = false;
    }
    metrics = next;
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
    if (!vp) return;

    syncMetrics();

    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => syncMetrics()) : null;
    ro?.observe(vp);

    const mo =
      typeof MutationObserver !== "undefined" ? new MutationObserver(() => scheduleSync()) : null;
    mo?.observe(vp, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["style", "class"],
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

  $effect(() => {
    const track = trackEl;
    if (!track) return;

    syncMetrics();

    const ro =
      typeof ResizeObserver !== "undefined" ? new ResizeObserver(() => syncMetrics()) : null;
    ro?.observe(track);

    return () => {
      ro?.disconnect();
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
  <div class="mc-scrollbox-clip">
    <div
      bind:this={viewportEl}
      {id}
      {role}
      aria-labelledby={ariaLabelledby}
      data-companion-surface={companionSurface}
      data-companion-scroll={companionScroll ? "" : undefined}
      class={["mc-scrollbox-viewport", viewportClass].filter(Boolean).join(" ")}
      style={nativeScrollbarWidth > 0 ? `margin-inline-end:-${nativeScrollbarWidth}px;` : undefined}
      onscroll={syncMetrics}
    >
      {@render children()}
    </div>
  </div>
  {#if metrics.canScroll}
    <div
      bind:this={trackEl}
      class="mc-scrollbox-track"
      role="presentation"
      aria-hidden="true"
      onpointerdown={handleTrackPointerDown}
    >
      <div
        class={["mc-scrollbox-thumb", dragging ? "is-dragging" : ""].filter(Boolean).join(" ")}
        role="presentation"
        style={`height:${metrics.thumbHeight}px;transform:translateY(${metrics.thumbTop}px);`}
        onpointerdown={handleThumbPointerDown}
        onpointermove={handleThumbPointerMove}
        onpointerup={handleThumbPointerEnd}
        onpointercancel={handleThumbPointerEnd}
      >
      </div>
    </div>
  {/if}
</div>
