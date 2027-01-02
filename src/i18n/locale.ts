export const SUPPORTED_LOCALES = ["en", "zh-CN"] as const;
export type Locale = (typeof SUPPORTED_LOCALES)[number];

export const DEFAULT_LOCALE: Locale = "en";

export const LOCALE_STORAGE_KEY = "nff-locale";

export function resolveLocale(input?: string | null): Locale | null {
  if (!input) return null;
  const normalized = input.trim().toLowerCase().replace(/_/g, "-");
  if (!normalized) return null;
  if (
    normalized === "zh" ||
    normalized === "zh-cn" ||
    normalized === "zh-sg" ||
    normalized === "chs" ||
    normalized.startsWith("zh-hans")
  ) {
    return "zh-CN";
  }
  if (normalized === "en" || normalized.startsWith("en-")) {
    return "en";
  }
  return null;
}

export function detectBrowserLocale(
  languages?: readonly string[] | null,
  language?: string | null,
): Locale {
  if (languages) {
    for (const candidate of languages) {
      const resolved = resolveLocale(candidate);
      if (resolved) return resolved;
    }
  }
  const single = resolveLocale(language);
  return single ?? DEFAULT_LOCALE;
}

export function resolveInitialLocale(options?: {
  stored?: string | null;
  languages?: readonly string[] | null;
  language?: string | null;
}): Locale {
  const stored = resolveLocale(options?.stored);
  if (stored) return stored;
  return detectBrowserLocale(options?.languages, options?.language);
}
