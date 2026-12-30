import { connection } from "next/server";
import { publicPost, refreshUploadPost } from "@/lib/publisher";
import { getPost } from "@/lib/store";

export async function GET(_req: Request, ctx: RouteContext<"/api/posts/[id]">) {
  await connection();
  const { id } = await ctx.params;
  const post = await getPost(id);
  if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
  return Response.json(publicPost(await refreshUploadPost(post)));
}
