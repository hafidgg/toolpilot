// Cloudflare-only build guard for Google Analytics (not used by the Vercel build).
//
//   node scripts/cf-ga-guard.mjs pre   -> before `opennextjs-cloudflare build`:
//        fails if NEXT_PUBLIC_GA_MEASUREMENT_ID is empty (after loading .env* files
//        the same way `next build` does).
//   node scripts/cf-ga-guard.mjs post  -> after the build: fails if any prerendered
//        HTML contains gtag/js?id=undefined or gtag('config', 'undefined').
//
// Escape hatch, preview builds only: TOOLPILOT_ALLOW_MISSING_GA=1 skips both checks,
// and is honored ONLY together with TOOLPILOT_NOINDEX=1. The full ID is never printed.
import { readdirSync, readFileSync, existsSync, statSync } from "node:fs";
import { join } from "node:path";
import { pathToFileURL } from "node:url";

export const BAD_PATTERNS = ["gtag/js?id=undefined", "gtag('config', 'undefined')"];

export function maskId(id) {
  return id ? `${id.slice(0, 2)}… (${id.length} chars)` : "(empty)";
}

/** Returns { skip, reason } or throws if the skip flag is misused. */
export function shouldSkip(env) {
  if (env.TOOLPILOT_ALLOW_MISSING_GA !== "1") return { skip: false };
  if (env.TOOLPILOT_NOINDEX !== "1") {
    throw new Error(
      "TOOLPILOT_ALLOW_MISSING_GA=1 is only allowed for preview builds (TOOLPILOT_NOINDEX=1)."
    );
  }
  return { skip: true, reason: "preview build (TOOLPILOT_NOINDEX=1 + TOOLPILOT_ALLOW_MISSING_GA=1)" };
}

/** Pre-build check. Returns an error message, or null when OK. */
export function checkEnv(env) {
  const id = (env.NEXT_PUBLIC_GA_MEASUREMENT_ID ?? "").trim();
  if (!id || id === "undefined") {
    return (
      "NEXT_PUBLIC_GA_MEASUREMENT_ID is empty. Put it in .env.production.local (repo root, " +
      "gitignored) or set it in this PowerShell session. See docs/cloudflare-cutover.md."
    );
  }
  return null;
}

/** Post-build check on HTML strings. Returns list of { file, pattern }. */
export function findBadHtml(files) {
  const hits = [];
  for (const { file, html } of files) {
    for (const pattern of BAD_PATTERNS) if (html.includes(pattern)) hits.push({ file, pattern });
  }
  return hits;
}

function* walkHtml(dir) {
  if (!existsSync(dir)) return;
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) yield* walkHtml(p);
    else if (name.endsWith(".html")) yield p;
  }
}

async function loadDotEnv() {
  // Same loader `next build` uses, so .env.production.local is honored.
  const { loadEnvConfig } = (await import("@next/env")).default ?? (await import("@next/env"));
  loadEnvConfig(process.cwd(), false, { info() {}, error: console.error });
}

async function main(mode) {
  const skip = shouldSkip(process.env);
  if (skip.skip) {
    console.log(`[cf-ga-guard] ${mode}: GA check SKIPPED, ${skip.reason}`);
    return 0;
  }
  if (mode === "pre") {
    await loadDotEnv();
    const err = checkEnv(process.env);
    if (err) {
      console.error(`[cf-ga-guard] FAIL: ${err}`);
      return 1;
    }
    console.log(`[cf-ga-guard] pre: GA ID present ${maskId(process.env.NEXT_PUBLIC_GA_MEASUREMENT_ID)}`);
    return 0;
  }
  if (mode === "post") {
    const dirs = [".next/server/app", ".next/server/pages", ".open-next/assets"];
    const files = [];
    for (const d of dirs) for (const f of walkHtml(d)) files.push({ file: f, html: readFileSync(f, "utf8") });
    if (files.length === 0) {
      console.error("[cf-ga-guard] FAIL: no built HTML found; run the build first.");
      return 1;
    }
    const hits = findBadHtml(files);
    if (hits.length) {
      for (const h of hits.slice(0, 10)) console.error(`[cf-ga-guard] FAIL: ${h.file} contains ${h.pattern}`);
      console.error(`[cf-ga-guard] ${hits.length} bad occurrence(s) in built HTML.`);
      return 1;
    }
    console.log(`[cf-ga-guard] post: ${files.length} HTML files checked, no undefined GA ID.`);
    return 0;
  }
  console.error("usage: node scripts/cf-ga-guard.mjs pre|post");
  return 2;
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  main(process.argv[2]).then(
    (code) => process.exit(code),
    (e) => {
      console.error(`[cf-ga-guard] FAIL: ${e.message}`);
      process.exit(1);
    }
  );
}
