import { connection } from "next/server";
import { errorResponse, upFetch, type Profile } from "@/lib/uploadpost";

// List Upload-Post profiles (each profile = one brand/client with its connected social accounts).
export async function GET() {
  await connection(); // always run at request time, never prerender at build
  try {
    const data = await upFetch<{ profiles?: Profile[]; plan?: string; limit?: number }>("/api/uploadposts/users");
    return Response.json({
      profiles: data.profiles ?? [],
      plan: data.plan,
      limit: data.limit,
      defaultProfile: process.env.UPLOAD_POST_DEFAULT_PROFILE || null,
    });
  } catch (e) {
    return errorResponse(e);
  }
}

// Create a profile: { username, display_name? }
export async function POST(req: Request) {
  try {
    const { username, display_name } = await req.json();
    if (!username || !/^[A-Za-z0-9_-]{2,64}$/.test(username)) {
      return Response.json({ error: "Username must be 2-64 characters: letters, numbers, _ or -." }, { status: 400 });
    }
    const data = await upFetch("/api/uploadposts/users", {
      method: "POST",
      body: JSON.stringify({ username, ...(display_name ? { display_name } : {}) }),
    });
    return Response.json(data, { status: 201 });
  } catch (e) {
    return errorResponse(e);
  }
}
