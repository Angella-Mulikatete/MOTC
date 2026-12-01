import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse, type NextRequest } from "next/server";

/**
 * Optional password on the whole site (HTTP Basic auth), for private test deployments.
 * On only when SITE_PASSWORD is set; any username is accepted. Provider callbacks stay open
 * (MTN, Airtel and Blink can't log in; they have their own tokens/signatures), and so does
 * /api/health for the host's health check.
 */
const OPEN_PATHS = [/^\/api\/callbacks\//, /^\/api\/health$/];

const digest = (value: string) => createHash("sha256").update(value).digest();

function passwordMatches(header: string | null, password: string) {
  if (!header?.startsWith("Basic ")) return false;
  const decoded = Buffer.from(header.slice(6), "base64").toString("utf8");
  const given = decoded.slice(decoded.indexOf(":") + 1);
  // Compare fixed-length digests so the check takes the same time whatever was typed.
  return decoded.includes(":") && timingSafeEqual(digest(given), digest(password));
}

export function proxy(request: NextRequest) {
  const password = process.env.SITE_PASSWORD;
  if (!password || OPEN_PATHS.some((p) => p.test(request.nextUrl.pathname))) return NextResponse.next();
  if (passwordMatches(request.headers.get("authorization"), password)) return NextResponse.next();
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="MOTC test", charset="UTF-8"' },
  });
}

export const config = {
  // Everything except build assets; those carry no data and are fetched with the page's credentials anyway.
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"],
};
