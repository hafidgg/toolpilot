// Simple in-memory fixed-window rate limiter.
//
// Caveat: on Cloudflare Workers this state lives in a single isolate. Each
// data centre runs many isolates and they can be evicted at any time, so the
// effective limit is per-isolate and resets unpredictably. It is a best-effort
// brake, not a guarantee. For a hard limit, move to Cloudflare's Rate Limiting
// binding or a Durable Object keyed the same way.

interface Bucket {
  count: number;
  windowStart: number;
}

const buckets = new Map<string, Bucket>();
const PRUNE_AFTER_MS = 5 * 60 * 1000;
let lastPrune = 0;

// Timers are not allowed in a Worker's global scope, so stale entries are
// pruned lazily, at most once per PRUNE_AFTER_MS, during normal requests.
function pruneStale(now: number): void {
  if (now - lastPrune < PRUNE_AFTER_MS) return;
  lastPrune = now;
  for (const [key, bucket] of buckets.entries()) {
    if (now - bucket.windowStart > PRUNE_AFTER_MS) buckets.delete(key);
  }
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number,
  now: number = Date.now()
): { allowed: boolean; remaining: number } {
  pruneStale(now);
  const existing = buckets.get(key);

  if (!existing || now - existing.windowStart > windowMs) {
    buckets.set(key, { count: 1, windowStart: now });
    return { allowed: true, remaining: limit - 1 };
  }

  if (existing.count >= limit) {
    return { allowed: false, remaining: 0 };
  }

  existing.count += 1;
  return { allowed: true, remaining: limit - existing.count };
}

/** Test helper: clears all buckets. */
export function resetRateLimits(): void {
  buckets.clear();
  lastPrune = 0;
}

/**
 * Client identity for rate limiting. Only CF-Connecting-IP is trusted: it is
 * set by Cloudflare and cannot be supplied by the client. X-Forwarded-For and
 * X-Real-IP are client-controllable and deliberately ignored. Requests
 * without the header share one fixed "unknown" bucket.
 */
export function clientKeyFromHeaders(headers: Headers): string {
  const ip = headers.get("cf-connecting-ip")?.trim();
  return ip || "unknown";
}

// ---------------------------------------------------------------------------
// SSRF guard
//
// Literal-match check on the hostname only, with no DNS resolution. Known
// limitation: a public name that resolves to a private address (for example
// nip.io-style names such as 127.0.0.1.nip.io, or DNS rebinding) is NOT
// blocked here. Cloudflare Workers cannot reach private networks anyway, but
// this function must not be relied on for that case.

function parseIPv4(h: string): number[] | null {
  const m = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (!m) return null;
  const parts = m.slice(1).map((x) => parseInt(x, 10));
  return parts.every((p) => p <= 255) ? parts : null;
}

function isBlockedIPv4([a, b]: number[]): boolean {
  if (a === 0) return true; // 0.0.0.0/8
  if (a === 10) return true; // private
  if (a === 127) return true; // loopback
  if (a === 100 && b >= 64 && b <= 127) return true; // CGNAT 100.64/10
  if (a === 169 && b === 254) return true; // link-local / cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return true; // private
  if (a === 192 && b === 168) return true; // private
  if (a === 198 && (b === 18 || b === 19)) return true; // benchmarking 198.18/15
  if (a >= 224) return true; // multicast 224/4, reserved 240/4, broadcast
  return false;
}

/** Expands an IPv6 literal (no brackets) into 8 numeric hextets, or null. */
function parseIPv6(h: string): number[] | null {
  if (!h.includes(":")) return null;
  let s = h;
  // Embedded dotted IPv4 tail (e.g. ::ffff:127.0.0.1)
  const v4Tail = s.match(/^(.*:)(\d{1,3}(?:\.\d{1,3}){3})$/);
  if (v4Tail) {
    const v4 = parseIPv4(v4Tail[2]);
    if (!v4) return null;
    s =
      v4Tail[1] +
      ((v4[0] << 8) | v4[1]).toString(16) +
      ":" +
      ((v4[2] << 8) | v4[3]).toString(16);
  }
  const halves = s.split("::");
  if (halves.length > 2) return null;
  const head = halves[0] ? halves[0].split(":") : [];
  const tail = halves.length === 2 && halves[1] ? halves[1].split(":") : [];
  const missing = 8 - head.length - tail.length;
  if (halves.length === 1 ? missing !== 0 : missing < 1) return null;
  const groups = [...head, ...Array(halves.length === 2 ? missing : 0).fill("0"), ...tail];
  if (groups.length !== 8) return null;
  const nums = groups.map((g) => (/^[0-9a-f]{1,4}$/.test(g) ? parseInt(g, 16) : NaN));
  return nums.some(Number.isNaN) ? null : nums;
}

function isBlockedIPv6(g: number[]): boolean {
  const allZeroPrefix = g.slice(0, 5).every((x) => x === 0);
  if (allZeroPrefix && g[5] === 0 && g[6] === 0 && (g[7] === 0 || g[7] === 1)) return true; // :: and ::1
  if (allZeroPrefix && g[5] === 0xffff) {
    // IPv4-mapped: check the embedded IPv4 address
    return isBlockedIPv4([g[6] >> 8, g[6] & 0xff, g[7] >> 8, g[7] & 0xff]);
  }
  if ((g[0] & 0xfe00) === 0xfc00) return true; // ULA fc00::/7
  if ((g[0] & 0xffc0) === 0xfe80) return true; // link-local fe80::/10
  return false;
}

export function isBlockedHost(hostname: string): boolean {
  let h = hostname.toLowerCase();
  if (h.startsWith("[") && h.endsWith("]")) h = h.slice(1, -1);
  if (!h) return true;

  if (h.endsWith(".")) return true; // trailing dot (e.g. "localhost.")
  if (h === "localhost") return true;
  if (h.endsWith(".localhost") || h.endsWith(".internal") || h.endsWith(".local")) return true;

  const v4 = parseIPv4(h);
  if (v4) return isBlockedIPv4(v4);

  const v6 = parseIPv6(h);
  if (v6) return isBlockedIPv6(v6);
  // Anything containing ":" that didn't parse as IPv6 is not a valid host.
  if (h.includes(":")) return true;

  return false;
}
