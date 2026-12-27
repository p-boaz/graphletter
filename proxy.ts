import { NextResponse, type NextRequest } from "next/server";
import { getApiRateLimitConfig } from "@/lib/api/rate-limit-config";
import { FORMER_ACCOUNTS_URL, workspaceEnabled } from "@/lib/config/deployment";
import {
  checkFixedWindowRateLimit,
  createRateLimitHeaders,
  getClientIpAddress,
} from "@/lib/security/rate-limit";

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (!workspaceEnabled()) {
    const read = request.method === "GET" || request.method === "HEAD";
    const path = pathname.replace(/\/$/, "");
    if (read && path !== "/api" && !path.startsWith("/api/")) {
      // A bookmark may contain a callback code or an email. Drop the entire query.
      return NextResponse.redirect(new URL(FORMER_ACCOUNTS_URL, request.url), 303);
    }
    const catalog =
      /^\/api\/scf\/(erl|evidence-requests|stats|(assessment-objectives|controls|frameworks)(\/[^/]+)?)$/;
    const publicRead = read && (path === "/api/try-it-out/demo/quota" || catalog.test(path));
    const sample = request.method === "POST" && path === "/api/try-it-out/demo";
    if (!publicRead && !sample) {
      return NextResponse.json(
        { error: "Hosted workspaces have closed.", details: FORMER_ACCOUNTS_URL },
        { status: 410, headers: { "Cache-Control": "no-store" } }
      );
    }
  }
  const config = getApiRateLimitConfig(pathname, request.method);

  if (!config) {
    return NextResponse.next();
  }

  const clientIp = getClientIpAddress(request.headers) ?? "unknown";
  const result = checkFixedWindowRateLimit({
    namespace: `${config.namespace}:${request.method.toUpperCase()}`,
    key: clientIp,
    windowMs: config.windowMs,
    maxRequests: config.maxRequests,
  });

  if (result.allowed) {
    return NextResponse.next();
  }

  return NextResponse.json(
    {
      error: config.message,
      retryAfterSeconds: result.retryAfterSeconds,
    },
    {
      status: 429,
      headers: createRateLimitHeaders(result),
    }
  );
}

export const config = {
  matcher: [
    "/api/:path*",
    "/:section(admin|assessments|auth|dashboard|evidence|profile|reports)/:path*",
  ],
};
