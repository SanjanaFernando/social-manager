// Runs direct-publishing targets and keeps Upload-Post targets' status in sync.
import { decrypt } from "./crypto";
import { publishFacebook, publishInstagram } from "./direct/meta";
import { publishLinkedIn } from "./direct/linkedin";
import { DirectError, type PublishContext, type PublishResult } from "./direct/types";
import {
  claimDuePosts,
  flagReconnect,
  getConnection,
  getPost,
  updatePost,
  updateTarget,
  type PostRecord,
  type Target,
  type TargetStatus,
} from "./store";
import { upFetch } from "./uploadpost";

const PUBLISHERS: Record<string, (ctx: PublishContext) => Promise<PublishResult>> = {
  facebook: publishFacebook,
  instagram: publishInstagram,
  linkedin: publishLinkedIn,
};

export const FINAL: TargetStatus[] = ["success", "failed", "skipped"];
export const isFinal = (t: Target) => FINAL.includes(t.status);

/** Claims all `pending` direct targets of a post and publishes them in parallel. */
export async function processPost(postId: string) {
  const claimed = await updatePost(postId, (post) => {
    const idx: number[] = [];
    post.targets.forEach((t, i) => {
      if (t.via === "direct" && t.status === "pending") {
        t.status = "processing";
        t.updatedAt = new Date().toISOString();
        idx.push(i);
      }
    });
    return idx;
  });
  if (claimed.length === 0) return;
  const post = (await getPost(postId))!;
  await Promise.all(claimed.map((i) => runTarget(post, i)));
}

async function runTarget(post: PostRecord, index: number) {
  const target = post.targets[index];
  try {
    const connection = target.connectionId ? await getConnection(target.connectionId) : null;
    if (!connection) throw new DirectError(`The ${target.platform} account is no longer connected`, true);
    const publish = PUBLISHERS[target.platform];
    if (!publish) throw new DirectError(`Direct publishing is not available for ${target.platform}`);

    const result = await publish({
      connection,
      token: decrypt(connection.token),
      post,
      caption: post.captions[target.platform] || post.caption,
    });
    await updateTarget(post.id, index, { status: "success", url: result.url, error: undefined });
  } catch (e) {
    const message = e instanceof Error ? e.message : String(e);
    console.error(`[publish] ${target.platform} failed for post ${post.id}:`, message);
    await updateTarget(post.id, index, { status: "failed", error: message });
    if (e instanceof DirectError && e.reconnect && target.connectionId) await flagReconnect(target.connectionId);
  }
}

/** Publishes scheduled direct targets whose time has come. Safe to call often. */
export async function runDuePosts() {
  const ids = await claimDuePosts();
  await Promise.all(ids.map((id) => processPost(id)));
  return ids.length;
}

/** Re-queue failed direct targets of a post. */
export async function retryPost(postId: string) {
  const n = await updatePost(postId, (post) => {
    let count = 0;
    for (const t of post.targets) {
      if (t.via === "direct" && t.status === "failed") {
        t.status = "pending";
        t.error = undefined;
        count++;
      }
    }
    return count;
  });
  if (n) await processPost(postId);
  return n;
}

type UpStatus = {
  status?: string;
  results?: { platform: string; success?: boolean; message?: string; url?: string; post_url?: string; skipped?: boolean }[];
};

/** Pull the latest Upload-Post status into the post's Upload-Post targets. */
export async function refreshUploadPost(post: PostRecord): Promise<PostRecord> {
  const up = post.uploadPost;
  const open = post.targets.some((t) => t.via === "upload-post" && !isFinal(t));
  if (!up || !open || (!up.request_id && !up.job_id)) return post;
  if (post.scheduledAt && new Date(post.scheduledAt).getTime() > Date.now()) return post;

  let s: UpStatus;
  try {
    s = await upFetch<UpStatus>("/api/uploadposts/status", {
      query: up.job_id ? { job_id: up.job_id } : { request_id: up.request_id },
    });
  } catch {
    return post;
  }

  return updatePost(post.id, (p) => {
    for (const t of p.targets) {
      if (t.via !== "upload-post" || isFinal(t)) continue;
      const r = s.results?.find((x) => x.platform === t.platform);
      if (r) {
        t.status = r.skipped ? "skipped" : r.success ? "success" : "failed";
        t.url = r.url || r.post_url || t.url;
        t.error = r.success ? undefined : r.message;
      } else if (s.status === "failed") {
        t.status = "failed";
        t.error = t.error || "Upload-Post reported the upload failed";
      } else if (t.status === "scheduled" || t.status === "pending") {
        t.status = "processing";
      }
      t.updatedAt = new Date().toISOString();
    }
    return p;
  });
}

// ---------- In-process scheduler ----------

const g = globalThis as unknown as { __smmScheduler?: ReturnType<typeof setInterval> };

export function startScheduler(intervalMs = 30_000) {
  if (g.__smmScheduler) return;
  const tick = () => runDuePosts().catch((e) => console.error("[scheduler]", e));
  g.__smmScheduler = setInterval(tick, intervalMs);
  tick();
}

/** Strip internal fields before sending a post to the browser. */
export function publicPost(p: PostRecord) {
  return { ...p, media: p.media.map((m) => ({ name: m.name, type: m.type, size: m.size, url: m.url })) };
}
