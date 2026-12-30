import { cookies } from "next/headers";
import { unstable_rethrow } from "next/navigation";
import { metaHandleCallback } from "@/lib/direct/meta";
import { linkedinHandleCallback } from "@/lib/direct/linkedin";
import { callbackUrl, type Provider } from "@/lib/oauth";
import { upsertConnection } from "@/lib/store";

export async function GET(req: Request, ctx: RouteContext<"/api/oauth/[provider]/callback">) {
  const { provider } = await ctx.params;
  const sp = new URL(req.url).searchParams;
  const jar = await cookies();
  const expected = jar.get(`oauth_state_${provider}`)?.value;
  jar.delete(`oauth_state_${provider}`);

  const go = (q: string) => Response.redirect(new URL(`/accounts?${q}`, req.url), 302);

  const denied = sp.get("error_description") || sp.get("error");
  if (denied) return go(`error=${encodeURIComponent(denied)}`);
  const code = sp.get("code");
  if (!code || !expected || sp.get("state") !== expected) {
    return go(`error=${encodeURIComponent("Login expired or was tampered with. Please try again.")}`);
  }

  try {
    const redirectUri = callbackUrl(req, provider as Provider);
    const conns =
      provider === "meta"
        ? await metaHandleCallback(code, redirectUri)
        : provider === "linkedin"
          ? await linkedinHandleCallback(code, redirectUri)
          : null;
    if (!conns) return new Response("Unknown provider", { status: 404 });
    if (conns.length === 0) {
      return go(
        `error=${encodeURIComponent("No Facebook Pages were shared. Re-connect and select at least one Page (and its linked Instagram account).")}`,
      );
    }
    for (const c of conns) await upsertConnection(c);
    return go(`connected=${encodeURIComponent(conns.map((c) => c.name).join(", "))}`);
  } catch (e) {
    unstable_rethrow(e);
    console.error(e);
    return go(`error=${encodeURIComponent(e instanceof Error ? e.message : String(e))}`);
  }
}
