// Direct Facebook Page + Instagram professional account publishing via the Meta Graph API,
// using your own Meta app (Facebook Login for Business).
import { metaConfig } from "../config";
import { encrypt } from "../crypto";
import { mediaBlob, publicMediaUrl } from "../media";
import { isVideo } from "../platforms";
import type { StoredMedia } from "../store";
import { DirectError, type NewConnection, type PublishContext, type PublishResult } from "./types";

const graphBase = () => `https://graph.facebook.com/${metaConfig().version}`;
const videoBase = () => `https://graph-video.facebook.com/${metaConfig().version}`;

export const META_SCOPES = [
  "pages_show_list",
  "pages_read_engagement",
  "pages_manage_posts",
  "business_management",
  "instagram_basic",
  "instagram_content_publish",
];

type GraphError = { error?: { message?: string; error_user_msg?: string; code?: number; error_subcode?: number } };

async function graph<T>(
  path: string,
  opts: { method?: "GET" | "POST"; token?: string; params?: Record<string, string>; form?: FormData; base?: string } = {},
): Promise<T> {
  const url = new URL(`${opts.base ?? graphBase()}${path}`);
  const method = opts.method ?? "GET";
  let body: BodyInit | undefined;
  if (method === "GET") {
    for (const [k, v] of Object.entries(opts.params ?? {})) url.searchParams.set(k, v);
  } else {
    body = opts.form ?? new URLSearchParams(opts.params ?? {});
  }
  if (opts.token) url.searchParams.set("access_token", opts.token);

  const res = await fetch(url, { method, body, cache: "no-store" });
  const json = (await res.json().catch(() => ({}))) as T & GraphError;
  if (!res.ok || json.error) {
    const e = json.error;
    const msg = e?.error_user_msg || e?.message || `${res.status} ${res.statusText}`;
    throw new DirectError(`Meta: ${msg}`, e?.code === 190 || e?.code === 102);
  }
  return json;
}

// ---------- OAuth ----------

export function metaAuthUrl(redirectUri: string, state: string) {
  const { appId, version } = metaConfig();
  const u = new URL(`https://www.facebook.com/${version}/dialog/oauth`);
  u.searchParams.set("client_id", appId);
  u.searchParams.set("redirect_uri", redirectUri);
  u.searchParams.set("state", state);
  u.searchParams.set("response_type", "code");
  u.searchParams.set("scope", META_SCOPES.join(","));
  return u.toString();
}

type PageAccount = {
  id: string;
  name: string;
  access_token: string;
  picture?: { data?: { url?: string } };
  instagram_business_account?: { id: string; username?: string; profile_picture_url?: string };
};

/** Exchanges the code and returns one connection per Facebook Page and per linked Instagram account. */
export async function metaHandleCallback(code: string, redirectUri: string): Promise<NewConnection[]> {
  const { appId, appSecret } = metaConfig();
  const short = await graph<{ access_token: string }>("/oauth/access_token", {
    params: { client_id: appId, client_secret: appSecret, redirect_uri: redirectUri, code },
  });
  const long = await graph<{ access_token: string }>("/oauth/access_token", {
    params: {
      grant_type: "fb_exchange_token",
      client_id: appId,
      client_secret: appSecret,
      fb_exchange_token: short.access_token,
    },
  });

  // Page tokens fetched with a long-lived user token do not expire.
  const pages = await graph<{ data: PageAccount[] }>("/me/accounts", {
    token: long.access_token,
    params: {
      fields: "id,name,access_token,picture{url},instagram_business_account{id,username,profile_picture_url}",
      limit: "100",
    },
  });

  const out: NewConnection[] = [];
  for (const p of pages.data ?? []) {
    out.push({
      platform: "facebook",
      externalId: p.id,
      name: p.name,
      picture: p.picture?.data?.url,
      token: encrypt(p.access_token),
      expiresAt: null,
    });
    const ig = p.instagram_business_account;
    if (ig) {
      out.push({
        platform: "instagram",
        externalId: ig.id,
        name: ig.username ? `@${ig.username}` : `Instagram (${p.name})`,
        picture: ig.profile_picture_url,
        token: encrypt(p.access_token),
        expiresAt: null,
        meta: { pageId: p.id, pageName: p.name },
      });
    }
  }
  return out;
}

// ---------- Facebook Page ----------

async function fbAttach(form: FormData, field: "source", m: StoredMedia, urlField: "url" | "file_url") {
  if (m.url) form.append(urlField, m.url);
  else form.append(field, await mediaBlob(m), m.name);
}

export async function publishFacebook({ connection, token, post, caption }: PublishContext): Promise<PublishResult> {
  const page = connection.externalId;

  if (post.kind === "text") {
    const r = await graph<{ id: string }>(`/${page}/feed`, { method: "POST", token, params: { message: caption } });
    return { id: r.id, url: `https://www.facebook.com/${r.id}` };
  }

  if (post.kind === "video") {
    const form = new FormData();
    form.append("description", caption);
    await fbAttach(form, "source", post.media[0], "file_url");
    const r = await graph<{ id: string }>(`/${page}/videos`, { method: "POST", token, form, base: videoBase() });
    return { id: r.id, url: `https://www.facebook.com/${page}/videos/${r.id}` };
  }

  const photos = post.media.filter((m) => !isVideo(m));
  if (photos.length === 1) {
    const form = new FormData();
    form.append("caption", caption);
    await fbAttach(form, "source", photos[0], "url");
    const r = await graph<{ id: string; post_id?: string }>(`/${page}/photos`, { method: "POST", token, form });
    return { id: r.post_id ?? r.id, url: `https://www.facebook.com/${r.post_id ?? r.id}` };
  }

  // Multi-photo: upload unpublished photos, then attach them to one feed post.
  const ids: string[] = [];
  for (const m of photos) {
    const form = new FormData();
    form.append("published", "false");
    await fbAttach(form, "source", m, "url");
    ids.push((await graph<{ id: string }>(`/${page}/photos`, { method: "POST", token, form })).id);
  }
  const params: Record<string, string> = { message: caption };
  ids.forEach((id, i) => (params[`attached_media[${i}]`] = JSON.stringify({ media_fbid: id })));
  const r = await graph<{ id: string }>(`/${page}/feed`, { method: "POST", token, params });
  return { id: r.id, url: `https://www.facebook.com/${r.id}` };
}

// ---------- Instagram ----------

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

async function waitForContainer(id: string, token: string, timeoutMs: number) {
  const deadline = Date.now() + timeoutMs;
  while (Date.now() < deadline) {
    const s = await graph<{ status_code?: string; status?: string }>(`/${id}`, {
      token,
      params: { fields: "status_code,status" },
    });
    if (s.status_code === "FINISHED" || s.status_code === "PUBLISHED") return;
    if (s.status_code === "ERROR" || s.status_code === "EXPIRED") {
      throw new DirectError(`Instagram could not process the media: ${s.status || s.status_code}`);
    }
    await sleep(5000);
  }
  throw new DirectError("Instagram media processing timed out");
}

export async function publishInstagram({ connection, token, post, caption }: PublishContext): Promise<PublishResult> {
  const ig = connection.externalId;
  const story = post.options.instagram_media_type === "STORIES";
  if (post.kind === "text") throw new DirectError("Instagram needs an image or video");

  const create = (params: Record<string, string>) =>
    graph<{ id: string }>(`/${ig}/media`, { method: "POST", token, params });

  let containerId: string;
  if (post.kind === "video") {
    const params: Record<string, string> = {
      media_type: story ? "STORIES" : "REELS",
      video_url: publicMediaUrl(post.media[0]),
    };
    if (!story) {
      params.caption = caption;
      params.share_to_feed = "true";
    }
    containerId = (await create(params)).id;
    await waitForContainer(containerId, token, 15 * 60_000);
  } else {
    const photos = post.media.filter((m) => !isVideo(m));
    if (story && photos.length > 1) throw new DirectError("An Instagram Story takes a single image or video");
    if (photos.length === 1) {
      const params: Record<string, string> = { image_url: publicMediaUrl(photos[0]) };
      if (story) params.media_type = "STORIES";
      else params.caption = caption;
      containerId = (await create(params)).id;
    } else {
      const children: string[] = [];
      for (const m of photos) {
        children.push((await create({ image_url: publicMediaUrl(m), is_carousel_item: "true" })).id);
      }
      for (const c of children) await waitForContainer(c, token, 5 * 60_000);
      containerId = (await create({ media_type: "CAROUSEL", children: children.join(","), caption })).id;
    }
    await waitForContainer(containerId, token, 5 * 60_000);
  }

  const published = await graph<{ id: string }>(`/${ig}/media_publish`, {
    method: "POST",
    token,
    params: { creation_id: containerId },
  });
  let url: string | undefined;
  try {
    url = (await graph<{ permalink?: string }>(`/${published.id}`, { token, params: { fields: "permalink" } })).permalink;
  } catch {}
  return { id: published.id, url };
}
