import {
  type CanonicalCategoryKey,
  type Locale,
  normalizeCategoryKey,
  type SideRequirement,
  type SideTag,
  type ThemeMode,
} from "../domain/schema.js";
import en from "./locales/en.json" with { type: "json" };
import zhCN from "./locales/zh-CN.json" with { type: "json" };

export const DEFAULT_LOCALE: Locale = "en";
export const LOCALE_STORAGE_KEY = "nff-locale";

export type MessageCatalog = typeof en;

const MESSAGES: Record<Locale, MessageCatalog> = {
  en,
  "zh-CN": zhCN,
};

type SectionName = keyof MessageCatalog;

type DotKeyFor<S extends SectionName> = `${S}.${Extract<keyof MessageCatalog[S], string>}`;

export type MessageKey = {
  [S in SectionName]: DotKeyFor<S>;
}[SectionName];

type StripPluralSuffix<K extends string> = K extends `${infer Base}_one` ? Base : never;

type PluralBaseFor<S extends SectionName> = {
  [K in Extract<keyof MessageCatalog[S], string>]: StripPluralSuffix<K> extends infer Base extends
    string
    ? `${Base}_other` extends keyof MessageCatalog[S]
      ? `${S}.${Base}`
      : never
    : never;
}[Extract<keyof MessageCatalog[S], string>];

export type PluralMessageKey = {
  [S in SectionName]: PluralBaseFor<S>;
}[SectionName];

const pluralRulesCache = new Map<Locale, Intl.PluralRules>();

function getPluralRules(locale: Locale): Intl.PluralRules {
  let rules = pluralRulesCache.get(locale);
  if (!rules) {
    rules = new Intl.PluralRules(locale);
    pluralRulesCache.set(locale, rules);
  }
  return rules;
}

function lookupMessage(locale: Locale, key: string): string {
  const dot = key.indexOf(".");
  if (dot <= 0) return key;
  const section = key.slice(0, dot) as SectionName;
  const field = key.slice(dot + 1);
  const group = MESSAGES[locale][section] as Record<string, string> | undefined;
  return group?.[field] ?? key;
}

function interpolate(template: string, params?: Record<string, string | number>): string {
  if (!params) return template;
  return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (match, name: string) =>
    Object.hasOwn(params, name) ? String(params[name]) : match,
  );
}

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

export function t(
  locale: Locale,
  key: MessageKey,
  params?: Record<string, string | number>,
): string {
  return interpolate(lookupMessage(locale, key), params);
}

export function tp(
  locale: Locale,
  baseKey: PluralMessageKey,
  count: number,
  params?: Record<string, string | number>,
): string {
  const category = getPluralRules(locale).select(count);
  const suffix = category === "one" ? "one" : "other";
  const template = lookupMessage(locale, `${baseKey}_${suffix}`);
  return interpolate(template, { count, ...params });
}

export function translateSideTag(tag: SideTag, locale: Locale = DEFAULT_LOCALE): string {
  return MESSAGES[locale].side[tag];
}

export function translateSideRequirement(
  side: SideRequirement,
  locale: Locale = DEFAULT_LOCALE,
): string {
  return MESSAGES[locale].sideRequirement[side];
}

export function translateTheme(
  theme: ThemeMode,
  locale: Locale = DEFAULT_LOCALE,
  systemPrefersDark?: boolean,
): string {
  if (theme === "auto" && systemPrefersDark !== undefined) {
    return t(locale, systemPrefersDark ? "theme.autoDark" : "theme.autoLight");
  }
  return MESSAGES[locale].theme[theme];
}

export function translateCategory(rawCategory: string, locale: Locale = DEFAULT_LOCALE): string {
  const key = normalizeCategoryKey(rawCategory);
  const map = MESSAGES[locale].category as Record<string, string>;
  return map[key as CanonicalCategoryKey] ?? rawCategory;
}

export function translateSideDetail(detail: string, locale: Locale = DEFAULT_LOCALE): string {
  if (!detail) return detail;
  if (detail === "Manual override" || detail === "人工覆写") {
    return t(locale, "sideDetail.manualOverride");
  }
  if (detail === "Inferred from JAR metadata" || detail === "JAR元数据推断") {
    return t(locale, "sideDetail.jarMetadata");
  }
  if (detail === "Side unverified" || detail === "待确认端侧") {
    return t(locale, "sideDetail.unverified");
  }
  if (detail === "Plugin: server-only" || detail === "插件：仅服务端运行") {
    return t(locale, "sideDetail.pluginServerOnly");
  }
  const enPluginMatch = /^(.+) plugin: server-only$/.exec(detail);
  if (enPluginMatch) {
    return t(locale, "sideDetail.pluginLoaderServerOnly", { loader: enPluginMatch[1] });
  }
  const zhPluginMatch = /^(.+) 插件：仅服务端运行$/.exec(detail);
  if (zhPluginMatch) {
    return t(locale, "sideDetail.pluginLoaderServerOnly", { loader: zhPluginMatch[1] });
  }
  return detail;
}

export function formatSyncTime(iso: string, locale: Locale = DEFAULT_LOCALE): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return date.toLocaleString(locale, {
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export { MESSAGES };
