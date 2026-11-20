# Cloudflare cutover runbook: usetoolpilot.com (Vercel → Cloudflare Workers)

Status: **prepared, not executed.** Branch `cloudflare-migration`. Do nothing below until the
SEO experiment measurement on **2026-11-27** is done. **Earliest recommended cutover: 2026-11-30
(Monday) or later**, on a low-traffic day, never on a Friday.

## Why

Vercel's Hobby plan is for non-commercial use. Once the site runs ads or is otherwise commercial,
it would need Vercel Pro ($20/month per member, as stated in the migration brief; re-check
vercel.com/pricing on the day). Cloudflare Workers can host the same Next.js app (via the
OpenNext adapter) on the Free plan. On 2026-11-20, the Cloudflare docs fetched in this session
had no commercial-use or ads restriction for the free plan; see the "Facts" section.

## How the app runs on Cloudflare

- Build: `npm run cf:build` (= `opennextjs-cloudflare build` + `scripts/cf-postbuild.mjs`).
- Worker entry `cf-worker.js` wraps `.open-next/worker.js` and sets
  `Cache-Control: public, max-age=0, must-revalidate`, which is what Vercel sends today, on every
  non-`/_next/static` response. `/_next/static/*` gets `public,max-age=31536000,immutable` from
  the generated `_headers`.
- `/api/og-preview` and `/rss.xml` run in the Worker; everything else is prerendered.
- **Noindex switch:** `TOOLPILOT_NOINDEX=1` at **build time** adds `X-Robots-Tag: noindex, nofollow`
  to every response. It's unset by default; production must be built **without** it.

## 0. Preview deployment (before any DNS work)

Run these yourself (they need your Cloudflare login; never paste tokens into chat or files):

```powershell
npx wrangler login
$env:TOOLPILOT_NOINDEX = "1"; npm run cf:build; npx wrangler deploy; Remove-Item Env:TOOLPILOT_NOINDEX
```

This creates the Worker `toolpilot` at `https://toolpilot.<your-subdomain>.workers.dev`, with no
custom domain and noindex on. Then run the parity script:

```powershell
node scripts/cf-parity.mjs --candidate https://toolpilot.<your-subdomain>.workers.dev --json parity-preview.json
```

Expected differences: only `h:x-robots-tag` (marked `expected: yes`). Exit code 0 means no
unexpected differences. Also try the OG Preview tool on the preview URL by hand.

## 1. Preparation (2–3 days before cutover)

1. In the current DNS provider, write down **every** DNS record of `usetoolpilot.com`: A, AAAA,
   CNAME, **MX, TXT (SPF, DKIM, DMARC, Google site verification)**, CAA, SRV. Missing MX/TXT
   records breaks email and Search Console verification.
2. Lower the TTL of the apex and `www` records to **300 s** at least 24 h before the switch.
3. Confirm Search Console uses a **Domain property** (DNS TXT verification), which survives the move,
   or that a URL-prefix property's verification method (HTML tag / GA) doesn't depend on Vercel.
4. Confirm the GA4 Measurement ID `NEXT_PUBLIC_GA_MEASUREMENT_ID` is set in the Cloudflare build
   environment. It's inlined at build time, and without it GA breaks silently.

## 2. Add the domain to Cloudflare

Recommended: **full setup (Cloudflare nameservers)**. Workers Custom Domains need the zone to be
on Cloudflare. A partial (CNAME) setup is a paid-plan feature (not verified in this session; check
https://developers.cloudflare.com/dns/zone-setups/partial-setup/ before relying on it).

1. Cloudflare dashboard → Add a domain → `usetoolpilot.com` → Free plan.
2. Review the imported DNS records against your list from step 1.1, and **add any missing MX/TXT/CAA**.
   Set mail-related records to **DNS only** (grey cloud).
3. Leave the apex/`www` records pointing at Vercel for now (so traffic keeps hitting Vercel after the
   nameserver change).
4. SSL/TLS → Overview: **Full (strict)**. Edge Certificates: **Always Use HTTPS = On**. Leave HSTS
   off until after the move (Vercel already sends `max-age=63072000`, and browsers remember it).
5. Change the nameservers at the registrar to the two Cloudflare ones. Wait for "Active".
   The site is still served by Vercel at this point, so check it loads normally.

## 3. Switch traffic to the Worker

1. Build the production bundle **without** noindex and deploy:
   ```powershell
   Remove-Item Env:TOOLPILOT_NOINDEX -ErrorAction SilentlyContinue
   npm run cf:build; npx wrangler deploy
   ```
   Then check that the Worker URL returns **no** `X-Robots-Tag` header:
   `curl -sI https://toolpilot.<sub>.workers.dev/ | findstr /i robots` should print nothing.
2. Workers & Pages → `toolpilot` → Settings → Domains & Routes → **Add Custom Domain**
   `usetoolpilot.com`. Cloudflare replaces the apex DNS record and issues the certificate.
3. Add the redirect for `www`: Rules → **Redirect Rules** → create rule
   - When hostname equals `www.usetoolpilot.com`
   - Then dynamic redirect to `concat("https://usetoolpilot.com", http.request.uri.path)`,
     **301**, preserve query string.
   - Make sure a proxied (orange-cloud) DNS record exists for `www` (e.g. `AAAA www 100::`) so the
     rule can run.
   Today Vercel does `www` → apex with 301 and `http` → `https` with 308. With Always Use HTTPS
   Cloudflare sends 301 for http→https. Google treats 301 and 308 the same.
4. Set `"workers_dev": false` in `wrangler.jsonc` and redeploy, so the `*.workers.dev` copy of
   the production (indexable) build isn't a public duplicate of the site.
5. In Vercel, **do not delete the project.** Remove only the domain from the Vercel project
   *after* the Cloudflare side is verified (step 4), and keep the project for **at least 7 days**.

## 4. Post-switch checks (same hour)

1. `node scripts/cf-parity.mjs --baseline https://<vercel-project>.vercel.app --candidate https://usetoolpilot.com`.
   There should be no unexpected differences. The `www`/`http` variant lines should show `301 → https://usetoolpilot.com/...`.
2. `curl -sI https://usetoolpilot.com/` → 200, `server: cloudflare`, **no `X-Robots-Tag`**.
3. `https://usetoolpilot.com/robots.txt` and `/sitemap.xml` load; the sitemap lists the same URLs.
4. Certificate valid in the browser for apex and `www`.
5. GA4 → Realtime: your own visit appears.
6. OG Preview tool works (`/tools/og-preview`).
7. Search Console → URL Inspection → **Test live URL** for:
   `/`, `/tools/word-counter`, `/tools/character-counter`, `/blog`, and one blog post. Each should be
   "URL is available to Google", with the canonical unchanged.
8. Re-submit the sitemap **only** if Search Console shows a fetch error for it.

## 5. Watch for 14 days

- Search Console → Settings → **Crawl stats**: host status green, no rise in 5xx or DNS errors,
  response time not higher than before.
- Search Console → **Page indexing**: no new "Excluded by noindex", "Redirect error" or 5xx.
- Cloudflare dashboard → Workers → `toolpilot` → Metrics: errors ≈ 0, requests well under the
  Free plan's 100,000/day limit. Every HTML page, robots, sitemap, rss and API request runs
  through the Worker and counts toward that limit; only `/_next/static/*` files are free static
  assets. If daily traffic approaches ~70,000 Worker requests, switch to the $5 Paid plan.

## Rollback (any time within the 7 days)

1. Workers & Pages → `toolpilot` → Domains & Routes → remove the custom domain `usetoolpilot.com`.
2. DNS → recreate the original Vercel records for apex and `www` (from step 1.1), **proxy off**
   (grey cloud), TTL 300.
3. Re-add the domain in the Vercel project if you removed it. Vercel re-issues its certificate.
4. Disable the `www` Redirect Rule (Vercel handles `www` again).
5. Re-check `curl -sI https://usetoolpilot.com/` → `server: Vercel`.
   Moving the nameservers back is not needed; Cloudflare DNS can point to Vercel indefinitely.

## Facts (official Cloudflare docs, retrieved 2026-11-20)

- Pricing (developers.cloudflare.com/workers/platform/pricing/): Free plan "100,000 per day"
  requests and "10 milliseconds of CPU time per invocation". Paid plan: "a minimum charge of $5 USD per month for an
  account", "10 million included per month", "+$0.30 per additional million".
  "Requests to static assets are free and unlimited."
- Limits (developers.cloudflare.com/workers/platform/limits/): "Accounts on the Workers Free plan
  have a daily request limit of 100,000 requests, resetting at midnight UTC." Worker size 64 MiB
  (uncompressed) on both plans. Static assets: 20,000 files per version (Free), 25 MiB per file.
- OpenNext (opennext.js.org/cloudflare): "All minor and patch versions of Next.js 16 and the latest
  minor of Next.js 15 are supported." "OpenNext can be used on Windows systems but Windows full
  support is not guaranteed".
- Terms (cloudflare.com/terms): no commercial-use or ads restriction found. The free-services
  restriction found was on processing credit card information on a web property receiving Free Services.
  Not checked: Service-Specific Terms.
