import { runDuePosts } from "@/lib/publisher";

// For serverless hosting: call every minute with `Authorization: Bearer $CRON_SECRET`
// (e.g. Vercel Cron, GitHub Actions, cron-job.org). Not needed with `next start` on a server.
export const maxDuration = 300;

export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  if (!secret || req.headers.get("authorization") !== `Bearer ${secret}`) {
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  }
  const processed = await runDuePosts();
  return Response.json({ processed });
}
