import type { CachedTranslation } from "./workerSchema.js";

export function parseBracketChinesePrefix(filename: string): string | null {
  const match = /^\[([^\]]+)\]\s*/.exec(filename);
  if (!match) return null;
  const candidate = match[1].trim();
  return /[\u4e00-\u9fff]/.test(candidate) ? candidate : null;
}

export function normalizeDescription(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

export function isValidatedTranslation(
  translation: CachedTranslation | null | undefined,
  currentDescription: string,
): translation is CachedTranslation {
  if (!translation) return false;
  return (
    normalizeDescription(translation.original) === normalizeDescription(currentDescription) &&
    normalizeDescription(translation.translated).length > 0
  );
}
