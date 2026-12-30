import { errorResponse, upFetch } from "@/lib/uploadpost";

export async function GET(req: Request) {
  try {
    const profile = new URL(req.url).searchParams.get("profile");
    const data = await upFetch<{ boards?: { id: string; name: string }[] }>("/api/uploadposts/pinterest/boards", {
      query: { user: profile },
    });
    return Response.json({ boards: data.boards ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}
