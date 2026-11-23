# Cloudflare cutover runbook: usetoolpilot.com (Vercel → Cloudflare Workers)

Status: **prepared, not executed.** Branch `cloudflare-migration`. Do nothing below until the
SEO experiment measurement on **2026-11-27** is done. **Earliest recommended cutover: 2026-11-30
(Monday) or later**, on a low-traffic day, never on a Friday.

Decisions: DNS moves to Cloudflare (full setup, Cloudflare nameservers). Email for
`contact@usetoolpilot.com` moves from Namecheap Email Forwarding to **Cloudflare Email Routing**.
The Namecheap records below are kept only as the **rollback reference**.

Sources for every Cloudflare/Namecheap claim are in the "Sources" table at the end. Items marked
**UNVERIFIED** could not be confirmed in official docs; treat them with care.

## Why

Vercel's Hobby plan is for non-commercial use. Once the site runs ads or is otherwise commercial,
it would need Vercel Pro ($20/month per member, as stated in the migration brief; re-check
vercel.com/pricing on the day). Cloudflare Workers can host the same Next.js app (via the
OpenNext adapter) on the Free plan. On 2026-11-20, the Cloudflare docs fetched in this session
had no commercial-use or ads restriction for the free plan; see the "Facts" section.

## How the app runs on Cloudflare

- Build: `npm run cf:build` =
  `cf-ga-guard.mjs pre` → `opennextjs-cloudflare build` → `cf-postbuild.mjs` → `cf-ga-guard.mjs post`.
- Worker entry `cf-worker.js` wraps `.open-next/worker.js` and sets
  `Cache-Control: public, max-age=0, must-revalidate`, which is what Vercel sends today, on every
  non-`/_next/static` response. `/_next/static/*` gets `public,max-age=31536000,immutable` from
  the generated `_headers`.
- `/api/og-preview` and `/rss.xml` run in the Worker; everything else is prerendered.
- **Noindex switch:** `TOOLPILOT_NOINDEX=1` at **build time** adds `X-Robots-Tag: noindex, nofollow`
  to every response. It's unset by default; production must be built **without** it.
- **GA guard** (Cloudflare build only; `npm run build`, which Vercel uses, does not run it): see
  "Google Analytics ID" below.

## Google Analytics ID (required for every Cloudflare production build)

`NEXT_PUBLIC_GA_MEASUREMENT_ID` is written into the HTML **at build time**. A Cloudflare
runtime variable has no effect. If it is missing, the pages ship `gtag/js?id=undefined` and GA
silently records nothing. (This happened on the first preview.)

Provide it in **one** of these ways. Never paste the full ID into chat, commits or logs:

1. **File (recommended):** create `.env.production.local` in the repo root with one line:
   `NEXT_PUBLIC_GA_MEASUREMENT_ID=G-XXXXXXXXXX` (copy the value from Vercel → Project → Settings →
   Environment Variables). This file is gitignored (`.env*.local`), so it is never committed.
2. **PowerShell session variable** (gone when you close the window):
   ```powershell
   $env:NEXT_PUBLIC_GA_MEASUREMENT_ID = Read-Host "GA ID"
   ```

What the guard does (`scripts/cf-ga-guard.mjs`, tested by `scripts/cf-ga-guard.test.mjs`):
- `pre`: loads `.env*` files the same way `next build` does. It **fails the build** if the ID is
  empty and prints only `G-… (N chars)`, never the full ID.
- `post`: **fails the build** if any built HTML contains `gtag/js?id=undefined` or
  `gtag('config', 'undefined')`.
- Preview-only escape hatch: `TOOLPILOT_ALLOW_MISSING_GA=1` skips both checks, and only when
  `TOOLPILOT_NOINDEX=1` is also set. Without noindex, the flag itself makes the build fail.

Post-deploy check (prints only the first two characters of the ID):
```bash
curl -s https://usetoolpilot.com/ | grep -oE "gtag/js\?id=.{0,2}|gtag\('config', '.{0,2}"
```
`id=G-` and `'G-` mean it's correct. `id=un` or `'un` (undefined) mean the ID is missing, so
redeploy with the ID set. Then open **GA4 → Reports → Realtime** and check that your own visit
appears.

## 0. Preview deployment (before any DNS work)

Run these yourself (they need your Cloudflare login; never paste tokens into chat or files):

```powershell
npx wrangler login
# With the GA ID available (file or session variable), so the preview matches production:
$env:TOOLPILOT_NOINDEX = "1"; npm run cf:build; npx wrangler deploy; Remove-Item Env:TOOLPILOT_NOINDEX
# Or, a preview without GA (explicit, preview-only):
$env:TOOLPILOT_NOINDEX = "1"; $env:TOOLPILOT_ALLOW_MISSING_GA = "1"; npm run cf:build; npx wrangler deploy
Remove-Item Env:TOOLPILOT_NOINDEX, Env:TOOLPILOT_ALLOW_MISSING_GA
```

This creates the Worker `toolpilot` at `https://toolpilot.<your-subdomain>.workers.dev`, with no
custom domain and noindex on. Then run the parity script:

```powershell
node scripts/cf-parity.mjs --candidate https://toolpilot.<your-subdomain>.workers.dev --json parity-preview.json
```

Expected differences: only `h:x-robots-tag` (marked `expected: yes`). Exit code 0 means no
unexpected differences. Also try the OG Preview tool on the preview URL by hand.

## 1. DNS and email inventory (reference; write it down before touching anything)

Registrar: **Namecheap**. Nameservers today: Namecheap BasicDNS (`dns1.registrar-servers.com`,
`dns2.registrar-servers.com`). **DNSSEC: OFF** (no DS record at `.com`, checked 2026-11-23).

| # | Type | Name | Value | Notes |
|---|---|---|---|---|
| 1 | A | `@` | `216.198.79.1` | Vercel (website) |
| 2 | CNAME | `www` | `7127cda250dc017d.vercel-dns-017.com.` | Vercel (website) |
| 3 | TXT | `@` | `google-site-verification=hYO7NUHQS0I4jnnRFj1nTb9yJdvsM0Mk2WWawt9yq60` | **Search Console Domain property. MUST exist in Cloudflare before the switch.** |
| 4 | TXT | `@` | `v=spf1 include:spf.efwd.registrar-servers.com ~all` | Namecheap Email Forwarding SPF. Replaced by Email Routing's SPF. |
| 5 | MX | `@` | `10 eforward1.registrar-servers.com` | Namecheap Email Forwarding. TTL 1800. **Rollback reference.** |
| 6 | MX | `@` | `10 eforward2.registrar-servers.com` | ″ |
| 7 | MX | `@` | `10 eforward3.registrar-servers.com` | ″ |
| 8 | MX | `@` | `15 eforward4.registrar-servers.com` | ″ |
| 9 | MX | `@` | `20 eforward5.registrar-servers.com` | ″ |

Email today: `contact@usetoolpilot.com` → forwarded by Namecheap to `gougua.hfid@gmail.com`.

**To confirm yourself before starting (open items):**
- [ ] `gougua.hfid@gmail.com` is a mailbox you can open. Email Routing sends a verification link
      there, and nothing is forwarded until you click it.
- [ ] Namecheap → Domain List → Manage → **Redirect Email**: write down **every** forwarding rule
      (only `contact`, or also a catch-all `*`). Recreate exactly the same rules in Email Routing.

The live public DNS (checked 2026-11-23 via Cloudflare DNS-over-HTTPS) matches rows 3–9 and the
nameservers. The MX and SPF values were **not** found in Namecheap's documentation text (they're
only shown in screenshots), so this table and the live DNS are the rollback reference, not the
Namecheap docs.

## 2. Preparation (2–3 days before cutover)

1. Take a screenshot of Namecheap → Domain List → Manage → **Advanced DNS** (host records + mail
   settings) and of **Redirect Email**. Store it outside the repo.
2. Lower the TTL of the apex `A` and `www` `CNAME` records to **5 min (300 s)** at least 24 h
   before the switch.
3. Search Console uses a **Domain property** verified by TXT row 3. That's why row 3 must be in
   Cloudflare before the nameserver change (step 3.4).
4. **Stop Vercel from deploying `main`**, without deleting anything: Vercel → Project → Settings →
   Git → **Ignored Build Step** → set the command to `exit 0`. This skips every build but keeps the
   project, the current production deployment and the rollback path.
5. **Freeze pushes to `main`** from now until the switch (step 5) is done and verified.
6. Make sure the GA ID is available for the Cloudflare build (see "Google Analytics ID").

## 3. Cloudflare zone and Email Routing (everything BEFORE the nameserver switch)

Until step 3.6, Namecheap still answers DNS for the domain. Nothing done in Cloudflare is live
yet, so `contact@` keeps working through Namecheap during this whole section.

1. **Add the zone.** Cloudflare dashboard → **Onboard a domain** → `usetoolpilot.com` →
   **Free** plan → full (primary) setup. Partial (CNAME) setup is Business/Enterprise only, and a
   Worker Custom Domain needs an **active** zone. That's why the nameservers must move.
2. **Compare the imported records with the table in section 1, row by row.** Cloudflare's scan
   "is not guaranteed to find all existing DNS records".
   - In Cloudflare → DNS → Records, check rows 1–9 one by one. Value, type and name must match
     exactly.
   - **Add any missing row yourself.** Row 3 (google-site-verification) is mandatory.
   - Set the proxy status: rows 1–2 (A/CNAME to Vercel) → **DNS only** (grey cloud) for now, so
     traffic still goes straight to Vercel after the switch. TXT and MX are never proxied.
   - Delete any extra record you don't recognize from your list. Ask before deleting if unsure.
3. **Email Routing: destination address first.** Email Service → Email Routing → **Destination
   addresses** → add `gougua.hfid@gmail.com`. Open that inbox and click **Verify email address**.
   Until it shows **Verified**, every rule pointing to it stays disabled.
4. **Email Routing: records and rules.**
   - Email Routing refuses to onboard while non-Cloudflare MX records exist (error 2008,
     "Non-Cloudflare MX records exist"). In **Cloudflare's** DNS (not Namecheap's), delete the five
     `eforward*` MX records (rows 5–9) and the Namecheap SPF TXT (row 4). This doesn't affect live
     mail yet, because Namecheap still answers DNS.
   - Onboard the domain in Email Routing. Cloudflare adds:
     `MX @ route1.mx.cloudflare.net`, `MX @ route2.mx.cloudflare.net`,
     `MX @ route3.mx.cloudflare.net` (priorities assigned automatically),
     `TXT @ "v=spf1 include:_spf.mx.cloudflare.net ~all"`, and a DKIM TXT at
     `cf2024-1._domainkey`.
   - Keep **exactly one** SPF TXT record (`v=spf1 …`) at `@`. If you ever add a sending service,
     merge its `include:` into that one record. Don't create a second SPF record.
   - Create the same rules you wrote down in section 1: custom address `contact` → action "Send to
     an email" → `gougua.hfid@gmail.com`. Add the catch-all only if Namecheap has one today.
   - Rules must show **Active** before you continue.
   - **UNVERIFIED:** whether Email Routing can be onboarded while the zone is still **Pending**
     (the docs say only "You must be using Cloudflare DNS"). If the dashboard refuses: do **not**
     delete the eforward MX/SPF from the Cloudflare zone. Switch nameservers with them in place
     (step 3.6), then do 3.4 right after the zone is Active. **UNVERIFIED:** whether Namecheap
     keeps forwarding mail once its DNS is no longer authoritative. Do this quickly, and test
     mail right away (step 6).
5. **SSL/TLS settings** (they only apply after activation): SSL/TLS → Overview → **Full (strict)**.
   Edge Certificates → **Always Use HTTPS: On**. **HSTS: leave OFF** (see step 5.4).
6. **Change nameservers at Namecheap.**
   - Check that DNSSEC is still OFF: Namecheap → Domain List → Manage → **Advanced DNS** → DNSSEC.
     If it's on, turn it off and wait for the DS record to disappear before continuing.
   - Namecheap → Domain List → Manage → **Nameservers** → **Custom DNS** → enter the **two
     nameservers Cloudflare shows you**, copied exactly → click the green checkmark.
7. **Wait for "Active".** Cloudflare checks after 60 seconds, then at growing intervals. The docs
   say to wait "up to 24 hours". You get an email when the zone is Active. The website still comes
   from Vercel (grey-cloud records), so check that `https://usetoolpilot.com` loads normally.

## 4. Build and deploy the production Worker (GA guard + noindex check)

On cutover day, with `main` frozen and Vercel builds skipped:

```powershell
git checkout main; git pull           # after this branch is merged
Remove-Item Env:TOOLPILOT_NOINDEX, Env:TOOLPILOT_ALLOW_MISSING_GA -ErrorAction SilentlyContinue
npm run cf:build                      # fails if the GA ID is missing or HTML has id=undefined
npx wrangler deploy
```

Post-deploy checks on the Worker URL:
```bash
curl -s https://toolpilot.<sub>.workers.dev/ | grep -oE "gtag/js\?id=.{0,2}|gtag\('config', '.{0,2}"   # expect id=G- and 'G-
curl -sI https://toolpilot.<sub>.workers.dev/ | grep -i x-robots-tag                                    # expect NO output
```

## 5. Switch the website to the Worker

1. Workers & Pages → `toolpilot` → Settings → **Domains & Routes** → Add → **Custom Domain** →
   `usetoolpilot.com`. A Custom Domain can't be created on a hostname that already has a CNAME
   record. The apex has an `A` record to Vercel, so delete the apex `A` record (row 1) if the
   dashboard asks. Cloudflare then creates the record and the certificate.
2. **`www` → apex 301.** Replace the `www` CNAME to Vercel (row 2) with a **proxied** (orange
   cloud) placeholder, `AAAA www 100::`. Redirect rules only run on proxied records. The `100::`
   placeholder value is common practice, but **UNVERIFIED** in the fetched docs. Then go to
   Rules → **Redirect Rules** (Single Redirects, 10 rules on Free) → Create rule:
   - Request URL (wildcard): `https://www.*`
   - Target URL: `https://${1}`
   - Status code: **301**
   - Preserve query string: **on**
   Also add the same rule for `http://www.*` if the HTTPS redirect doesn't already cover it.
   Test both.
3. **HTTP → HTTPS:** check that Always Use HTTPS is on (step 3.5).
   `curl -sI http://usetoolpilot.com/` should return a redirect to `https://`. The status code
   (301 or otherwise) is not stated in the docs (**UNVERIFIED**), so note what you see.
4. **HSTS only after HTTPS is confirmed** for the apex and `www` (valid certificate in the
   browser, steps 5.1–5.3 passing). Then SSL/TLS → Edge Certificates → HSTS. Vercel already sends
   `max-age=63072000`, which browsers remember. Don't enable **Preload**. While HSTS is on, never
   set the records to DNS only, pause Cloudflare, or move the nameservers away without HTTPS
   ready on the other side.
5. Set `"workers_dev": false` in `wrangler.jsonc` and redeploy, so the `*.workers.dev` copy of the
   production (indexable) build isn't a public duplicate.
6. In Vercel, **do not delete the project.** Remove only the domain from the Vercel project after
   section 6 passes, and keep the project (with the Ignored Build Step) for **at least 7 days**.

## 6. Post-switch checks (same hour)

1. `node scripts/cf-parity.mjs --baseline https://<vercel-project>.vercel.app --candidate https://usetoolpilot.com`.
   There should be no unexpected differences. The `www`/`http` variant lines should show
   `301 → https://usetoolpilot.com/...`.
2. `curl -sI https://usetoolpilot.com/` → 200, `server: cloudflare`, **no `X-Robots-Tag`**.
3. **GA:** run the `curl … | grep` check from "Google Analytics ID" on `https://usetoolpilot.com/`
   → `id=G-`. Then **GA4 → Realtime** shows your visit.
4. `robots.txt` and `sitemap.xml` load, and the sitemap lists the same URLs.
5. The certificate is valid in the browser for the apex and `www`.
6. The OG Preview tool works (`/tools/og-preview`).
7. **Mail test.**
   - Read the records:
     `nslookup -type=MX usetoolpilot.com 1.1.1.1` → should list only `route1/2/3.mx.cloudflare.net`.
     `nslookup -type=TXT usetoolpilot.com 1.1.1.1` → exactly one `v=spf1 include:_spf.mx.cloudflare.net ~all`,
     plus the google-site-verification record. If you still see `eforward*`, wait for caches
     (the old TTL was 1800 s).
   - From a **different** address (not `gougua.hfid@gmail.com`; e.g. a phone mail app or a
     friend), send to `contact@usetoolpilot.com` with the subject "CF test <time>". It should
     arrive at `gougua.hfid@gmail.com` within minutes, so check Spam too. Email Routing → Overview
     / Activity log shows "Forwarded".
   - Gmail skips your own message when the sender and destination are the same account, so always
     test from another address.
   - Reminder: Email Routing **only receives and forwards**. Replies go out from the Gmail
     address, not from `contact@`.
8. Search Console → URL Inspection → **Test live URL** for: `/`, `/tools/word-counter`,
   `/tools/character-counter`, `/blog`, and one blog post. Each should be "URL is available to
   Google", with the canonical unchanged. Settings → Ownership verification is still OK, which
   means the TXT record made it.
9. Re-submit the sitemap **only** if Search Console shows a fetch error for it.

## 7. After 7 days: choose how to deploy

- **A. Manual** (as in section 4): `npm run cf:build` then `npx wrangler deploy` from an
  up-to-date `main`, with `TOOLPILOT_NOINDEX` unset and the GA ID present, then the two curl checks.
- **B. Workers Builds connected to GitHub:** Worker → Settings → Build → Connect →
  `hafidgg/toolpilot`, production branch `main`. Build command `npm run cf:build`, deploy command
  `npx wrangler deploy`. Add `NEXT_PUBLIC_GA_MEASUREMENT_ID` under **Build** variables (not
  runtime variables). Don't set `TOOLPILOT_NOINDEX`. Turn off non-production branch builds.
  Builds run on Linux.
- **Only after** A or B works: disconnect the Git integration in Vercel (Settings → Git →
  Disconnect). At no point should `main` deploy to both Vercel and Cloudflare.

## 8. Watch for 14 days

- Search Console → Settings → **Crawl stats**: host status green, no rise in 5xx or DNS errors,
  response time not higher than before.
- Search Console → **Page indexing**: no new "Excluded by noindex", "Redirect error" or 5xx.
- Cloudflare → Workers → `toolpilot` → Metrics: errors ≈ 0, requests well under the Free plan's
  100,000/day limit. If daily traffic approaches ~70,000 Worker requests, switch to the $5 Paid plan.
- Email Routing activity log: forwarded mail, no repeated drops.

## Rollback

**Website only (zone stays on Cloudflare), within 7 days:**
1. Workers & Pages → `toolpilot` → Domains & Routes → remove the custom domain `usetoolpilot.com`.
2. DNS → recreate `A @ 216.198.79.1` and `CNAME www 7127cda250dc017d.vercel-dns-017.com.`,
   **DNS only** (grey cloud), TTL 300. Disable the `www` Redirect Rule.
3. Re-add the domain in Vercel if you removed it. Remove `exit 0` from the Ignored Build Step
   before pushing again.
4. `curl -sI https://usetoolpilot.com/` → `server: Vercel`. Mail keeps working through Email
   Routing.

**Full rollback to Namecheap DNS (also undoes Email Routing):**
1. If HSTS was enabled, make sure Vercel serves HTTPS for both hostnames before the switch (it
   does by default).
2. Namecheap → Domain List → Manage → Nameservers → **Namecheap BasicDNS** → green checkmark.
   Namecheap says host records "will not be added to the new nameservers automatically", so check
   Advanced DNS against the table in section 1. Recreate rows 1–3 if they're missing.
3. Turn Namecheap's **Redirect Email** forwarding back on with the same rules. This should restore
   MX rows 5–9 and SPF row 4. If not, add them by hand from the table (mail settings → Email
   Forwarding, or Custom MX with the exact values/priorities).
4. Allow up to 24 h for caches, then repeat the mail test (step 6.7) and check that MX shows
   `eforward*`.

**If the destination address is not verified:** don't change nameservers. Email Routing rules stay
disabled until the link is clicked, so `contact@` would bounce or go nowhere. Re-send the
verification from Destination addresses, check Spam, and continue only when it says Verified. If the
mailbox can't be opened, choose a destination you control first.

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

## Sources (DNS, email, redirects; retrieved 2026-11-23, method: WebFetch)

| Statement | URL | Verbatim quote |
|---|---|---|
| Custom Domain needs an active zone | developers.cloudflare.com/workers/configuration/routing/custom-domains/ | "To add a Custom Domain, you must have:" … "An active Cloudflare zone" |
| No Custom Domain on an existing CNAME | same | "You cannot create a Custom Domain on a hostname with an existing CNAME DNS record or on a zone you do not own." |
| Partial setup not on Free | developers.cloudflare.com/dns/zone-setups/partial-setup/ | "A CNAME setup (partial) is only available to customers on a Business or Enterprise plan." |
| Full setup is the only one on Free | developers.cloudflare.com/dns/zone-setups/full-setup/ | "A primary setup (also known as full) is the most common and the only one available for Free or Pro plans." |
| Scan may miss records | developers.cloudflare.com/dns/zone-setups/full-setup/setup/ | "Since the quick scan is not guaranteed to find all existing DNS records, you need to review your records" |
| DNSSEC off before the NS change | same | "If your domain has DNSSEC active, you must turn it off at your registrar before replacing nameservers." |
| Copy nameservers exactly | same | "If their names are not **copied exactly**, your DNS will not resolve correctly." |
| Propagation time | same | "Wait up to 24 hours while your registrar updates your nameservers." |
| Activation checks | developers.cloudflare.com/dns/zone-setups/reference/domain-status/ | "The first check occurs after 60 seconds and the following attempts happen at gradually increased intervals." |
| Free zone deleted if not active | same | "If your domain is on the Free plan, it will be automatically deleted if it is not activated within 28 days." |
| Email Routing on Free | developers.cloudflare.com/email-routing/ (served as /email-service/) | "Email Routing** processes incoming emails with Workers or forwards them to destination addresses. Available on Free and Paid plans" |
| Cloudflare DNS required | developers.cloudflare.com/email-routing/get-started/enable-email-routing/ | "Note: You must be using Cloudflare DNS to use Email Service." |
| Destination must be verified | developers.cloudflare.com/email-routing/setup/email-routing-addresses/ | "Until a destination address is verified, any routing rule that points to it stays disabled." |
| Verification email | same | "Cloudflare sends a verification email to that address. Open the email and select **Verify email address** to activate it." |
| Limits | developers.cloudflare.com/email-routing/limits/ | Table: routing rules per domain 200; destination addresses per account 200; inbound message size 25 MiB, "Messages larger than this are rejected" |
| MX records added | developers.cloudflare.com/email-routing/setup/email-routing-dns-records/ | "MX yourdomain.com route1.mx.cloudflare.net" (also route2, route3); priority "Assigned automatically by Cloudflare" |
| SPF added | same | "TXT yourdomain.com "v=spf1 include:_spf.mx.cloudflare.net ~all"" |
| DKIM added | same | "TXT cf2024-1._domainkey.yourdomain.com" |
| Other MX must go | same | "If your domain has `MX` records from another provider, Email Routing onboarding fails with error 2008, "Non-Cloudflare MX records exist"." |
| Delete old MX yourself | same | "In the Cloudflare dashboard, go to **DNS** > **Records** and delete your provider's `MX` records." |
| One SPF / merge | same | "If you have existing SPF records, merge them" … "Ensure only one SPF record exists" |
| Receive and forward only | developers.cloudflare.com/email-routing/postmaster/ | "Email Routing does not support sending or replying from your Cloudflare domain." |
| www → apex 301 | developers.cloudflare.com/rules/url-forwarding/examples/redirect-www-to-root/ | "Request URL: `https://www.*`", "Target URL: `https://${1}`", "Status code: *301*", "Preserve query string: Enabled" |
| Redirects on Free | developers.cloudflare.com/rules/url-forwarding/ | "Single Redirects and Bulk Redirects are available on all Cloudflare plans." (Free: 10 rules) |
| Redirects need proxied records | same | "Single Redirects and Bulk Redirects require that you proxy the DNS records of your domain (or subdomain) through Cloudflare." |
| Always Use HTTPS | developers.cloudflare.com/ssl/edge-certificates/additional-options/always-use-https/ | "Always Use HTTPS redirects all your visitor requests from `http` to `https`, for all subdomains and hosts in your application." |
| HSTS only after HTTPS | developers.cloudflare.com/ssl/edge-certificates/additional-options/http-strict-transport-security/ | "Have enabled HTTPS before HSTS so browsers can accept your HSTS settings" |
| HSTS risk | same | "your website becomes inaccessible to visitors for the duration of the Max Age Header or until you enable HTTPS." |
| Namecheap default NS | namecheap.com/support/knowledgebase/article.aspx/767/10/how-to-change-dns-for-a-domain/ | "If you want to point your domain to Namecheap's default DNS, use the following nameservers:" (dns1/dns2.registrar-servers.com) |
| Records not copied on NS change | same | "the host records will not be added to the new nameservers automatically." |
| Namecheap forwarding sets MX/SPF | namecheap.com/support/knowledgebase/article.aspx/308/2214/how-to-set-up-free-email-forwarding/ | "The MX records will be set automatically once you **Save all changes**" |

**UNVERIFIED** (not found in the official text fetched on 2026-11-23):
- The exact Namecheap Email Forwarding MX hostnames/priorities and the SPF value. They're only in
  screenshots. The table in section 1 comes from your inventory and matches live DNS on 2026-11-23.
- `namecheap.com/.../article.aspx/9601/2237/`: HTTP 403, not retried.
- Whether Email Routing can be onboarded while the zone is still Pending.
- Whether Namecheap keeps forwarding once its DNS is no longer authoritative.
- The priorities of `route1/2/3.mx.cloudflare.net` (the docs say "Assigned automatically").
- The HTTP status code used by Always Use HTTPS.
- The `AAAA www 100::` placeholder value. The docs only require a proxied record.
