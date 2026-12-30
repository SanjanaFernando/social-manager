// Server-only client for the Upload-Post API (https://docs.upload-post.com).
// Never import this from a client component: it reads the secret API key.

import { unstable_rethrow } from "next/navigation";

const BASE_URL = "https://api.upload-post.com";

export class UploadPostError extends Error {
  constructor(public status: number, message: string, public body?: unknown) {
    super(message);
  }
}

function apiKey() {
  const key = process.env.UPLOAD_POST_API_KEY;
  if (!key) {
    throw new UploadPostError(500, "UPLOAD_POST_API_KEY is not set. Copy .env.example to .env.local and add your key.");
  }
  return key;
}

type FetchOptions = RequestInit & { query?: Record<string, string | undefined | null> };

export async function upFetch<T = unknown>(path: string, { query, headers, ...init }: FetchOptions = {}): Promise<T> {
  const url = new URL(path, BASE_URL);
  for (const [k, v] of Object.entries(query ?? {})) if (v) url.searchParams.set(k, v);

  const h = new Headers(headers);
  h.set("Authorization", `Apikey ${apiKey()}`);
  if (init.body && typeof init.body === "string" && !h.has("Content-Type")) h.set("Content-Type", "application/json");

  const res = await fetch(url, { ...init, headers: h, cache: "no-store" });
  const text = await res.text();
  let body: unknown = text;
  try {
    body = JSON.parse(text);
  } catch {}

  if (!res.ok) {
    const b = body as { message?: string; error?: string } | string;
    const msg = typeof b === "string" ? b || res.statusText : b?.message || b?.error || res.statusText;
    throw new UploadPostError(res.status, `Upload-Post: ${msg}`, body);
  }
  return body as T;
}

export function errorResponse(e: unknown) {
  unstable_rethrow(e); // let Next.js internal control-flow errors (prerender bail-outs etc.) through
  if (e instanceof UploadPostError) return Response.json({ error: e.message, details: e.body }, { status: e.status });
  console.error(e);
  return Response.json({ error: e instanceof Error ? e.message : "Unknown error" }, { status: 500 });
}

// ---- Types (only the fields this app uses) ----

export type SocialAccount = { handle?: string; display_name?: string; reauth_required?: boolean } | string | null;

export type Profile = {
  username: string;
  display_name?: string;
  created_at?: string;
  social_accounts?: Record<string, SocialAccount>;
};
