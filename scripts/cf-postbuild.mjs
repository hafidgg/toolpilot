// Runs after `opennextjs-cloudflare build`. Writes .open-next/assets/_headers
// so files served directly by Cloudflare's static-assets layer (which bypass
// the Worker and next.config headers()) get the same headers as on Vercel.
// Nothing is added to public/, so the Vercel build is unaffected.
import { writeFileSync, existsSync } from "node:fs";

const dir = ".open-next/assets";
if (!existsSync(dir)) {
  console.error(`${dir} not found; run opennextjs-cloudflare build first`);
  process.exit(1);
}

const security = [
  "  X-Content-Type-Options: nosniff",
  "  X-Frame-Options: DENY",
  "  Referrer-Policy: strict-origin-when-cross-origin",
  "  Permissions-Policy: camera=(), microphone=(), geolocation=(), interest-cohort=()",
];
const noindex = process.env.TOOLPILOT_NOINDEX === "1" ? ["  X-Robots-Tag: noindex, nofollow"] : [];

const lines = [
  "/*",
  ...security,
  ...noindex,
  "",
  "/_next/static/*",
  "  Cache-Control: public,max-age=31536000,immutable",
  "",
];
writeFileSync(`${dir}/_headers`, lines.join("\n"));
console.log(`Wrote ${dir}/_headers (noindex: ${noindex.length ? "ON" : "off"})`);
