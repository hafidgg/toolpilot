// Cloudflare Worker entry (cloudflare-migration branch).
// Wraps the OpenNext-generated worker and normalizes Cache-Control so the
// browser-facing caching matches what Vercel serves today:
//   every response produced by Next (HTML, 404, robots, sitemap, rss, icons,
//   OG image, API) -> "public, max-age=0, must-revalidate".
// Hashed /_next/static/* files are served by the static-assets layer (not
// this code) and get their immutable header from the generated _headers file
// (see scripts/cf-postbuild.mjs).
// @ts-ignore -- generated at build time by `opennextjs-cloudflare build`
import { default as handler } from "./.open-next/worker.js";

const VERCEL_EQUIVALENT_CACHE = "public, max-age=0, must-revalidate";

export default {
  async fetch(request, env, ctx) {
    const res = await handler.fetch(request, env, ctx);
    const url = new URL(request.url);
    if (url.pathname.startsWith("/_next/static/")) return res;
    const out = new Response(res.body, res);
    out.headers.set("Cache-Control", VERCEL_EQUIVALENT_CACHE);
    return out;
  },
};
