import { DEFAULT_LOCALE, type Locale } from "../i18n/locale.js";

const collators = new Map<Locale, Intl.Collator>();

export function getCollator(locale: Locale = DEFAULT_LOCALE): Intl.Collator {
  let collator = collators.get(locale);
  if (!collator) {
    collator = new Intl.Collator(locale === "zh-CN" ? "zh-Hans-CN" : "en", {
      sensitivity: "base",
      numeric: true,
    });
    collators.set(locale, collator);
  }
  return collator;
}
