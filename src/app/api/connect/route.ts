import { PLATFORM_IDS } from "@/lib/platforms";
import { errorResponse, upFetch } from "@/lib/uploadpost";

// Generate an Upload-Post hosted "connect accounts" link for a profile.
// The user opens it and logs in to LinkedIn / Facebook / Instagram / TikTok / Pinterest / YouTube there,
// so this app never handles any platform OAuth itself.
export async function POST(req: Request) {
  try {
    const { username } = await req.json();
    if (!username) return Response.json({ error: "username is required" }, { status: 400 });

    const origin = new URL(req.url).origin;
    const data = await upFetch<{ access_url: string; duration?: string }>("/api/uploadposts/users/generate-jwt", {
      method: "POST",
      body: JSON.stringify({
        username,
        redirect_url: `${origin}/accounts`,
        redirect_button_text: "Back to dashboard",
        connect_title: "Connect your social accounts",
        platforms: PLATFORM_IDS,
        preserve_settings: true,
      }),
    });
    return Response.json({ url: data.access_url, duration: data.duration });
  } catch (e) {
    return errorResponse(e);
  }
}
