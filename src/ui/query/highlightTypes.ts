export type QuerySegmentKind =
  | "plain"
  | "section"
  | "specifier"
  | "operator"
  | "paren"
  | "valueKeyword"
  | "error";

export interface QuerySegment {
  kind: QuerySegmentKind;
  text: string;
  colorIndex?: 0 | 1 | 2 | 3;
}
