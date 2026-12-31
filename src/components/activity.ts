"use client";

import { PLATFORMS, platformInfo, type PlatformId } from "@/lib/platforms";
import { postState, type PostState } from "@/lib/post-state";
import type { ConnectionsInfo } from "./use-connections";
import type { TargetStatus } from "./ui";

export type ActivityTarget = {
  platform: PlatformId;
  via: "direct" | "upload-post";
  accountName?: string;
  status: TargetStatus;
  url?: string;
  error?: string;
  updatedAt?: string;
};
export type ActivityPost = {
  id: string;
  createdAt: string;
  scheduledAt: string | null;
  kind: string;
  caption: string;
  mediaCount: number;
  targets: ActivityTarget[];
};
export type StatsResponse = { total: number; posts: ActivityPost[] };

export const STATS_URL = "/api/stats";
export const CONNECTIONS_URL = "/api/connections";

const DAY = 86_400_000;

function startOfDay(t: number) {
  const d = new Date(t);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** When a post counts as "happening": its schedule time if it had one, else when it was created. */
export const postTime = (p: ActivityPost) => new Date(p.scheduledAt ?? p.createdAt).getTime();

export type Summary = {
  posts: number;
  delivered: number;
  failed: number;
  finished: number;
  successRate: number | null;
};

function summarize(posts: ActivityPost[]): Summary {
  let delivered = 0;
  let failed = 0;
  for (const p of posts)
    for (const t of p.targets) {
      if (t.status === "success") delivered++;
      if (t.status === "failed") failed++;
    }
  const finished = delivered + failed;
  return { posts: posts.length, delivered, failed, finished, successRate: finished ? delivered / finished : null };
}

export function overview(all: ActivityPost[], days: number, now = Date.now()) {
  const end = now;
  const start = startOfDay(now) - (days - 1) * DAY;
  const prevStart = start - days * DAY;
  const past = all.filter((p) => postTime(p) <= now);
  const inRange = past.filter((p) => postTime(p) >= start && postTime(p) <= end);
  const inPrev = past.filter((p) => postTime(p) >= prevStart && postTime(p) < start);

  // Daily posts, one bucket per local day.
  const buckets: { day: number; count: number }[] = [];
  for (let i = 0; i < days; i++) buckets.push({ day: start + i * DAY, count: 0 });
  for (const p of inRange) {
    const i = Math.floor((startOfDay(postTime(p)) - start) / DAY);
    if (buckets[i]) buckets[i].count++;
  }

  // Deliveries per platform.
  const byPlatform = PLATFORMS.map((pl) => {
    let delivered = 0;
    let failed = 0;
    let other = 0;
    for (const p of inRange)
      for (const t of p.targets)
        if (t.platform === pl.id) {
          if (t.status === "success") delivered++;
          else if (t.status === "failed") failed++;
          else other++;
        }
    return { platform: pl.id, delivered, failed, other, total: delivered + failed + other };
  });

  const upcoming = all.filter((p) => p.scheduledAt && new Date(p.scheduledAt).getTime() > now && postState(p.targets) === "scheduled");

  return { current: summarize(inRange), previous: summarize(inPrev), buckets, byPlatform, upcoming, start };
}

/** Signed percentage change, or null when there is nothing to compare against. */
export function change(cur: number, prev: number) {
  if (!prev) return null;
  return (cur - prev) / prev;
}

/* ---------- Notifications / "needs attention" ---------- */

export type Notice = {
  id: string;
  tone: "danger" | "warning";
  title: string;
  detail?: string;
  href: string;
  at: number;
};

export function buildNotices(stats: StatsResponse | undefined, conns: ConnectionsInfo | undefined, nowArg?: number): Notice[] {
  // Nothing to report until data has loaded in the browser (and no clock reads during prerender).
  if (!stats && !conns) return [];
  const now = nowArg ?? Date.now();
  const out: Notice[] = [];
  if (stats) {
    for (const p of stats.posts) {
      if (now - new Date(p.createdAt).getTime() > 14 * DAY) continue;
      for (const t of p.targets)
        if (t.status === "failed")
          out.push({
            id: `fail:${p.id}:${t.platform}`,
            tone: "danger",
            title: `${platformInfo(t.platform).label} post failed`,
            detail: t.error || p.caption.slice(0, 80) || undefined,
            href: `/history?post=${p.id}`,
            at: new Date(t.updatedAt ?? p.createdAt).getTime(),
          });
    }
  }
  if (conns) {
    for (const c of conns.connections) {
      if (c.needsReconnect)
        out.push({
          id: `reconnect:${c.id}`,
          tone: "danger",
          title: `${c.name} needs reconnecting`,
          detail: `${platformInfo(c.platform).label} stopped accepting the saved login.`,
          href: "/accounts",
          at: now,
        });
      else if (c.expiresInDays !== null && c.expiresInDays <= 7)
        out.push({
          id: `expiring:${c.id}:${c.expiresInDays}`,
          tone: "warning",
          title: `${c.name} expires in ${c.expiresInDays} day${c.expiresInDays === 1 ? "" : "s"}`,
          detail: `Reconnect ${platformInfo(c.platform).label} to keep posting.`,
          href: "/accounts",
          at: now - 1,
        });
    }
    if (!conns.configured.uploadPost && Object.values(conns.routing).includes("upload-post"))
      out.push({
        id: "config:upload-post",
        tone: "warning",
        title: "Upload-Post API key is missing",
        detail: "TikTok, YouTube and Pinterest can't be posted to until it's set.",
        href: "/settings",
        at: 0,
      });
  }
  return out.sort((a, b) => b.at - a.at);
}

export type { PostState };
