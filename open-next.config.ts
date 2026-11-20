// OpenNext adapter config for Cloudflare Workers (cloudflare-migration branch).
// The site has no ISR/revalidate, so prerendered pages are read straight from
// the deployed static assets; no R2/KV bucket or other account resource is needed.
import { defineCloudflareConfig } from "@opennextjs/cloudflare";
import staticAssetsIncrementalCache from "@opennextjs/cloudflare/overrides/incremental-cache/static-assets-incremental-cache";

export default defineCloudflareConfig({
  incrementalCache: staticAssetsIncrementalCache,
  enableCacheInterception: true,
});
