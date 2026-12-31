"use client";

import { ExternalLink } from "lucide-react";
import { platformInfo, type PlatformId } from "@/lib/platforms";
import { PlatformDot, TargetBadge } from "./ui";

export type TargetView = {
  platform: PlatformId;
  via: "direct" | "upload-post";
  accountName?: string;
  status: "scheduled" | "pending" | "processing" | "success" | "failed" | "skipped";
  url?: string;
  error?: string;
  updatedAt?: string;
};

export type PostView = {
  id: string;
  createdAt: string;
  scheduledAt: string | null;
  kind: string;
  caption: string;
  captions: Partial<Record<PlatformId, string>>;
  media: { name: string; type: string; size?: number; url?: string }[];
  targets: TargetView[];
};

/** Per-platform delivery list (used in the composer's result panel). */
export function TargetList({ post }: { post: PostView }) {
  return (
    <ul className="divide-y divide-border rounded-lg border border-border">
      {post.targets.map((t) => (
        <li key={t.platform} className="px-3 py-2.5">
          <div className="flex items-center justify-between gap-3">
            <span className="flex min-w-0 items-center gap-2 text-[13px]">
              <PlatformDot id={t.platform} />
              <span className="font-medium">{platformInfo(t.platform).label}</span>
              {t.accountName && <span className="truncate text-xs text-text-3">{t.accountName}</span>}
            </span>
            <span className="flex shrink-0 items-center gap-2">
              {t.status === "success" && t.url && (
                <a href={t.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-xs">
                  View
                  <ExternalLink className="h-3 w-3" aria-hidden />
                </a>
              )}
              <TargetBadge status={t.status} />
            </span>
          </div>
          {t.status === "failed" && t.error && <p className="mt-1.5 text-xs text-danger">{t.error}</p>}
        </li>
      ))}
    </ul>
  );
}
