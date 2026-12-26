import { DEFAULT_LOCALE, type Locale, SUPPORTED_LOCALES } from "../locale.js";

export function nonEmpty(value: string | null | undefined): string | null {
  return value && value.trim().length > 0 ? value : null;
}

export function fallbackLocalesFor(requested: Locale): Locale[] {
  const ordered =
    requested === DEFAULT_LOCALE
      ? SUPPORTED_LOCALES.filter((locale) => locale !== requested)
      : [
          DEFAULT_LOCALE,
          ...SUPPORTED_LOCALES.filter(
            (locale) => locale !== requested && locale !== DEFAULT_LOCALE,
          ),
        ];
  return [...ordered];
}
