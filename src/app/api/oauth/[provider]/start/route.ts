import { randomBytes } from "node:crypto";
import { cookies } from "next/headers";
import { linkedinConfig, metaConfig } from "@/lib/config";
import { metaAuthUrl } from "@/lib/direct/meta";
import { linkedinAuthUrl } from "@/lib/direct/linkedin";
import { callbackUrl, type Provider } from "@/lib/oauth";

export async function GET(req: Request, ctx: RouteContext<"/api/oauth/[provider]/start">) {
  const { provider } = await ctx.params;
  const redirectUri = callbackUrl(req, provider as Provider);
  const state = randomBytes(16).toString("hex");

  let url: string;
  if (provider === "meta") {
    const c = metaConfig();
    if (!c.appId || !c.appSecret) return back(req, "META_APP_ID and META_APP_SECRET are not set in .env.local");
    url = metaAuthUrl(redirectUri, state);
  } else if (provider === "linkedin") {
    const c = linkedinConfig();
    if (!c.clientId || !c.clientSecret) return back(req, "LINKEDIN_CLIENT_ID and LINKEDIN_CLIENT_SECRET are not set in .env.local");
    url = linkedinAuthUrl(redirectUri, state);
  } else {
    return new Response("Unknown provider", { status: 404 });
  }

  (await cookies()).set(`oauth_state_${provider}`, state, {
    httpOnly: true,
    sameSite: "lax",
    secure: redirectUri.startsWith("https://"),
    path: "/",
    maxAge: 600,
  });
  return Response.redirect(url, 302);
}

function back(req: Request, error: string) {
  return Response.redirect(new URL(`/accounts?error=${encodeURIComponent(error)}`, req.url), 302);
}
