import { isBlockedHost } from "./rate-limit";

export const MAX_REDIRECTS = 3;
export const MAX_BYTES = 200_000;
export const MAX_TITLE_LENGTH = 300;
export const MAX_DESCRIPTION_LENGTH = 1000;
export const MAX_SITE_NAME_LENGTH = 200;
const ALLOWED_PORTS = new Set(["", "80", "443"]);
const HTML_TYPES = ["text/html", "application/xhtml+xml"];

export class OgPreviewError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

/**
 * Validates a URL to be fetched (the user's URL and every redirect target).
 * Returns an error message, or null if the URL is allowed.
 */
export function validateTargetUrl(url: URL): string | null {
  if (url.protocol !== "http:" && url.protocol !== "https:") {
    return "Only http and https URLs can be previewed.";
  }
  if (url.username || url.password) {
    return "URLs containing a username or password can't be previewed.";
  }
  // URL normalizes a scheme's default port to "", so this allows the default
  // port, or 80/443 written explicitly.
  if (!ALLOWED_PORTS.has(url.port)) {
    return "Only the standard ports (80 and 443) are allowed.";
  }
  if (isBlockedHost(url.hostname)) {
    return "That host can't be previewed.";
  }
  return null;
}

type FetchLike = (input: string, init?: RequestInit) => Promise<Response>;

/**
 * Fetches a URL following at most MAX_REDIRECTS redirects manually,
 * re-validating every target. Returns the final response and its URL.
 */
export async function fetchWithValidatedRedirects(
  start: URL,
  fetchImpl: FetchLike,
  init: RequestInit = {}
): Promise<{ res: Response; finalUrl: URL }> {
  let current = start;
  for (let hop = 0; ; hop++) {
    const err = validateTargetUrl(current);
    if (err) throw new OgPreviewError(hop === 0 ? err : `Redirect blocked: ${err}`, 400);

    const res = await fetchImpl(current.toString(), { ...init, redirect: "manual" });
    if (res.status < 300 || res.status >= 400 || res.status === 304) {
      return { res, finalUrl: current };
    }

    const location = res.headers.get("location");
    res.body?.cancel().catch(() => {});
    if (!location) return { res, finalUrl: current };
    if (hop >= MAX_REDIRECTS) {
      throw new OgPreviewError(`Too many redirects (more than ${MAX_REDIRECTS}).`, 502);
    }
    try {
      current = new URL(location, current);
    } catch {
      throw new OgPreviewError("The page redirected to an invalid URL.", 502);
    }
  }
}

export function isHtmlContentType(contentType: string | null): boolean {
  if (!contentType) return false;
  const base = contentType.split(";")[0].trim().toLowerCase();
  return HTML_TYPES.includes(base);
}

/** Reads at most maxBytes of the body as text. */
export async function readCapped(res: Response, maxBytes = MAX_BYTES): Promise<string> {
  const decoder = new TextDecoder();
  const reader = res.body?.getReader();
  if (!reader) {
    const buf = new Uint8Array(await res.arrayBuffer());
    return decoder.decode(buf.subarray(0, maxBytes));
  }
  let html = "";
  let received = 0;
  while (received < maxBytes) {
    const { done, value } = await reader.read();
    if (done) break;
    const chunk = value.byteLength > maxBytes - received ? value.subarray(0, maxBytes - received) : value;
    received += chunk.byteLength;
    html += decoder.decode(chunk, { stream: true });
  }
  reader.cancel().catch(() => {});
  return html + decoder.decode();
}

const NAMED_ENTITIES: Record<string, string> = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, ent: string) => {
    if (ent[0] === "#") {
      const code = ent[1] === "x" || ent[1] === "X" ? parseInt(ent.slice(2), 16) : parseInt(ent.slice(1), 10);
      if (!Number.isFinite(code) || code < 1 || code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff)) {
        return whole;
      }
      return String.fromCodePoint(code);
    }
    return NAMED_ENTITIES[ent.toLowerCase()] ?? whole;
  });
}

function clean(value: string | null, max: number): string | null {
  if (value == null) return null;
  const text = decodeEntities(value).replace(/\s+/g, " ").trim();
  if (!text) return null;
  const chars = Array.from(text);
  return chars.length > max ? chars.slice(0, max - 1).join("") + "…" : text;
}

function attr(tag: string, name: string): string | null {
  const re = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)'|([^\\s"'>]+))`, "i");
  const m = tag.match(re);
  return m ? (m[1] ?? m[2] ?? m[3] ?? "") : null;
}

/** Finds a meta tag by property or name, in any attribute order. */
export function getMeta(html: string, key: string): string | null {
  const tags = html.match(/<meta\b[^>]*>/gi) ?? [];
  const wanted = key.toLowerCase();
  for (const tag of tags) {
    const prop = attr(tag, "property") ?? attr(tag, "name");
    if (prop?.toLowerCase() === wanted) {
      const content = attr(tag, "content");
      if (content != null) return content;
    }
  }
  return null;
}

/** Resolves an image URL against the page URL; only http(s) is allowed. */
export function resolveImageUrl(raw: string | null, pageUrl: URL): string | null {
  if (!raw) return null;
  try {
    const u = new URL(decodeEntities(raw).trim(), pageUrl);
    if (u.protocol !== "http:" && u.protocol !== "https:") return null;
    return u.toString();
  } catch {
    return null;
  }
}

/** Returns the URL without any username/password. */
export function stripCredentials(url: URL): string {
  const copy = new URL(url.toString());
  copy.username = "";
  copy.password = "";
  return copy.toString();
}

/**
 * pageUrl is the final URL after redirects (used to resolve the image);
 * displayUrl is what is echoed back to the client (credentials removed).
 */
export function parseOgData(html: string, pageUrl: URL, displayUrl: URL = pageUrl) {
  const titleMatch = html.match(/<title[^>]*>([^<]*)<\/title>/i);
  return {
    title: clean(getMeta(html, "og:title") ?? (titleMatch ? titleMatch[1] : null), MAX_TITLE_LENGTH),
    description: clean(
      getMeta(html, "og:description") ?? getMeta(html, "description"),
      MAX_DESCRIPTION_LENGTH
    ),
    image: resolveImageUrl(getMeta(html, "og:image"), pageUrl),
    siteName: clean(getMeta(html, "og:site_name"), MAX_SITE_NAME_LENGTH),
    url: stripCredentials(displayUrl),
  };
}

/** Full pipeline used by the route: fetch, check, read capped, parse. */
export async function fetchOgPreview(start: URL, fetchImpl: FetchLike) {
  const { res, finalUrl } = await fetchWithValidatedRedirects(start, fetchImpl, {
    headers: { "User-Agent": "ToolPilotBot/1.0 (+https://usetoolpilot.com)" },
    signal: AbortSignal.timeout(8000),
  });
  if (!res.ok) {
    res.body?.cancel().catch(() => {});
    throw new OgPreviewError(`The page returned HTTP ${res.status}.`, 502);
  }
  if (!isHtmlContentType(res.headers.get("content-type"))) {
    res.body?.cancel().catch(() => {});
    throw new OgPreviewError("That URL didn't return an HTML page.", 502);
  }
  const html = await readCapped(res);
  return parseOgData(html, finalUrl, start);
}
