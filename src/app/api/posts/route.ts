import { connection } from "next/server";
import { publicPost, refreshUploadPost } from "@/lib/publisher";
import { listPosts } from "@/lib/store";

export async function GET(req: Request) {
  await connection();
  const sp = new URL(req.url).searchParams;
  const limit = Math.min(100, Math.max(1, Number(sp.get("limit")) || 20));
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const { total, posts } = await listPosts((page - 1) * limit, limit);
  const fresh = await Promise.all(posts.map((p) => refreshUploadPost(p)));
  return Response.json({ total, page, limit, posts: fresh.map(publicPost) });
}
