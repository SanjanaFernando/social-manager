"use client";

import Link from "next/link";
import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Eye,
  FileText,
  Image as ImageIcon,
  Loader2,
  MinusCircle,
  MoreHorizontal,
  Plus,
  RefreshCw,
  RotateCcw,
  Search,
  SearchX,
  SquarePen,
  Video,
  X,
  XCircle,
} from "lucide-react";
import { PLATFORMS, isPlatformId, platformInfo } from "@/lib/platforms";
import { STATE_FILTERS, postState, type StateFilter } from "@/lib/post-state";
import { revalidatePrefix, useApi } from "./use-api";
import type { PostView, TargetView } from "./post-status";
import { Alert, Card, EmptyState, PageHeader, PlatformDot, Skeleton, StateBadge, TargetBadge, formatDateTime, formatRelative } from "./ui";
import { MenuItem, MenuSeparator, Modal, Pagination, Popover } from "./ui-client";

type ListResponse = { total: number; page: number; limit: number; posts: PostView[] };

const STATE_LABEL: Record<StateFilter, string> = {
  published: "Published",
  failed: "Failed or partial",
  publishing: "Publishing",
  scheduled: "Scheduled",
};

export function PostHistory() {
  const router = useRouter();
  const pathname = usePathname();
  const sp = useSearchParams();

  const q = sp.get("q") ?? "";
  const stateParam = sp.get("state");
  const state = stateParam && (STATE_FILTERS as readonly string[]).includes(stateParam) ? (stateParam as StateFilter) : "";
  const platformParam = sp.get("platform");
  const platform = platformParam && isPlatformId(platformParam) ? platformParam : "";
  const order = sp.get("order") === "oldest" ? "oldest" : "newest";
  const page = Math.max(1, Number(sp.get("page")) || 1);
  const size = [10, 20, 50, 100].includes(Number(sp.get("size"))) ? Number(sp.get("size")) : 20;
  const openId = sp.get("post");

  function update(patch: Record<string, string | number | null>, resetPage = true) {
    const next = new URLSearchParams(sp.toString());
    for (const [k, v] of Object.entries(patch)) {
      if (v === null || v === "" || (k === "order" && v === "newest")) next.delete(k);
      else next.set(k, String(v));
    }
    if (resetPage && !("page" in patch)) next.delete("page");
    const s = next.toString();
    router.replace(s ? `${pathname}?${s}` : pathname, { scroll: false });
  }

  // Search box: local while typing, pushed to the URL after a short pause.
  const [draft, setDraft] = useState(q);
  const [lastQ, setLastQ] = useState(q);
  if (q !== lastQ) {
    setLastQ(q);
    setDraft(q);
  }
  useEffect(() => {
    if (draft.trim() === q) return;
    const t = setTimeout(() => update({ q: draft.trim() || null }), 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [draft]);

  // Data
  const query = new URLSearchParams({ page: String(page), limit: String(size) });
  if (q) query.set("q", q);
  if (state) query.set("state", state);
  if (platform) query.set("platform", platform);
  if (order === "oldest") query.set("order", "oldest");
  const key = query.toString();

  const [tick, setTick] = useState(0);
  const [result, setResult] = useState<{ key: string; data: ListResponse | null; error: string | null } | null>(null);
  const reqKey = `${key}|${tick}`;
  const loading = result?.key !== reqKey;
  const data = result?.data ?? null;
  const error = result?.key === reqKey ? result.error : null;

  useEffect(() => {
    let cancelled = false;
    fetch(`/api/posts?${key}`)
      .then(async (res) => {
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || `Request failed (${res.status})`);
        if (!cancelled) setResult({ key: reqKey, data: json, error: null });
      })
      .catch((e) => {
        if (!cancelled) setResult((r) => ({ key: reqKey, data: r?.data ?? null, error: e instanceof Error ? e.message : String(e) }));
      });
    return () => {
      cancelled = true;
    };
  }, [key, reqKey]);

  const [retrying, setRetrying] = useState<string | null>(null);
  async function retry(id: string) {
    setRetrying(id);
    await fetch(`/api/posts/${id}/retry`, { method: "POST" });
    setTimeout(() => {
      setRetrying(null);
      setTick((t) => t + 1);
      revalidatePrefix(`/api/posts/${id}`);
      revalidatePrefix("/api/stats");
    }, 3000);
  }

  const [copied, setCopied] = useState<string | null>(null);
  async function copy(id: string, text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(id);
      setTimeout(() => setCopied((c) => (c === id ? null : c)), 1500);
    } catch {}
  }

  const filtered = !!(q || state || platform);
  const first = !data && loading;

  return (
    <>
      <PageHeader
        title="Post history"
        description="Every post sent or scheduled from this dashboard, and where each one landed."
        actions={
          <>
            <button type="button" className="btn-secondary" onClick={() => setTick((t) => t + 1)} disabled={loading}>
              <RefreshCw className={loading && !first ? "animate-spin" : ""} />
              Refresh
            </button>
            <Link href="/compose" className="btn-primary">
              <Plus />
              New post
            </Link>
          </>
        }
      />

      {error && (
        <div className="mb-4">
          <Alert tone="danger" title="Couldn’t load posts">
            {error}
          </Alert>
        </div>
      )}

      <Card className="overflow-hidden">
        {/* Toolbar */}
        <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
          <div className="relative min-w-0 flex-1 basis-60">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-4 w-4 -translate-y-1/2 text-text-3" aria-hidden />
            <input
              type="search"
              className="input pr-8 pl-8"
              placeholder="Search captions or accounts"
              aria-label="Search posts"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
            />
            {draft && (
              <button type="button" className="icon-btn absolute top-1/2 right-0.5 h-8 w-8 -translate-y-1/2" onClick={() => setDraft("")} aria-label="Clear search">
                <X />
              </button>
            )}
          </div>
          <select className="select w-auto min-w-40" aria-label="Filter by status" value={state} onChange={(e) => update({ state: e.target.value || null })}>
            <option value="">All statuses</option>
            {STATE_FILTERS.map((s) => (
              <option key={s} value={s}>
                {STATE_LABEL[s]}
              </option>
            ))}
          </select>
          <select className="select w-auto min-w-40" aria-label="Filter by platform" value={platform} onChange={(e) => update({ platform: e.target.value || null })}>
            <option value="">All platforms</option>
            {PLATFORMS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
          {filtered && (
            <button type="button" className="btn-ghost" onClick={() => update({ q: null, state: null, platform: null })}>
              Clear filters
            </button>
          )}
        </div>

        {/* Table */}
        <div className="overflow-x-auto">
          <table className={`data-table min-w-[880px] transition-opacity duration-200 ${loading && !first ? "opacity-60" : ""}`} aria-busy={loading}>
            <thead>
              <tr>
                <th scope="col" className="w-[38%]">
                  Post
                </th>
                <th scope="col">Platforms</th>
                <th scope="col">Status</th>
                <th scope="col">Type</th>
                <th scope="col" aria-sort={order === "newest" ? "descending" : "ascending"}>
                  <button
                    type="button"
                    className="-mx-1.5 inline-flex items-center gap-1 rounded px-1.5 py-0.5 hover:bg-border/60 hover:text-text"
                    onClick={() => update({ order: order === "newest" ? "oldest" : "newest" })}
                  >
                    Date
                    {order === "newest" ? <ArrowDown className="h-3.5 w-3.5" aria-hidden /> : <ArrowUp className="h-3.5 w-3.5" aria-hidden />}
                    <span className="sr-only">, sorted {order === "newest" ? "newest first" : "oldest first"}. Click to reverse.</span>
                  </button>
                </th>
                <th scope="col" className="w-12">
                  <span className="sr-only">Actions</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {first &&
                Array.from({ length: 6 }).map((_, i) => (
                  <tr key={i}>
                    <td>
                      <Skeleton className="h-4 w-4/5" />
                    </td>
                    <td>
                      <Skeleton className="h-4 w-28" />
                    </td>
                    <td>
                      <Skeleton className="h-5 w-20" />
                    </td>
                    <td>
                      <Skeleton className="h-4 w-14" />
                    </td>
                    <td>
                      <Skeleton className="h-4 w-24" />
                    </td>
                    <td />
                  </tr>
                ))}
              {data?.posts.map((p) => {
                const caption = p.caption || Object.values(p.captions)[0] || "";
                const failedDirect = p.targets.some((t) => t.via === "direct" && t.status === "failed");
                const links = p.targets.filter((t) => t.status === "success" && t.url);
                const when = p.scheduledAt ?? p.createdAt;
                return (
                  <tr key={p.id} data-clickable onClick={() => update({ post: p.id }, false)}>
                    <td className="max-w-0">
                      <button
                        type="button"
                        className="block w-full truncate text-left font-medium text-text hover:underline"
                        onClick={(e) => {
                          e.stopPropagation();
                          update({ post: p.id }, false);
                        }}
                      >
                        {caption || <span className="font-normal text-text-3 italic">No caption</span>}
                      </button>
                    </td>
                    <td>
                      <TargetChips targets={p.targets} />
                    </td>
                    <td>
                      <StateBadge state={postState(p.targets)} />
                    </td>
                    <td className="whitespace-nowrap text-text-2">
                      <KindLabel kind={p.kind} files={p.media.length} />
                    </td>
                    <td className="whitespace-nowrap">
                      <span className="block text-text">{formatDateTime(when)}</span>
                      <span className="block text-xs text-text-3">{p.scheduledAt ? "Scheduled" : formatRelative(when)}</span>
                    </td>
                    <td onClick={(e) => e.stopPropagation()}>
                      <Popover label="Post actions" role="menu" buttonClassName="icon-btn h-8 w-8" button={<MoreHorizontal />} panelClassName="w-52">
                        <div className="py-1">
                          <MenuItem icon={<Eye />} onSelect={() => update({ post: p.id }, false)}>
                            View details
                          </MenuItem>
                          <MenuItem icon={<Copy />} onSelect={() => copy(p.id, caption)} disabled={!caption}>
                            {copied === p.id ? "Copied" : "Copy caption"}
                          </MenuItem>
                          {links.map((t) => (
                            <MenuItem key={t.platform} icon={<ExternalLink />} href={t.url} external>
                              Open on {platformInfo(t.platform).label}
                            </MenuItem>
                          ))}
                          {failedDirect && (
                            <>
                              <MenuSeparator />
                              <MenuItem icon={<RotateCcw />} onSelect={() => retry(p.id)} disabled={retrying === p.id}>
                                {retrying === p.id ? "Retrying…" : "Retry failed"}
                              </MenuItem>
                            </>
                          )}
                        </div>
                      </Popover>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>

        {data && data.posts.length === 0 &&
          (filtered ? (
            <EmptyState
              icon={<SearchX />}
              title="No posts match these filters"
              description="Try a different search term, or clear the filters to see everything."
              action={
                <button type="button" className="btn-secondary" onClick={() => update({ q: null, state: null, platform: null })}>
                  Clear filters
                </button>
              }
            />
          ) : (
            <EmptyState
              icon={<SquarePen />}
              title="No posts yet"
              description="Publish or schedule a post and it will show up here with a link to each platform."
              action={
                <Link href="/compose" className="btn-primary">
                  Create a post
                </Link>
              }
            />
          ))}

        {data && data.total > 0 && (
          <Pagination
            page={page}
            pageSize={size}
            total={data.total}
            disabled={loading}
            onPage={(n) => update({ page: n > 1 ? n : null }, false)}
            onPageSize={(n) => update({ size: n === 20 ? null : n })}
          />
        )}
      </Card>

      <PostDetails
        id={openId}
        onClose={() => update({ post: null }, false)}
        onRetry={retry}
        retrying={retrying}
        onCopy={copy}
        copied={copied}
      />
    </>
  );
}

const STATUS_ICON: Record<TargetView["status"], React.ReactNode> = {
  success: <CheckCircle2 className="h-3.5 w-3.5 text-success" aria-hidden />,
  failed: <XCircle className="h-3.5 w-3.5 text-danger" aria-hidden />,
  processing: <Loader2 className="h-3.5 w-3.5 animate-spin text-primary-ink" aria-hidden />,
  pending: <Clock className="h-3.5 w-3.5 text-text-3" aria-hidden />,
  scheduled: <Clock className="h-3.5 w-3.5 text-info" aria-hidden />,
  skipped: <MinusCircle className="h-3.5 w-3.5 text-text-3" aria-hidden />,
};

function TargetChips({ targets }: { targets: TargetView[] }) {
  return (
    <ul className="flex flex-wrap gap-1">
      {targets.map((t) => (
        <li key={t.platform} className="inline-flex items-center gap-1 rounded-md border border-border bg-surface px-1.5 py-0.5 text-xs text-text-2" title={`${platformInfo(t.platform).label}: ${t.status}`}>
          <PlatformDot id={t.platform} />
          {platformInfo(t.platform).label}
          {STATUS_ICON[t.status]}
          <span className="sr-only">{t.status}</span>
        </li>
      ))}
    </ul>
  );
}

function KindLabel({ kind, files }: { kind: string; files: number }) {
  const Icon = kind === "video" ? Video : kind === "photo" ? ImageIcon : FileText;
  return (
    <span className="inline-flex items-center gap-1.5">
      <Icon className="h-4 w-4 text-text-3" aria-hidden />
      <span className="capitalize">{kind === "photo" ? "Image" : kind}</span>
      {files > 1 && <span className="text-text-3">· {files}</span>}
    </span>
  );
}

/* ---------- Details dialog ---------- */

function PostDetails({
  id,
  onClose,
  onRetry,
  retrying,
  onCopy,
  copied,
}: {
  id: string | null;
  onClose: () => void;
  onRetry: (id: string) => void;
  retrying: string | null;
  onCopy: (id: string, text: string) => void;
  copied: string | null;
}) {
  const { data: post, error, loading } = useApi<PostView>(id ? `/api/posts/${id}` : null, { maxAgeMs: 0 });
  const caption = post ? post.caption || Object.values(post.captions)[0] || "" : "";
  const overrides = useMemo(() => (post ? Object.entries(post.captions).filter(([, v]) => v) : []), [post]);
  const failedDirect = post?.targets.some((t) => t.via === "direct" && t.status === "failed");

  return (
    <Modal
      open={!!id}
      onClose={onClose}
      title="Post details"
      description={post ? `Created ${formatDateTime(post.createdAt)}` : undefined}
      width="44rem"
      footer={
        <>
          <button type="button" className="btn-secondary" onClick={() => post && onCopy(post.id, caption)} disabled={!caption}>
            <Copy />
            {post && copied === post.id ? "Copied" : "Copy caption"}
          </button>
          {failedDirect && post && (
            <button type="button" className="btn-secondary" onClick={() => onRetry(post.id)} disabled={retrying === post.id}>
              <RotateCcw />
              {retrying === post.id ? "Retrying…" : "Retry failed"}
            </button>
          )}
          <button type="button" className="btn-primary" onClick={onClose}>
            Done
          </button>
        </>
      }
    >
      {!post && loading && (
        <div className="space-y-3">
          <Skeleton className="h-5 w-1/3" />
          <Skeleton className="h-20 w-full" />
          <Skeleton className="h-28 w-full" />
        </div>
      )}
      {!post && error && <Alert tone="danger" title="Couldn’t load this post">{error}</Alert>}
      {post && (
        <div className="space-y-5">
          <dl className="grid grid-cols-2 gap-x-6 gap-y-3 sm:grid-cols-4">
            <Meta label="Status">
              <StateBadge state={postState(post.targets)} />
            </Meta>
            <Meta label="Type">
              <KindLabel kind={post.kind} files={post.media.length} />
            </Meta>
            <Meta label="Scheduled">{post.scheduledAt ? formatDateTime(post.scheduledAt) : "Sent immediately"}</Meta>
            <Meta label="Platforms">{post.targets.length}</Meta>
          </dl>

          <div>
            <p className="label">Caption</p>
            <div className="max-h-48 overflow-y-auto rounded-lg border border-border bg-subtle px-3 py-2.5 text-[13px] leading-relaxed whitespace-pre-wrap">
              {caption || <span className="text-text-3 italic">No caption</span>}
            </div>
          </div>

          {overrides.length > 0 && (
            <details className="group rounded-lg border border-border">
              <summary className="cursor-pointer px-3 py-2 text-[13px] font-medium select-none">Platform-specific captions ({overrides.length})</summary>
              <div className="space-y-3 border-t border-border px-3 py-3">
                {overrides.map(([pid, text]) => (
                  <div key={pid}>
                    <p className="mb-1 flex items-center gap-1.5 text-xs font-medium text-text-2">
                      {isPlatformId(pid) && <PlatformDot id={pid} />}
                      {isPlatformId(pid) ? platformInfo(pid).label : pid}
                    </p>
                    <p className="text-[13px] whitespace-pre-wrap">{text}</p>
                  </div>
                ))}
              </div>
            </details>
          )}

          <div>
            <p className="label">Deliveries</p>
            <div className="overflow-x-auto rounded-lg border border-border">
              <table className="data-table min-w-[520px]">
                <thead>
                  <tr>
                    <th scope="col">Platform</th>
                    <th scope="col">Account</th>
                    <th scope="col">Route</th>
                    <th scope="col">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {post.targets.map((t) => (
                    <tr key={t.platform}>
                      <td className="align-top">
                        <span className="flex items-center gap-2 font-medium">
                          <PlatformDot id={t.platform} />
                          {platformInfo(t.platform).label}
                        </span>
                      </td>
                      <td className="align-top text-text-2">{t.accountName ?? "—"}</td>
                      <td className="align-top text-text-2">{t.via === "direct" ? "Direct" : "Upload-Post"}</td>
                      <td className="align-top">
                        <div className="flex flex-wrap items-center gap-2">
                          <TargetBadge status={t.status} />
                          {t.status === "success" && t.url && (
                            <a href={t.url} target="_blank" rel="noreferrer" className="link inline-flex items-center gap-1 text-xs">
                              Open
                              <ExternalLink className="h-3 w-3" aria-hidden />
                            </a>
                          )}
                        </div>
                        {t.status === "failed" && t.error && <p className="mt-1 max-w-xs text-xs text-danger">{t.error}</p>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {post.media.length > 0 && (
            <div>
              <p className="label">Media</p>
              <ul className="divide-y divide-border rounded-lg border border-border text-[13px]">
                {post.media.map((m, i) => (
                  <li key={`${m.name}-${i}`} className="flex items-center gap-2.5 px-3 py-2">
                    {m.type.startsWith("video/") ? <Video className="h-4 w-4 text-text-3" aria-hidden /> : <ImageIcon className="h-4 w-4 text-text-3" aria-hidden />}
                    <span className="min-w-0 flex-1 truncate">{m.name}</span>
                    {typeof m.size === "number" && m.size > 0 && <span className="text-xs text-text-3 tabular-nums">{formatBytes(m.size)}</span>}
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Modal>
  );
}

function Meta({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs text-text-3">{label}</dt>
      <dd className="mt-1 text-[13px]">{children}</dd>
    </div>
  );
}

function formatBytes(n: number) {
  if (n < 1024) return `${n} B`;
  if (n < 1024 ** 2) return `${(n / 1024).toFixed(0)} KB`;
  if (n < 1024 ** 3) return `${(n / 1024 ** 2).toFixed(1)} MB`;
  return `${(n / 1024 ** 3).toFixed(2)} GB`;
}
