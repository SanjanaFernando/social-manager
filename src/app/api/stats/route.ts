import { connection } from "next/server";
import { refreshUploadPost } from "@/lib/publisher";
import { allPosts } from "@/lib/store";

const WINDOW_DAYS = 180; // two 90-day periods, so the overview can compare against the previous one

// Compact activity feed for the overview and notifications. Bucketing by day happens in the
// browser so it follows the viewer's time zone.
export async function GET() {
  await connection();
  const since = Date.now() - WINDOW_DAYS * 86_400_000;
  const all = await allPosts();
  const recent = all.filter((p) => new Date(p.createdAt).getTime() >= since || (p.scheduledAt && new Date(p.scheduledAt).getTime() >= Date.now()));

  // Keep the newest few up to date with Upload-Post, like the history list does.
  const head = await Promise.all(recent.slice(0, 10).map((p) => refreshUploadPost(p)));
  const posts = [...head, ...recent.slice(10)];

  return Response.json({
    total: all.length,
    posts: posts.map((p) => ({
      id: p.id,
      createdAt: p.createdAt,
      scheduledAt: p.scheduledAt,
      kind: p.kind,
      caption: (p.caption || Object.values(p.captions)[0] || "").slice(0, 240),
      mediaCount: p.media.length,
      targets: p.targets.map((t) => ({
        platform: t.platform,
        via: t.via,
        accountName: t.accountName,
        status: t.status,
        url: t.url,
        error: t.error,
        updatedAt: t.updatedAt,
      })),
    })),
  });
}
