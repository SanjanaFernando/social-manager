import { after } from "next/server";
import { publicBaseUrl, routeFor, type Route } from "@/lib/config";
import { mediaBlob, saveUpload } from "@/lib/media";
import {
  detectMediaKind,
  isPlatformId,
  platformInfo,
  unsupportedReason,
  type MediaKind,
  type PlatformId,
} from "@/lib/platforms";
import { processPost } from "@/lib/publisher";
import { createPost, listConnections, updatePost, type StoredMedia, type Target } from "@/lib/store";
import { errorResponse, upFetch } from "@/lib/uploadpost";

// One general post in -> each platform routed either DIRECT (your own Meta / LinkedIn apps)
// or through Upload-Post (TikTok, YouTube, Pinterest, and anything not configured as direct).
//
// Multipart fields from the composer:
//   profile (Upload-Post profile, only needed for Upload-Post platforms), caption, platforms (repeated),
//   media (File, repeated), mediaUrl (repeated), scheduledAt (ISO), timezone,
//   caption_<platform>, account_<platform> (direct connection id),
//   youtube_title, youtube_privacy, tiktok_privacy, pinterest_board_id, pinterest_title,
//   pinterest_link, facebook_page_id, linkedin_visibility, instagram_media_type, first_comment

export const maxDuration = 300;

const UP_ENDPOINT: Record<MediaKind, string> = {
  video: "/api/upload",
  photo: "/api/upload_photos",
  text: "/api/upload_text",
};

const OPTION_KEYS = [
  "youtube_title",
  "youtube_privacy",
  "tiktok_privacy",
  "pinterest_board_id",
  "pinterest_title",
  "pinterest_link",
  "facebook_page_id",
  "linkedin_visibility",
  "instagram_media_type",
  "first_comment",
] as const;

const str = (fd: FormData, key: string) => {
  const v = fd.get(key);
  return typeof v === "string" ? v.trim() : "";
};
const bad = (error: string, extra: Record<string, unknown> = {}) => Response.json({ error, ...extra }, { status: 400 });

export async function POST(req: Request) {
  try {
    const fd = await req.formData();

    const caption = str(fd, "caption");
    const files = fd.getAll("media").filter((f): f is File => f instanceof File && f.size > 0);
    const urls = fd.getAll("mediaUrl").map((u) => String(u).trim()).filter(Boolean);
    const requested = [...new Set(fd.getAll("platforms").map(String))].filter(isPlatformId);

    if (requested.length === 0) return bad("Choose at least one platform.");
    for (const u of urls) if (!/^https:\/\//i.test(u)) return bad(`Media URLs must be public https links: ${u}`);

    const kind = detectMediaKind(files, urls);
    const mediaCount = files.length + urls.length;
    if (kind === "video" && mediaCount > 1) return bad("A video post can contain exactly one video. Remove the other media.");
    if (kind === "photo" && mediaCount > 10) return bad("Use at most 10 images.");

    const skipped: { platform: PlatformId; reason: string }[] = [];
    const platforms = requested.filter((p) => {
      const reason = unsupportedReason(p, kind);
      if (reason) skipped.push({ platform: p, reason });
      return !reason;
    });
    if (platforms.length === 0) return bad(`None of the selected platforms can publish a ${kind} post.`, { skipped });

    const captions: Partial<Record<PlatformId, string>> = {};
    for (const p of platforms) {
      const o = str(fd, `caption_${p}`);
      if (o) captions[p] = o;
      const text = o || caption;
      if (!text) return bad(`${platformInfo(p).label}: write a caption.`);
      if (text.length > platformInfo(p).captionLimit) {
        return bad(`${platformInfo(p).label} caption is over ${platformInfo(p).captionLimit} characters.`);
      }
    }

    const options: Record<string, string> = {};
    for (const k of OPTION_KEYS) if (str(fd, k)) options[k] = str(fd, k);

    if (platforms.includes("youtube")) {
      if (!options.youtube_title) return bad("YouTube needs a video title.");
      if (options.youtube_title.length > 100) return bad("YouTube title must be 100 characters or less.");
    }
    if (platforms.includes("pinterest") && !options.pinterest_board_id) return bad("Pick a Pinterest board.");

    let scheduledAt: string | null = null;
    if (str(fd, "scheduledAt")) {
      const when = new Date(str(fd, "scheduledAt"));
      if (Number.isNaN(when.getTime()) || when.getTime() < Date.now() + 60_000) {
        return bad("Schedule time must be at least 1 minute in the future.");
      }
      scheduledAt = when.toISOString();
    }

    // ---- Routing ----
    const route = new Map<PlatformId, Route>(platforms.map((p) => [p, routeFor(p)]));
    const direct = platforms.filter((p) => route.get(p) === "direct");
    const viaUp = platforms.filter((p) => route.get(p) === "upload-post");

    const conns = direct.length ? await listConnections() : [];
    const targets: Target[] = [];
    const nowIso = new Date().toISOString();

    for (const p of direct) {
      const wanted = str(fd, `account_${p}`);
      const conn = conns.find((c) => c.platform === p && (wanted ? c.id === wanted : true));
      if (!conn) return bad(`${platformInfo(p).label} is set to post directly but no account is connected. Connect it on the Accounts page.`);
      if (conn.needsReconnect || (conn.expiresAt && conn.expiresAt < Date.now())) {
        return bad(`${platformInfo(p).label} (${conn.name}) needs to be reconnected on the Accounts page.`);
      }
      targets.push({
        platform: p,
        via: "direct",
        connectionId: conn.id,
        accountName: conn.name,
        status: scheduledAt ? "scheduled" : "pending",
        updatedAt: nowIso,
      });
    }

    if (direct.includes("instagram") && files.length > 0 && !publicBaseUrl()) {
      return bad(
        "Instagram (direct) can only fetch media from a public URL. Set PUBLIC_BASE_URL in .env.local (your domain or an ngrok https URL), or paste public media URLs instead of uploading files.",
      );
    }

    const profile = str(fd, "profile");
    if (viaUp.length && !profile) {
      return bad(`Choose an Upload-Post profile for ${viaUp.map((p) => platformInfo(p).label).join(", ")}.`);
    }
    for (const p of viaUp) {
      targets.push({ platform: p, via: "upload-post", status: scheduledAt ? "scheduled" : "pending", updatedAt: nowIso });
    }

    // ---- Persist media + post ----
    const media: StoredMedia[] = [];
    for (const f of files) media.push(await saveUpload(f));
    for (const u of urls) media.push({ name: u.split("/").pop() || u, type: "", size: 0, url: u });

    const post = await createPost({
      scheduledAt,
      kind,
      caption,
      captions,
      options,
      media,
      uploadPost: viaUp.length ? { profile } : undefined,
      targets,
    });

    // ---- Upload-Post part ----
    if (viaUp.length) {
      try {
        const form = await buildUploadPostForm({ profile, kind, caption, captions, options, media, platforms: viaUp, scheduledAt, timezone: str(fd, "timezone"), requestId: post.id });
        const result = await upFetch<{ request_id?: string; job_id?: string }>(UP_ENDPOINT[kind], {
          method: "POST",
          body: form,
          headers: { "Idempotency-Key": post.id },
        });
        await updatePost(post.id, (p) => {
          p.uploadPost = { profile, request_id: result.request_id ?? post.id, job_id: result.job_id ?? null };
          for (const t of p.targets) if (t.via === "upload-post" && t.status === "pending") t.status = "processing";
        });
      } catch (e) {
        const msg = e instanceof Error ? e.message : String(e);
        await updatePost(post.id, (p) => {
          for (const t of p.targets) if (t.via === "upload-post") Object.assign(t, { status: "failed", error: msg });
        });
      }
    }

    // ---- Direct part: publish after the response is sent ----
    if (direct.length && !scheduledAt) after(() => processPost(post.id));

    return Response.json({ postId: post.id, kind, skipped, scheduled: !!scheduledAt });
  } catch (e) {
    return errorResponse(e);
  }
}

async function buildUploadPostForm(a: {
  profile: string;
  kind: MediaKind;
  caption: string;
  captions: Partial<Record<PlatformId, string>>;
  options: Record<string, string>;
  media: StoredMedia[];
  platforms: PlatformId[];
  scheduledAt: string | null;
  timezone: string;
  requestId: string;
}) {
  const { kind, options: o } = a;
  const captionFor = (p: PlatformId) => a.captions[p] || a.caption;
  const out = new FormData();
  out.append("user", a.profile);
  for (const p of a.platforms) out.append("platform[]", p);
  out.append("title", a.caption || captionFor(a.platforms[0]));
  if (a.caption) out.append("description", a.caption);
  out.append("async_upload", "true");
  out.append("request_id", a.requestId);
  if (a.scheduledAt) {
    out.append("scheduled_date", a.scheduledAt);
    if (a.timezone) out.append("timezone", a.timezone);
  }
  if (o.first_comment) out.append("first_comment", o.first_comment);

  if (kind === "video") {
    const m = a.media[0];
    if (m.url) out.append("video", m.url);
    else out.append("video", await mediaBlob(m), m.name);
  } else if (kind === "photo") {
    for (const m of a.media) {
      if (m.url) out.append("photos[]", m.url);
      else out.append("photos[]", await mediaBlob(m), m.name);
    }
  }

  for (const p of a.platforms) {
    const text = captionFor(p);
    switch (p) {
      case "linkedin":
        out.append(kind === "text" ? "linkedin_title" : "linkedin_description", text);
        out.append(kind === "text" ? "linkedin_visibility" : "visibility", o.linkedin_visibility || "PUBLIC");
        break;
      case "facebook":
        out.append(kind === "video" ? "facebook_description" : "facebook_title", text);
        if (o.facebook_page_id) out.append("facebook_page_id", o.facebook_page_id);
        break;
      case "instagram":
        out.append("instagram_title", text);
        if (o.instagram_media_type) out.append("media_type", o.instagram_media_type);
        break;
      case "tiktok":
        if (kind === "photo") {
          out.append("tiktok_title", text.slice(0, 90));
          out.append("tiktok_description", text.slice(0, 4000));
        } else {
          out.append("tiktok_title", text);
        }
        out.append("privacy_level", o.tiktok_privacy || "PUBLIC_TO_EVERYONE");
        break;
      case "pinterest":
        out.append("pinterest_board_id", o.pinterest_board_id);
        out.append("pinterest_title", (o.pinterest_title || text).slice(0, 100));
        out.append("pinterest_description", text.slice(0, 500));
        if (o.pinterest_link) out.append("pinterest_link", o.pinterest_link);
        break;
      case "youtube":
        out.append("youtube_title", o.youtube_title);
        out.append("youtube_description", text);
        out.append("privacyStatus", o.youtube_privacy || "public");
        break;
    }
  }
  return out;
}
