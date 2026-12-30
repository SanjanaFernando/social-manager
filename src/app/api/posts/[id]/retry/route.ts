import { after } from "next/server";
import { retryPost } from "@/lib/publisher";
import { getPost } from "@/lib/store";

// Retry failed direct (Facebook / Instagram / LinkedIn) targets of a post.
export async function POST(_req: Request, ctx: RouteContext<"/api/posts/[id]/retry">) {
  const { id } = await ctx.params;
  const post = await getPost(id);
  if (!post) return Response.json({ error: "Post not found" }, { status: 404 });
  const failed = post.targets.filter((t) => t.via === "direct" && t.status === "failed").length;
  if (!failed) return Response.json({ error: "Nothing to retry" }, { status: 400 });
  after(() => retryPost(id));
  return Response.json({ retrying: failed });
}
