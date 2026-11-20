// Preview builds (e.g. the Cloudflare test deployment) must never be indexed.
// Set TOOLPILOT_NOINDEX=1 at BUILD time for a preview. Unset (the default,
// and the production setting) means no X-Robots-Tag header is added.
const noindexPreview = process.env.TOOLPILOT_NOINDEX === "1";

/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  async headers() {
    return [
      {
        source: "/:path*",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "DENY" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          {
            key: "Permissions-Policy",
            value: "camera=(), microphone=(), geolocation=(), interest-cohort=()",
          },
          ...(noindexPreview
            ? [{ key: "X-Robots-Tag", value: "noindex, nofollow" }]
            : []),
        ],
      },
    ];
  },
};

module.exports = nextConfig;
