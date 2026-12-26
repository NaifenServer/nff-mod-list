export interface WorkerEnv {
  MOD_CATALOG: R2Bucket;
  ASSETS?: { fetch(request: Request): Promise<Response> };
  SYNC_TOKEN?: string;
  REBUILD_TOKEN?: string;
  CURSEFORGE_API_KEY?: string;
}
