"use client";

import { useEffect, useState } from "react";
import { TargetList, type PostView } from "@/components/post-status";

type ListResponse = { total: number; page: number; limit: number; posts: PostView[] };

const LIMIT = 20;

export default function HistoryPage() {
  const [page, setPage] = useState(1);
  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{ key: string; data: ListResponse | null; error: string | null } | null>(null);
  const [retrying, setRetrying] = useState<string | null>(null);

  const key = `${page}|${tick}`;
  const loading = result?.key !== key;
  const data = result?.data ?? null;
  const error = result?.key === key ? result.error : null;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/posts?page=${page}&limit=${LIMIT}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error);
        if (!cancelled) setResult({ key, data: json, error: null });
      })
      .catch((e) => {
        if (!cancelled) setResult((r) => ({ key, data: r?.data ?? null, error: e instanceof Error ? e.message : String(e) }));
      });
    return () => {
      cancelled = true;
    };
  }, [key, page]);

  async function retry(id: string) {
    setRetrying(id);
    await fetch(`/api/posts/${id}/retry`, { method: "POST" });
    setTimeout(() => {
      setRetrying(null);
      setTick((t) => t + 1);
    }, 3000);
  }

  const totalPages = data ? Math.max(1, Math.ceil(data.total / LIMIT)) : 1;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold">History</h1>
          <p className="text-sm text-muted">Every post from this dashboard and where it went.</p>
        </div>
        <button className="btn-ghost" onClick={() => setTick((t) => t + 1)} disabled={loading}>Refresh</button>
      </div>

      {error && <p className="text-sm text-red-600">{error}</p>}
      {data && data.posts.length === 0 && <p className="text-sm text-muted">Nothing posted yet.</p>}
      {!data && loading && <p className="text-sm text-muted">Loading…</p>}

      <div className="space-y-3">
        {data?.posts.map((p) => (
          <article key={p.id} className="card space-y-3">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <p className="line-clamp-2 max-w-3xl text-sm">{p.caption || Object.values(p.captions)[0] || "(no caption)"}</p>
              <span className="whitespace-nowrap text-xs text-muted">
                {p.scheduledAt ? `Scheduled ${new Date(p.scheduledAt).toLocaleString()}` : new Date(p.createdAt).toLocaleString()}
                {" · "}
                {p.kind}
                {p.media.length > 0 && ` · ${p.media.length} file${p.media.length > 1 ? "s" : ""}`}
              </span>
            </div>
            <TargetList post={p} />
            {p.targets.some((t) => t.via === "direct" && t.status === "failed") && (
              <button className="btn-ghost text-xs" onClick={() => retry(p.id)} disabled={retrying === p.id}>
                {retrying === p.id ? "Retrying…" : "Retry failed direct posts"}
              </button>
            )}
          </article>
        ))}
      </div>

      {data && data.total > LIMIT && (
        <div className="flex items-center justify-end gap-2 text-sm">
          <button className="btn-ghost" disabled={page <= 1 || loading} onClick={() => setPage((p) => p - 1)}>Previous</button>
          <span className="text-muted">Page {page} of {totalPages}</span>
          <button className="btn-ghost" disabled={page >= totalPages || loading} onClick={() => setPage((p) => p + 1)}>Next</button>
        </div>
      )}
    </div>
  );
}
