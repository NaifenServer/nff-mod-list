export interface ModLocaleCatalog {
  modNames: Record<string, string>;
  modDescriptions: Record<string, string>;
}

export interface CatalogMod {
  modId: string;
  nameEn?: string | null;
  nameZh?: string | null;
  description?: string | null;
}

export interface PublishedCatalogLike {
  servers: Array<{
    mods: CatalogMod[];
  }>;
}

export interface MergeModLocalesResult {
  en: ModLocaleCatalog;
  zh: ModLocaleCatalog;
  changed: {
    en: boolean;
    zh: boolean;
  };
}

export function serializeLocaleJson(value: unknown): string;
export function mergeModLocales(
  en: ModLocaleCatalog,
  zh: ModLocaleCatalog,
  catalog: PublishedCatalogLike,
): MergeModLocalesResult;
