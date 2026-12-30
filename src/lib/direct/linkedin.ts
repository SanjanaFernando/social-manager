// Direct LinkedIn posting to a member's personal profile, using your own LinkedIn app with the
// self-serve "Sign In with LinkedIn using OpenID Connect" + "Share on LinkedIn" products.
// Uses the versioned Posts / Images / Videos APIs (https://api.linkedin.com/rest/...).
import { linkedinConfig } from "../config";
import { encrypt } from "../crypto";
import { readMedia } from "../media";
import { isVideo } from "../platforms";
import { DirectError, type NewConnection, type PublishContext, type PublishResult } from "./types";

const API = "https://api.linkedin.com";
export const LINKEDIN_SCOPES = ["openid", "profile", "w_member_social"];

function restHeaders(token: string, json = true): HeadersInit {
  return {
    Authorization: `Bearer ${token}`,
    "Linkedin-Version": linkedinConfig().version,
    "X-Restli-Protocol-Version": "2.0.0",
    ...(json ? { "Content-Type": "application/json" } : {}),
  };
}

async function liError(res: Response, what: string) {
  const text = await res.text();
  let msg = text;
  try {
    const j = JSON.parse(text);
    msg = j.message || j.error_description || j.error || text;
  } catch {}
  return new DirectError(`LinkedIn ${what}: ${msg || res.statusText} (${res.status})`, res.status === 401);
}

async function liJson<T>(path: string, token: string, body: unknown, what: string): Promise<T> {
  const res = await fetch(`${API}${path}`, { method: "POST", headers: restHeaders(token), body: JSON.stringify(body) });
  if (!res.ok) throw await liError(res, what);
  return res.json() as Promise<T>;
}

// ---------- OAuth ----------

export function linkedinAuthUrl(redirectUri: string, state: string) {
  const u = new URL("https://www.linkedin.com/oauth/v2/authorization");
  u.searchParams.set("response_type", "code");
  u.searchParams.set("client_id", linkedinConfig().clientId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("scope", LINKEDIN_SCOPES.join(" "));
  return u.toString();
}

export async function linkedinHandleCallback(code: string, redirectUri: string): Promise<NewConnection[]> {
  const { clientId, clientSecret } = linkedinConfig();
  const res = await fetch("https://www.linkedin.com/oauth/v2/accessToken", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: redirectUri,
    }),
  });
  if (!res.ok) throw await liError(res, "token exchange");
  const tok = (await res.json()) as { access_token: string; expires_in?: number };

  const me = await fetch(`${API}/v2/userinfo`, { headers: { Authorization: `Bearer ${tok.access_token}` } });
  if (!me.ok) throw await liError(me, "userinfo");
  const info = (await me.json()) as { sub: string; name?: string; picture?: string };

  return [
    {
      platform: "linkedin",
      externalId: info.sub, // member id; author URN is urn:li:person:{sub}
      name: info.name || "LinkedIn member",
      picture: info.picture,
      token: encrypt(tok.access_token),
      expiresAt: tok.expires_in ? Date.now() + tok.expires_in * 1000 : null,
    },
  ];
}

// ---------- Text formatting ----------

// Post commentary uses LinkedIn's "little text" format: reserved characters must be escaped.
// Hashtags are converted to hashtag templates so they stay clickable.
const RESERVED = /[\\|{}@[\]()<>#*_~]/g;
const esc = (s: string) => s.replace(RESERVED, "\\$&");

export function toLittleText(text: string) {
  let out = "";
  let last = 0;
  for (const m of text.matchAll(/#([\p{L}\p{N}_]+)/gu)) {
    const i = m.index!;
    if (i > 0 && !/\s/.test(text[i - 1])) continue;
    out += esc(text.slice(last, i)) + `{hashtag|\\#|${esc(m[1])}}`;
    last = i + m[0].length;
  }
  return out + esc(text.slice(last));
}

// ---------- Media uploads ----------

async function uploadImage(token: string, owner: string, buf: Buffer) {
  const init = await liJson<{ value: { uploadUrl: string; image: string } }>(
    "/rest/images?action=initializeUpload",
    token,
    { initializeUploadRequest: { owner } },
    "image init",
  );
  const put = await fetch(init.value.uploadUrl, {
    method: "PUT",
    headers: { Authorization: `Bearer ${token}` },
    body: new Uint8Array(buf),
  });
  if (!put.ok) throw await liError(put, "image upload");
  return init.value.image;
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function uploadVideo(token: string, owner: string, buf: Buffer) {
  const init = await liJson<{
    value: { video: string; uploadToken?: string; uploadInstructions: { uploadUrl: string; firstByte: number; lastByte: number }[] };
  }>(
    "/rest/videos?action=initializeUpload",
    token,
    { initializeUploadRequest: { owner, fileSizeBytes: buf.length, uploadCaptions: false, uploadThumbnail: false } },
    "video init",
  );

  const etags: string[] = [];
  for (const part of init.value.uploadInstructions) {
    const res = await fetch(part.uploadUrl, {
      method: "PUT",
      headers: { "Content-Type": "application/octet-stream" },
      body: new Uint8Array(buf.subarray(part.firstByte, part.lastByte + 1)),
    });
    if (!res.ok) throw await liError(res, "video part upload");
    const etag = res.headers.get("etag");
    if (!etag) throw new DirectError("LinkedIn video upload: missing ETag on uploaded part");
    etags.push(etag);
  }

  const fin = await fetch(`${API}/rest/videos?action=finalizeUpload`, {
    method: "POST",
    headers: restHeaders(token),
    body: JSON.stringify({
      finalizeUploadRequest: { video: init.value.video, uploadToken: init.value.uploadToken ?? "", uploadedPartIds: etags },
    }),
  });
  if (!fin.ok) throw await liError(fin, "video finalize");

  const urn = init.value.video;
  const deadline = Date.now() + 20 * 60_000;
  while (Date.now() < deadline) {
    const res = await fetch(`${API}/rest/videos/${encodeURIComponent(urn)}`, { headers: restHeaders(token, false) });
    if (res.ok) {
      const v = (await res.json()) as { status?: string; processingFailureReason?: string };
      if (v.status === "AVAILABLE") return urn;
      if (v.status === "PROCESSING_FAILED") {
        throw new DirectError(`LinkedIn could not process the video: ${v.processingFailureReason ?? "unknown reason"}`);
      }
    } else if (res.status !== 404 && res.status !== 403) {
      throw await liError(res, "video status");
    } else if (res.status === 403) {
      // Some apps cannot read video status with only w_member_social; give processing a moment and continue.
      await sleep(15_000);
      return urn;
    }
    await sleep(5000);
  }
  throw new DirectError("LinkedIn video processing timed out");
}

// ---------- Publish ----------

export async function publishLinkedIn({ connection, token, post, caption }: PublishContext): Promise<PublishResult> {
  const author = `urn:li:person:${connection.externalId}`;
  const visibility = post.options.linkedin_visibility === "CONNECTIONS" ? "CONNECTIONS" : "PUBLIC";

  const body: Record<string, unknown> = {
    author,
    commentary: toLittleText(caption),
    visibility,
    distribution: { feedDistribution: "MAIN_FEED", targetEntities: [], thirdPartyDistributionChannels: [] },
    lifecycleState: "PUBLISHED",
    isReshareDisabledByAuthor: false,
  };

  if (post.kind === "video") {
    const { buf } = await readMedia(post.media[0]);
    const video = await uploadVideo(token, author, buf);
    const title = caption.split("\n")[0].slice(0, 200) || "Video";
    body.content = { media: { id: video, title } };
  } else if (post.kind === "photo") {
    const photos = post.media.filter((m) => !isVideo(m)).slice(0, 20);
    const ids: string[] = [];
    for (const m of photos) ids.push(await uploadImage(token, author, (await readMedia(m)).buf));
    body.content = ids.length === 1 ? { media: { id: ids[0] } } : { multiImage: { images: ids.map((id) => ({ id })) } };
  }

  const res = await fetch(`${API}/rest/posts`, { method: "POST", headers: restHeaders(token), body: JSON.stringify(body) });
  if (!res.ok) throw await liError(res, "post");
  const urn = res.headers.get("x-restli-id") || "";
  return { id: urn, url: urn ? `https://www.linkedin.com/feed/update/${urn}` : undefined };
}
