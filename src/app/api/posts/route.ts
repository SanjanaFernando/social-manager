import { connection } from "next/server";
import { isPlatformId } from "@/lib/platforms";
import { STATE_FILTERS, type StateFilter } from "@/lib/post-state";
import { publicPost, refreshUploadPost } from "@/lib/publisher";
import { listPosts, type PostFilter } from "@/lib/store";

export async function GET(req: Request) {
  await connection();
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 20));
  const page = Math.max(1, Number(sp.get("page")) || 1);

  // Optional filters; all absent = the original behaviour (newest first, everything).
  const filter: PostFilter = {};
  const q = sp.get("q")?.trim();
  if (q) filter.q = q.slice(0, 200);
  const state = sp.get("state");
  if (state && (STATE_FILTERS as readonly string[]).includes(state)) filter.state = state as StateFilter;
  const platform = sp.get("platform");
  if (platform && isPlatformId(platform)) filter.platform = platform;
  if (sp.get("order") === "oldest") filter.order = "oldest";

  const { total, posts } = await listPosts((page - 1) * limit, limit, filter);
  const fresh = await Promise.all(posts.map((p) => refreshUploadPost(p)));
  return Response.json({ total, page, limit, posts: fresh.map(publicPost) });
}
