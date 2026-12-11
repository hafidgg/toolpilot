import { beforeEach, describe, expect, it, vi } from "vitest";
import {
  checkRateLimit,
  clientKeyFromHeaders,
  isBlockedHost,
  resetRateLimits,
} from "../rate-limit";
import {
  decodeEntities,
  fetchOgPreview,
  fetchWithValidatedRedirects,
  getMeta,
  isHtmlContentType,
  OgPreviewError,
  parseOgData,
  readCapped,
  resolveImageUrl,
  validateTargetUrl,
} from "../og-preview";

const host = (u: string) => new URL(u).hostname;

describe("isBlockedHost", () => {
  it.each([
    "localhost",
    "0.0.0.0",
    "127.0.0.1",
    "127.255.0.9",
    "10.1.2.3",
    "172.16.0.1",
    "172.31.255.255",
    "192.168.1.1",
    "169.254.169.254",
    "0.1.2.3",
    "100.64.0.1",
    "100.127.255.255",
    "198.18.0.1",
    "198.19.255.255",
    "224.0.0.1",
    "239.255.255.255",
    "240.0.0.1",
    "255.255.255.255",
    "localhost.",
    "example.com.",
    "foo.localhost",
    "metadata.google.internal",
    "printer.local",
  ])("blocks %s", (h) => {
    expect(isBlockedHost(h)).toBe(true);
  });

  it.each([
    "http://[::1]/",
    "http://[::]/",
    "http://[::ffff:127.0.0.1]/",
    "http://[::ffff:10.0.0.1]/",
    "http://[::ffff:169.254.169.254]/",
    "http://[fc00::1]/",
    "http://[fd12:3456::1]/",
    "http://[fe80::1]/",
    "http://[febf::1]/",
    "http://0x7f.1/",
    "http://2130706433/",
  ])("blocks the hostname of %s as parsed by URL", (u) => {
    expect(isBlockedHost(host(u))).toBe(true);
  });

  it("blocks bracketed IPv6 passed directly", () => {
    expect(isBlockedHost("[::1]")).toBe(true);
    expect(isBlockedHost("::1")).toBe(true);
  });

  it.each([
    "example.com",
    "100.63.255.255",
    "100.128.0.1",
    "172.15.0.1",
    "172.32.0.1",
    "198.17.0.1",
    "198.20.0.1",
    "223.255.255.255",
    "8.8.8.8",
    "localhost.example.com",
    "internal.example.com",
  ])("allows %s", (h) => {
    expect(isBlockedHost(h)).toBe(false);
  });

  it.each(["http://[2606:4700::1111]/", "http://[::ffff:8.8.8.8]/", "http://[fec0::1]/"])(
    "allows public IPv6 %s",
    (u) => {
      expect(isBlockedHost(host(u))).toBe(false);
    }
  );

  it("does NOT block nip.io-style names (known limitation: no DNS resolution)", () => {
    expect(isBlockedHost("127.0.0.1.nip.io")).toBe(false);
  });
});

describe("validateTargetUrl", () => {
  it("allows http/https with default or standard ports", () => {
    for (const u of [
      "https://example.com/",
      "http://example.com/",
      "https://example.com:443/",
      "http://example.com:80/",
      "https://example.com:80/",
      "http://example.com:443/",
    ]) {
      expect(validateTargetUrl(new URL(u))).toBeNull();
    }
  });

  it("rejects other protocols", () => {
    for (const u of ["ftp://example.com/", "file:///etc/passwd", "javascript:alert(1)", "data:text/html,hi"]) {
      expect(validateTargetUrl(new URL(u))).toMatch(/http and https/);
    }
  });

  it("rejects credentials", () => {
    expect(validateTargetUrl(new URL("https://user:pass@example.com/"))).toMatch(/username or password/);
    expect(validateTargetUrl(new URL("https://user@example.com/"))).toMatch(/username or password/);
  });

  it("rejects non-standard ports", () => {
    for (const u of ["https://example.com:8443/", "http://example.com:8080/", "http://example.com:22/"]) {
      expect(validateTargetUrl(new URL(u))).toMatch(/standard ports/);
    }
  });

  it("rejects blocked hosts", () => {
    expect(validateTargetUrl(new URL("http://[::1]/"))).toMatch(/can't be previewed/);
  });
});

describe("rate limiter key", () => {
  beforeEach(() => resetRateLimits());

  it("uses CF-Connecting-IP only", () => {
    const h = new Headers({ "cf-connecting-ip": "203.0.113.5", "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" });
    expect(clientKeyFromHeaders(h)).toBe("203.0.113.5");
  });

  it("ignores X-Forwarded-For and X-Real-IP when CF-Connecting-IP is missing", () => {
    expect(clientKeyFromHeaders(new Headers({ "x-forwarded-for": "1.2.3.4", "x-real-ip": "5.6.7.8" }))).toBe("unknown");
    expect(clientKeyFromHeaders(new Headers())).toBe("unknown");
  });

  it("a spoofed X-Forwarded-For does not get a fresh bucket", () => {
    const key = (xff: string) =>
      clientKeyFromHeaders(new Headers({ "cf-connecting-ip": "203.0.113.5", "x-forwarded-for": xff }));
    const now = 1_000_000;
    for (let i = 0; i < 15; i++) {
      expect(checkRateLimit(`og:${key(`9.9.9.${i}`)}`, 15, 60_000, now).allowed).toBe(true);
    }
    expect(checkRateLimit(`og:${key("9.9.9.200")}`, 15, 60_000, now).allowed).toBe(false);
    expect(checkRateLimit(`og:${key("9.9.9.200")}`, 15, 60_000, now + 60_001).allowed).toBe(true);
  });
});

type Route = { status: number; headers?: Record<string, string>; body?: string };

function mockFetch(routes: Record<string, Route>) {
  return vi.fn(async (url: string, init?: RequestInit) => {
    expect(init?.redirect).toBe("manual");
    const r = routes[url];
    if (!r) throw new Error(`unexpected fetch ${url}`);
    return new Response(r.body ?? null, { status: r.status, headers: r.headers });
  });
}

const HTML = { "content-type": "text/html; charset=utf-8" };

describe("redirect handling", () => {
  it("follows up to 3 redirects, resolving relative Location", async () => {
    const f = mockFetch({
      "https://a.example/": { status: 301, headers: { location: "https://b.example/x" } },
      "https://b.example/x": { status: 302, headers: { location: "/y" } },
      "https://b.example/y": { status: 307, headers: { location: "z" } },
      "https://b.example/z": { status: 200, headers: HTML, body: "<title>ok</title>" },
    });
    const { res, finalUrl } = await fetchWithValidatedRedirects(new URL("https://a.example/"), f);
    expect(res.status).toBe(200);
    expect(finalUrl.toString()).toBe("https://b.example/z");
    expect(f).toHaveBeenCalledTimes(4);
  });

  it("rejects a 4th redirect", async () => {
    const f = mockFetch({
      "https://a.example/1": { status: 301, headers: { location: "/2" } },
      "https://a.example/2": { status: 301, headers: { location: "/3" } },
      "https://a.example/3": { status: 301, headers: { location: "/4" } },
      "https://a.example/4": { status: 301, headers: { location: "/5" } },
    });
    await expect(fetchWithValidatedRedirects(new URL("https://a.example/1"), f)).rejects.toThrow(
      /Too many redirects/
    );
    expect(f).toHaveBeenCalledTimes(4);
  });

  it.each([
    "http://169.254.169.254/latest/meta-data/",
    "http://[::1]/",
    "http://user:pw@example.com/",
    "http://example.com:8080/",
    "file:///etc/passwd",
  ])("rejects a redirect to %s without fetching it", async (target) => {
    const f = mockFetch({ "https://a.example/": { status: 302, headers: { location: target } } });
    const p = fetchWithValidatedRedirects(new URL("https://a.example/"), f);
    await expect(p).rejects.toBeInstanceOf(OgPreviewError);
    await expect(fetchWithValidatedRedirects(new URL("https://a.example/"), f)).rejects.toThrow(/Redirect blocked/);
    expect(f.mock.calls.every(([u]) => u === "https://a.example/")).toBe(true);
  });
});

describe("content type and status", () => {
  it("accepts html and xhtml only", () => {
    expect(isHtmlContentType("text/html")).toBe(true);
    expect(isHtmlContentType("TEXT/HTML; charset=UTF-8")).toBe(true);
    expect(isHtmlContentType("application/xhtml+xml")).toBe(true);
    expect(isHtmlContentType("application/json")).toBe(false);
    expect(isHtmlContentType("image/png")).toBe(false);
    expect(isHtmlContentType(null)).toBe(false);
  });

  it("rejects non-HTML responses", async () => {
    const f = mockFetch({ "https://a.example/": { status: 200, headers: { "content-type": "application/pdf" }, body: "x" } });
    await expect(fetchOgPreview(new URL("https://a.example/"), f)).rejects.toThrow(/didn't return an HTML page/);
  });

  it("rejects non-OK responses", async () => {
    const f = mockFetch({ "https://a.example/": { status: 404, headers: HTML, body: "<title>nf</title>" } });
    await expect(fetchOgPreview(new URL("https://a.example/"), f)).rejects.toThrow(/HTTP 404/);
  });

  it("caps the body size", async () => {
    const big = "a".repeat(500_000);
    expect((await readCapped(new Response(big), 200_000)).length).toBe(200_000);
  });
});

describe("parsing", () => {
  const page = new URL("https://example.com/blog/post");

  it("reads meta tags in either attribute order", () => {
    const html = `
      <meta content="Desc first" name="description">
      <meta property='og:title' content='Prop first'>
      <meta content=Unquoted property=og:site_name>`;
    expect(getMeta(html, "description")).toBe("Desc first");
    expect(getMeta(html, "og:title")).toBe("Prop first");
    expect(getMeta(html, "og:site_name")).toBe("Unquoted");
  });

  it("decodes entities", () => {
    expect(decodeEntities("Tom &amp; Jerry &lt;3 &gt; &quot;x&quot; &#39;y&#39; &#x1F600; &#8212;")).toBe(
      "Tom & Jerry <3 > \"x\" 'y' 😀 —"
    );
    expect(decodeEntities("&bogus; &#0;")).toBe("&bogus; &#0;");
  });

  it("caps title and description length", () => {
    const html = `<meta property="og:title" content="${"t".repeat(1000)}"><meta name="description" content="${"d".repeat(5000)}">`;
    const d = parseOgData(html, page);
    expect(Array.from(d.title!).length).toBe(300);
    expect(Array.from(d.description!).length).toBe(1000);
  });

  it("falls back to <title> and strips credentials from the returned url", () => {
    const d = parseOgData("<title>A &amp; B</title>", page, new URL("https://u:p@example.com/"));
    expect(d.title).toBe("A & B");
    expect(d.url).toBe("https://example.com/");
  });
});

describe("image URL", () => {
  const page = new URL("https://example.com/blog/post");

  it("resolves relative URLs against the page", () => {
    expect(resolveImageUrl("/img/a.png", page)).toBe("https://example.com/img/a.png");
    expect(resolveImageUrl("b.png", page)).toBe("https://example.com/blog/b.png");
    expect(resolveImageUrl("//cdn.example.net/c.png", page)).toBe("https://cdn.example.net/c.png");
    expect(resolveImageUrl("https://x.example/a.png?a=1&amp;b=2", page)).toBe("https://x.example/a.png?a=1&b=2");
  });

  it("drops non-http(s) and invalid URLs", () => {
    expect(resolveImageUrl("data:image/png;base64,AAAA", page)).toBeNull();
    expect(resolveImageUrl("javascript:alert(1)", page)).toBeNull();
    expect(resolveImageUrl("ftp://example.com/a.png", page)).toBeNull();
    expect(resolveImageUrl("http://[bad", page)).toBeNull();
    expect(resolveImageUrl(null, page)).toBeNull();
    expect(resolveImageUrl("", page)).toBeNull();
  });

  it("resolves against the final URL after redirects", async () => {
    const f = mockFetch({
      "https://a.example/": { status: 301, headers: { location: "https://b.example/dir/page" } },
      "https://b.example/dir/page": {
        status: 200,
        headers: HTML,
        body: '<meta content="img.png" property="og:image">',
      },
    });
    const d = await fetchOgPreview(new URL("https://a.example/"), f);
    expect(d.image).toBe("https://b.example/dir/img.png");
    expect(d.url).toBe("https://a.example/");
  });
});
