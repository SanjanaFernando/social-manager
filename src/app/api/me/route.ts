import { connection } from "next/server";

// Who is signed in to the dashboard (HTTP Basic auth from proxy.ts) and whether it is protected.
export async function GET() {
  await connection();
  const protectedByPassword = !!process.env.DASHBOARD_PASSWORD;
  return Response.json({
    user: protectedByPassword ? process.env.DASHBOARD_USER || "admin" : null,
    protected: protectedByPassword,
  });
}
