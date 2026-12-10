export interface HmclModCsvEntry {
  mcmodId: number;
  cfSlug?: string;
  mrSlug?: string;
  nameZh?: string;
  modIds: string[];
}

export interface CompactCommunityIndexEntry {
  mcmodId: number;
  nameZh?: string;
  cfSlug?: string;
  mrSlug?: string;
}

export const DEFAULT_HMCL_MOD_CSV_URL: string;
export function getIndexBucketKey(modIdOrSlug: string): string;
export function parseHmclModCsv(csvText: string): HmclModCsvEntry[];
export function buildShardedIndex(
  entries: readonly HmclModCsvEntry[],
): Record<string, Record<string, CompactCommunityIndexEntry>>;
