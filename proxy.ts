import { NextRequest, NextResponse } from "next/server";

const BLOCKED_BOT_RE =
  /(python-requests|python-urllib|aiohttp|scrapy|curl\/|wget\/|libwww-perl|go-http-client|java\/|okhttp|axios\/|node-fetch|undici|puppeteer|playwright|selenium|headlesschrome|phantomjs|ahrefsbot|semrushbot|mj12bot|dotbot|bytespider|gptbot|ccbot|claudebot|petalbot|barkrowler|dataforseobot)/i;

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  const ua = request.headers.get("user-agent") ?? "";

  // Allow Vercel cron endpoints with Authorization header and /api/health
  const isCron = pathname.startsWith("/api/cron/");
  const isHealth = pathname === "/api/health";

  if (!isCron && !isHealth && pathname.startsWith("/api/")) {
    if (!ua.trim() || BLOCKED_BOT_RE.test(ua)) {
      return NextResponse.json(
        { error: "Automated scraping is not permitted." },
        { status: 403 }
      );
    }
  }

  const response = NextResponse.next();
  response.headers.set("X-Content-Type-Options", "nosniff");
  response.headers.set("X-Frame-Options", "DENY");
  response.headers.set("Referrer-Policy", "strict-origin-when-cross-origin");
  response.headers.set(
    "Permissions-Policy",
    "camera=(), microphone=(), geolocation=()"
  );

  if (pathname.startsWith("/api/") || pathname.startsWith("/admin")) {
    response.headers.set("X-Robots-Tag", "noindex, nofollow, noarchive");
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
