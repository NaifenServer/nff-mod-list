import type { QuerySegment } from "./highlightTypes.js";

export function overlayErrorSpans(
  segments: readonly QuerySegment[],
  spans: ReadonlyArray<{ start: number; end: number }>,
): QuerySegment[] {
  if (spans.length === 0) return [...segments];

  const merged: Array<{ start: number; end: number }> = [];
  for (const span of spans) {
    if (span.end <= span.start) continue;
    const prev = merged[merged.length - 1];
    if (prev && span.start <= prev.end) {
      prev.end = Math.max(prev.end, span.end);
    } else {
      merged.push({ start: span.start, end: span.end });
    }
  }
  if (merged.length === 0) return [...segments];

  const result: QuerySegment[] = [];
  let offset = 0;
  let spanIdx = 0;

  for (const segment of segments) {
    const segStart = offset;
    const segEnd = offset + segment.text.length;
    let cursor = segStart;

    while (spanIdx < merged.length && merged[spanIdx].end <= segStart) {
      spanIdx += 1;
    }

    let localIdx = spanIdx;
    while (localIdx < merged.length && merged[localIdx].start < segEnd) {
      const span = merged[localIdx];
      const errStart = Math.max(segStart, span.start);
      const errEnd = Math.min(segEnd, span.end);
      if (errStart > cursor) {
        result.push({
          kind: segment.kind,
          text: segment.text.slice(cursor - segStart, errStart - segStart),
        });
      }
      if (errEnd > errStart) {
        const errText = segment.text.slice(errStart - segStart, errEnd - segStart);
        const last = result[result.length - 1];
        if (last && last.kind === "error") {
          last.text += errText;
        } else {
          result.push({ kind: "error", text: errText });
        }
      }
      cursor = errEnd;
      if (span.end <= segEnd) {
        localIdx += 1;
      } else {
        break;
      }
    }

    if (cursor < segEnd) {
      result.push({
        kind: segment.kind,
        text: segment.text.slice(cursor - segStart),
      });
    }
    offset = segEnd;
  }

  return result;
}
