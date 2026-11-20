#!/usr/bin/env node
// Parity check: production (Vercel) vs a Cloudflare preview/production URL.
//
// Usage:
//   node scripts/cf-parity.mjs --candidate https://toolpilot.<sub>.workers.dev
//   node scripts/cf-parity.mjs --candidate http://localhost:8787
//   node scripts/cf-parity.mjs --baseline https://usetoolpilot.com --candidate https://usetoolpilot.com   (after cutover)
// Options:
//   --baseline <url>     default https://usetoolpilot.com
//   --candidate <url>    required
//   --delay <ms>         pause between requests, default 300 (keeps load light)
//   --no-variants        skip www/http redirect checks
//   --no-ttfb            skip the TTFB sample
//   --json <file>        also write full results as JSON
//
// Every path from the baseline sitemap plus special URLs is fetched once on
// each host, sequentially. Redirects are followed manually so the chain is
// recorded. Expected differences: X-Robots-Tag on a noindex preview, and host.

import { createHash } from "node:crypto";
import { writeFileSync } from "node:fs";

const args = process.argv.slice(2);
const opt = (name, def) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : def;
};
const flag = (name) => args.includes(`--${name}`);

const BASELINE = opt("baseline", "https://usetoolpilot.com").replace(/\/$/, "");
const CANDIDATE = (opt("candidate", "") || "").replace(/\/$/, "");
const DELAY = Number(opt("delay", "300"));
const JSON_OUT = opt("json", "");
if (!CANDIDATE) {
  console.error("Missing --candidate <url>");
  process.exit(2);
}

const SPECIAL_PATHS = [
  "/sitemap.xml",
  "/robots.txt",
  "/rss.xml",
  "/icon.svg",
  "/apple-icon.png",
  "/opengraph-image.png",
  "/search",
  "/this-page-does-not-exist-404",
  "/tools/word-counter/", // trailing slash -> 308 today
  "/blog/",
  "/api/og-preview", // missing url param -> 400 JSON
];
const KEY_HEADERS = [
  "content-type",
  "cache-control",
  "x-robots-tag",
  "x-content-type-options",
  "x-frame-options",
  "referrer-policy",
  "permissions-policy",
  "strict-transport-security",
];
const UA = "ToolPilotParityCheck/1.0";
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function fetchChain(url, maxHops = 5) {
  const chain = [];
  let current = url;
  for (let i = 0; i <= maxHops; i++) {
    const t0 = performance.now();
    const res = await fetch(current, { redirect: "manual", headers: { "User-Agent": UA } });
    const ttfb = performance.now() - t0;
    const loc = res.headers.get("location");
    if (res.status >= 300 && res.status < 400 && loc) {
      chain.push({ status: res.status, location: loc });
      await res.arrayBuffer().catch(() => {});
      current = new URL(loc, current).toString();
      continue;
    }
    const body = Buffer.from(await res.arrayBuffer());
    return { chain, final: current, res, body, ttfb };
  }
  throw new Error(`Too many redirects for ${url}`);
}

const pick = (html, re) => {
  const m = html.match(re);
  return m ? m[1].replace(/\s+/g, " ").trim() : null;
};
const metaContent = (html, attr, value) =>
  pick(
    html,
    new RegExp(`<meta[^>]+${attr}=["']${value}["'][^>]*content=["']([^"']*)["']`, "i")
  ) ??
  pick(
    html,
    new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*${attr}=["']${value}["']`, "i")
  );

// Hash of the main content: inner text of <main> (fallback <body>), with
// scripts, styles, build hashes and whitespace removed, so differences in
// Next.js chunk names or inline flight data don't count as content changes.
function mainHash(html) {
  let m = html.match(/<main[\s\S]*?<\/main>/i)?.[0] ?? html.match(/<body[\s\S]*<\/body>/i)?.[0] ?? html;
  m = m
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<[^>]+>/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return createHash("sha256").update(m).digest("hex").slice(0, 16);
}

function normalizeChain(chain, host) {
  return chain
    .map((c) => `${c.status}→${c.location.replace(host, "{host}")}`)
    .join(" | ");
}

async function snapshot(base, path) {
  const { chain, res, body, final } = await fetchChain(base + path);
  const ct = res.headers.get("content-type") || "";
  const out = {
    status: res.status,
    chain: normalizeChain(chain, base),
    finalPath: new URL(final).pathname,
  };
  for (const h of KEY_HEADERS) out[`h:${h}`] = res.headers.get(h);
  if (ct.includes("text/html")) {
    const html = body.toString("utf8");
    out.title = pick(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
    out.description = metaContent(html, "name", "description");
    out.canonical = pick(html, /<link[^>]+rel=["']canonical["'][^>]*href=["']([^"']*)["']/i);
    out.robotsMeta = metaContent(html, "name", "robots");
    out.ogImage = metaContent(html, "property", "og:image");
    out.jsonLdCount = (html.match(/<script[^>]+application\/ld\+json/gi) || []).length;
    out.mainHash = mainHash(html);
  } else {
    // Non-HTML: compare the raw body, but sitemap lastModified uses build
    // time, so strip <lastmod> before hashing.
    const text = ct.includes("xml") ? body.toString("utf8").replace(/<lastmod>[^<]*<\/lastmod>/g, "") : body;
    out.mainHash = createHash("sha256").update(text).digest("hex").slice(0, 16);
  }
  return out;
}

const EXPECTED_DIFF = new Set(["h:x-robots-tag"]);

async function main() {
  console.log(`Baseline:  ${BASELINE}\nCandidate: ${CANDIDATE}\n`);
  const sm = await (await fetch(`${BASELINE}/sitemap.xml`, { headers: { "User-Agent": UA } })).text();
  const sitemapPaths = [...sm.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => new URL(m[1]).pathname);
  const paths = [...new Set([...sitemapPaths, ...SPECIAL_PATHS])];
  console.log(`${sitemapPaths.length} sitemap URLs + ${SPECIAL_PATHS.length} special = ${paths.length} paths\n`);

  const diffs = [];
  const results = [];
  for (const path of paths) {
    let a, b;
    try {
      a = await snapshot(BASELINE, path);
      await sleep(DELAY);
      b = await snapshot(CANDIDATE, path);
      await sleep(DELAY);
    } catch (e) {
      diffs.push({ path, field: "ERROR", baseline: String(a ? "" : e), candidate: String(e) });
      continue;
    }
    results.push({ path, baseline: a, candidate: b });
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)])) {
      if (JSON.stringify(a[k]) !== JSON.stringify(b[k])) {
        diffs.push({ path, field: k, baseline: a[k], candidate: b[k], expected: EXPECTED_DIFF.has(k) });
      }
    }
    // Canonicals on the candidate must still point at production.
    if (b.canonical && !b.canonical.startsWith("https://usetoolpilot.com")) {
      diffs.push({ path, field: "canonical-host", baseline: a.canonical, candidate: b.canonical });
    }
    process.stdout.write(".");
  }
  console.log("\n");

  if (!flag("no-variants")) {
    // Host/protocol variants: checked against the BASELINE domain only, since
    // a workers.dev preview has no www/http variants. Run again after cutover.
    const host = new URL(BASELINE).host;
    const variants = [`http://${host}/`, `https://www.${host}/about`, `http://www.${host}/`, `http://${host}/tools/word-counter`];
    console.log("Redirect variants (baseline domain):");
    for (const v of variants) {
      try {
        const { chain, res, final } = await fetchChain(v);
        console.log(`  ${v}  ${chain.map((c) => `${c.status}→${c.location}`).join("  ") || "(no redirect)"}  => ${res.status} ${final}`);
      } catch (e) {
        console.log(`  ${v}  ERROR ${e.message}`);
      }
      await sleep(DELAY);
    }
    console.log("");
  }

  const unexpected = diffs.filter((d) => !d.expected);
  const fmt = (v) => (v === null || v === undefined ? "∅" : String(v).slice(0, 70));
  console.log(`Differences: ${diffs.length} (${unexpected.length} unexpected)\n`);
  if (diffs.length) {
    console.log("| path | field | baseline | candidate | expected |");
    console.log("|---|---|---|---|---|");
    for (const d of diffs) console.log(`| ${d.path} | ${d.field} | ${fmt(d.baseline)} | ${fmt(d.candidate)} | ${d.expected ? "yes" : "NO"} |`);
    console.log("");
  }

  if (!flag("no-ttfb")) {
    const sample = paths.filter((p) => !p.includes("404") && !p.endsWith("/") ).slice(0, 10);
    console.log("TTFB (ms, median of 3; includes connection setup):");
    console.log("| path | baseline | candidate |\n|---|---|---|");
    for (const p of sample) {
      const t = async (base) => {
        const xs = [];
        for (let i = 0; i < 3; i++) {
          xs.push((await fetchChain(base + p)).ttfb);
          await sleep(DELAY);
        }
        return Math.round(xs.sort((x, y) => x - y)[1]);
      };
      console.log(`| ${p} | ${await t(BASELINE)} | ${await t(CANDIDATE)} |`);
    }
  }

  if (JSON_OUT) writeFileSync(JSON_OUT, JSON.stringify({ BASELINE, CANDIDATE, diffs, results }, null, 2));
  process.exit(unexpected.length ? 1 : 0);
}

main().catch((e) => {
  console.error(e);
  process.exit(2);
});
