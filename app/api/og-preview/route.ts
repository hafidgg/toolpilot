import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, clientKeyFromHeaders } from "@/lib/rate-limit";
import { fetchOgPreview, OgPreviewError, validateTargetUrl } from "@/lib/og-preview";

const RATE_LIMIT = 15; // requests
const RATE_WINDOW_MS = 60 * 1000; // per minute, per client IP (CF-Connecting-IP)

export async function GET(req: NextRequest) {
  const key = clientKeyFromHeaders(req.headers);
  const { allowed } = checkRateLimit(`og-preview:${key}`, RATE_LIMIT, RATE_WINDOW_MS);
  if (!allowed) {
    return NextResponse.json(
      { error: "Too many requests. Please wait a moment and try again." },
      { status: 429 }
    );
  }

  const target = req.nextUrl.searchParams.get("url");
  if (!target) {
    return NextResponse.json({ error: "Missing url parameter" }, { status: 400 });
  }

  let parsed: URL;
  try {
    parsed = new URL(target);
  } catch {
    return NextResponse.json({ error: "Invalid URL" }, { status: 400 });
  }

  const invalid = validateTargetUrl(parsed);
  if (invalid) {
    return NextResponse.json({ error: invalid }, { status: 400 });
  }

  try {
    return NextResponse.json(await fetchOgPreview(parsed, fetch));
  } catch (err) {
    if (err instanceof OgPreviewError) {
      return NextResponse.json({ error: err.message }, { status: err.status });
    }
    return NextResponse.json(
      { error: "Could not fetch that URL. It may be blocking automated requests." },
      { status: 502 }
    );
  }
}
