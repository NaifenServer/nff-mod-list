/** Deterministic 16-bucket FNV-1a hex shard for `index/zh-mcmod/<bucket>.json`. */
export function getIndexBucketKey(modIdOrSlug: string): string {
  const clean = modIdOrSlug.trim().toLowerCase();
  let hash = 2166136261;
  for (let i = 0; i < clean.length; i += 1) {
    hash ^= clean.charCodeAt(i);
    hash = Math.imul(hash, 16777619);
  }
  return ((hash >>> 0) & 0xf).toString(16);
}
