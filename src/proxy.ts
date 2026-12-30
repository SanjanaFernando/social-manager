import { NextResponse, type NextRequest } from "next/server";

// Optional password protection for the whole dashboard (pages + API routes).
// Set DASHBOARD_PASSWORD (and optionally DASHBOARD_USER, default "admin") in .env.local.
// Strongly recommended before deploying: the API routes spend your Upload-Post quota.
export function proxy(req: NextRequest) {
  const password = process.env.DASHBOARD_PASSWORD;
  if (!password) return NextResponse.next();
  const user = process.env.DASHBOARD_USER || "admin";

  const header = req.headers.get("authorization");
  if (header?.startsWith("Basic ")) {
    try {
      const decoded = atob(header.slice(6));
      const i = decoded.indexOf(":");
      if (decoded.slice(0, i) === user && decoded.slice(i + 1) === password) return NextResponse.next();
    } catch {}
  }
  return new NextResponse("Authentication required", {
    status: 401,
    headers: { "WWW-Authenticate": 'Basic realm="Social Media Manager"' },
  });
}

export const config = {
  // /api/media must stay public (Instagram downloads media from it); /api/cron has its own
  // CRON_SECRET; /api/health is the hosting platform's health check.
  matcher: ["/((?!_next/static|_next/image|favicon.ico|api/media/|api/cron|api/health).*)"],
};
