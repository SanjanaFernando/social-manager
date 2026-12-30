import { errorResponse, upFetch } from "@/lib/uploadpost";

export async function GET(req: Request) {
  try {
    const profile = new URL(req.url).searchParams.get("profile");
    const data = await upFetch<{ pages?: { id: string; name: string; picture?: string }[] }>(
      "/api/uploadposts/facebook/pages",
      { query: { profile } },
    );
    return Response.json({ pages: data.pages ?? [] });
  } catch (e) {
    return errorResponse(e);
  }
}
