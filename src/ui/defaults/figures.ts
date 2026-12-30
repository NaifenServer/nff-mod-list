export type RollingChar =
  | { kind: "digit"; digit: number; key: string }
  | { kind: "literal"; char: string; key: string };

/**
 * Splits a number or formatted numeric string into characters keyed from the
 * right so unchanged digit places stay mounted when total digit count shifts.
 */
export function splitRollingCharacters(value: number | string): RollingChar[] {
  const str = String(value);
  const chars = Array.from(str);
  const result: RollingChar[] = new Array(chars.length);
  let digitPlace = 0;
  let literalPlace = 0;

  for (let i = chars.length - 1; i >= 0; i -= 1) {
    const ch = chars[i] ?? "";
    const code = ch.charCodeAt(0);
    if (ch.length === 1 && code >= 48 && code <= 57) {
      result[i] = { kind: "digit", digit: code - 48, key: `d-${digitPlace}` };
      digitPlace += 1;
    } else {
      result[i] = { kind: "literal", char: ch, key: `l-${literalPlace}` };
      literalPlace += 1;
    }
  }

  return result;
}
