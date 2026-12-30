// Server-side configuration and routing: which platforms go direct vs through Upload-Post.
import { isPlatformId, type PlatformId } from "./platforms";

export const DIRECT_CAPABLE = ["facebook", "instagram", "linkedin"] as const satisfies readonly PlatformId[];
export type DirectPlatform = (typeof DIRECT_CAPABLE)[number];
export type Route = "direct" | "upload-post";

export function isDirectCapable(p: string): p is DirectPlatform {
  return (DIRECT_CAPABLE as readonly string[]).includes(p);
}

/** DIRECT_PLATFORMS=facebook,instagram,linkedin (default). Set to "" to send everything through Upload-Post. */
export function directPlatforms(): Set<DirectPlatform> {
  const raw = process.env.DIRECT_PLATFORMS ?? DIRECT_CAPABLE.join(",");
  return new Set(
    raw
      .split(",")
      .map((s) => s.trim().toLowerCase())
      .filter((s) => isPlatformId(s) && isDirectCapable(s)) as DirectPlatform[],
  );
}

export function routeFor(p: PlatformId): Route {
  return isDirectCapable(p) && directPlatforms().has(p) ? "direct" : "upload-post";
}

export const metaConfig = () => ({
  appId: process.env.META_APP_ID ?? "",
  appSecret: process.env.META_APP_SECRET ?? "",
  version: process.env.META_GRAPH_VERSION || "v26.0",
});

export const linkedinConfig = () => ({
  clientId: process.env.LINKEDIN_CLIENT_ID ?? "",
  clientSecret: process.env.LINKEDIN_CLIENT_SECRET ?? "",
  version: process.env.LINKEDIN_VERSION || "202611",
});

export const publicBaseUrl = () => (process.env.PUBLIC_BASE_URL || "").replace(/\/+$/, "");
