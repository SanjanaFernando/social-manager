import { connection } from "next/server";
import { DIRECT_CAPABLE, linkedinConfig, metaConfig, publicBaseUrl, routeFor } from "@/lib/config";
import { PLATFORM_IDS } from "@/lib/platforms";
import { deleteConnection, listConnections } from "@/lib/store";

// Direct connections (no tokens are ever sent to the browser) + routing info for the UI.
export async function GET() {
  await connection();
  const conns = await listConnections();
  return Response.json({
    routing: Object.fromEntries(PLATFORM_IDS.map((p) => [p, routeFor(p)])),
    directCapable: DIRECT_CAPABLE,
    configured: {
      meta: !!(metaConfig().appId && metaConfig().appSecret),
      linkedin: !!(linkedinConfig().clientId && linkedinConfig().clientSecret),
      uploadPost: !!process.env.UPLOAD_POST_API_KEY,
      tokenKey: (process.env.TOKEN_ENCRYPTION_KEY?.length ?? 0) >= 16,
    },
    publicBaseUrl: !!publicBaseUrl(),
    connections: conns.map((c) => ({
      id: c.id,
      platform: c.platform,
      name: c.name,
      picture: c.picture,
      expiresAt: c.expiresAt ?? null,
      expiresInDays: c.expiresAt ? Math.ceil((c.expiresAt - Date.now()) / 86_400_000) : null,
      needsReconnect: !!c.needsReconnect || (!!c.expiresAt && c.expiresAt < Date.now()),
      meta: c.meta ?? {},
      connectedAt: c.connectedAt,
    })),
  });
}

export async function DELETE(req: Request) {
  const id = new URL(req.url).searchParams.get("id");
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  const ok = await deleteConnection(id);
  return Response.json({ ok }, { status: ok ? 200 : 404 });
}
