"use client";

import { platformInfo, type PlatformId } from "@/lib/platforms";

export type TargetView = {
  platform: PlatformId;
  via: "direct" | "upload-post";
  accountName?: string;
  status: "scheduled" | "pending" | "processing" | "success" | "failed" | "skipped";
  url?: string;
  error?: string;
};

export type PostView = {
  id: string;
  createdAt: string;
  scheduledAt: string | null;
  kind: string;
  caption: string;
  captions: Partial<Record<PlatformId, string>>;
  media: { name: string; type: string }[];
  targets: TargetView[];
};

const STATUS_STYLE: Record<TargetView["status"], string> = {
  scheduled: "text-muted",
  pending: "text-muted",
  processing: "text-amber-600",
  success: "text-green-600",
  failed: "text-red-600",
  skipped: "text-muted",
};

export function TargetList({ post, compact = false }: { post: PostView; compact?: boolean }) {
  return (
    <ul className={compact ? "flex flex-wrap gap-x-4 gap-y-1" : "space-y-2"}>
      {post.targets.map((t) => (
        <li key={t.platform} className={compact ? "text-xs" : ""}>
          <div className="flex items-center justify-between gap-2">
            <span>
              <span className="mr-1.5 inline-block h-2 w-2 rounded-full" style={{ background: platformInfo(t.platform).color }} />
              {platformInfo(t.platform).label}
              {!compact && t.accountName && <span className="text-xs text-muted"> · {t.accountName}</span>}
            </span>
            <span className={`text-xs ${STATUS_STYLE[t.status]}`}>
              {t.status === "success" && t.url ? (
                <a href={t.url} target="_blank" rel="noreferrer" className="text-accent">View post</a>
              ) : (
                t.status
              )}
            </span>
          </div>
          {!compact && t.status === "failed" && t.error && <p className="mt-0.5 text-xs text-red-600">{t.error}</p>}
          {compact && t.status === "failed" && t.error && <span className="sr-only">{t.error}</span>}
        </li>
      ))}
    </ul>
  );
}
