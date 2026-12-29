export const SCROLLBAR_CLIP_BUFFER_PX = 32;

export function computeScrollContentInsetEnd(input: {
  bufferPx: number;
  offsetWidth: number;
  clientWidth: number;
}): number {
  const buffer = Math.max(0, input.bufferPx);
  const nativeBar = Math.max(0, input.offsetWidth - input.clientWidth);
  return Math.max(0, buffer - nativeBar);
}

export interface ScrollThumbMetrics {
  canScroll: boolean;
  thumbHeight: number;
  thumbTop: number;
  maxThumbTop: number;
  scrollable: number;
}

export function computeScrollThumbMetrics(input: {
  clientHeight: number;
  scrollHeight: number;
  scrollTop: number;
  trackInnerHeight: number;
}): ScrollThumbMetrics {
  const trackInnerHeight = Math.max(0, input.trackInnerHeight);
  const clientHeight = Math.max(0, input.clientHeight);
  const scrollHeight = Math.max(0, input.scrollHeight);
  const scrollable = Math.max(0, scrollHeight - clientHeight);

  if (trackInnerHeight <= 0 || scrollable <= 1) {
    return { canScroll: false, thumbHeight: 0, thumbTop: 0, maxThumbTop: 0, scrollable: 0 };
  }

  const minThumb = Math.min(34, Math.max(16, Math.floor(trackInnerHeight * 0.4)));
  const rawThumb = Math.round(trackInnerHeight * (clientHeight / scrollHeight));
  const thumbHeight = Math.max(minThumb, Math.min(trackInnerHeight, rawThumb));
  const maxThumbTop = Math.max(0, trackInnerHeight - thumbHeight);
  const ratio = Math.min(1, Math.max(0, input.scrollTop / scrollable));
  const thumbTop = maxThumbTop > 0 ? Math.round(ratio * maxThumbTop) : 0;

  return { canScroll: true, thumbHeight, thumbTop, maxThumbTop, scrollable };
}

export function computeScrollTopFromDrag(input: {
  startScrollTop: number;
  deltaY: number;
  maxThumbTop: number;
  scrollable: number;
}): number {
  if (input.maxThumbTop <= 0 || input.scrollable <= 0) return 0;
  const next = input.startScrollTop + (input.deltaY / input.maxThumbTop) * input.scrollable;
  return Math.min(input.scrollable, Math.max(0, next));
}

export function computeScrollTopFromTrackClick(input: {
  clickOffsetY: number;
  thumbHeight: number;
  maxThumbTop: number;
  scrollable: number;
}): number {
  if (input.maxThumbTop <= 0 || input.scrollable <= 0) return 0;
  const targetThumbTop = Math.min(
    input.maxThumbTop,
    Math.max(0, input.clickOffsetY - input.thumbHeight / 2),
  );
  return (targetThumbTop / input.maxThumbTop) * input.scrollable;
}
