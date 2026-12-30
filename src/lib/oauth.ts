export type Provider = "meta" | "linkedin";

/** Redirect URI registered in your Meta / LinkedIn app. APP_URL overrides the request origin. */
export function callbackUrl(req: Request, provider: Provider) {
  const base = (process.env.APP_URL || new URL(req.url).origin).replace(/\/+$/, "");
  return `${base}/api/oauth/${provider}/callback`;
}
